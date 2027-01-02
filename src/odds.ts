// 技能配置推薦的試算：一組技能「期望」快幾身。和 core.ts 的身距表不同，表上假設條件都成立，這裡把不會發動的機會也算進去：
// 每次抽一個常跑的名次、發動位置，再照機率決定這招有沒有發動（智力發動率、閘位、人氣、要先發動幾個技能），整套疊在一起跑，100 次的平均就是期望值。
// 對手擋路、被超越這類量不到機率的，照樣假設成立。在 Worker 裡跑，打包成一段文字（UMA.odds），由 planner.ts 用 Blob 開啟。
import { Bench, spread, shuffler, lateAccel, contestRate, Style, STYLES, SKILLS, PREPARED } from './core';
import { GameHpPolicy, NoopHpPolicy } from '../engine/HpPolicy';
import { RaceSolver } from '../engine/RaceSolver';
import { getParser } from '../engine/ConditionParser';
import { buildBaseStats, buildAdjustedStats, buildSkillData, conditionsWithActivateCountsAsRandom } from '../engine/RaceSolverBuilder';
import { DRAWS, Setup, Needs } from './solver';

const MID = { int32: () => 0x80000000, random: () => 0.5, uniform: (n: number) => Math.floor(n / 2) };
const parser = getParser(conditionsWithActivateCountsAsRandom);
/** 出遲機率 20% */
const LATE = 0.2;
/** 只回復體力的技能 core.ts 沒有整理過（身距表算不出來）：留下看得到位置的條件，對手、名次、運氣當作成立 */
const PLACE = /^(phase|phase_.*|corner|corner_random|all_corner_random|straight_random|slope|up_slope_random|down_slope_random|distance_rate|distance_rate_after_random|remain_distance|is_finalcorner|is_finalcorner_.*|is_last_straight|is_last_straight_onetime|is_lastspurt|accumulatetime|distance_type|running_style|ground_type|track_id|course_distance|rotation|is_basis_distance|straight_front_type|activate_count_(start|end_after|later_half|all))$/;
const OPEN = new Set([...JSON.stringify(SKILLS).matchAll(/is_used_skill_id==(\d+)/g)].map(m => m[1]));   // 能開啟別招的，例如「衝動」
for (const id in SKILLS) {
	const s = SKILLS[id]; if (PREPARED[id] || !OPEN.has(id) && !s.alternatives.some((a: any) => a.effects.some((e: any) => e.type == 9 && e.target == 1 && e.modifier > 0))) continue;
	s.raw = s.alternatives.map((a: any) => [a.precondition, a.condition]); s.wisdomCheck = 0;
	const keep = (c: string) => c.split('@').map(x => x.split('&').map(t => PLACE.test(/^[a-z_0-9]+/.exec(t)?.[0] ?? '') ? t : 'always==1').join('&')).join('@');
	for (const a of s.alternatives) { a.effects = a.effects.flatMap((e: any) => e.type == 32 ? [1, 2, 3, 4, 5].map(type => ({ ...e, type })) : [e]); /* 全能力提升拆成五項 */ a.condition = keep(a.condition); if (a.precondition) a.precondition = keep(a.precondition); }
}
const isHeal = (id: string) => SKILLS[id].alternatives.some((a: any) => a.effects.some((e: any) => e.type == 9 && e.target == 1 && e.modifier > 0));
/** 有一段要先發動別招才生效：used＝哪幾招；heal＝之前要先回復幾次；now＝中盤前半要發動過回復技（Joy to the World）。core.ts 把這些當成成立，這裡照實判斷 */
type Key = { used: string[], heal: number, now: boolean };
const keyOf = (text: string): Key | null => {
	const used = [...text.matchAll(/is_used_skill_id==(\d+)/g)].map(m => m[1]), heal = Math.max(0, ...[...text.matchAll(/activate_count_heal>=(\d+)/g)].map(m => +m[1])), now = /is_activate_heal_skill==1/.test(text);
	return used.length || heal || now ? { used: [...new Set(used)], heal, now } : null;
};
/** 體力。和 tools/stamina.mjs 一樣偏保守：下坡省體力不算，中盤搶位、逃馬搶領頭的額外消耗算進去 */
class Tank extends GameHpPolicy {
	t = 0; share = 1; healed = false; drain: number; spot: number;
	constructor(course: any, ground: number, private nige: boolean, guts: number) {
		super(course, ground, MID as any);
		this.drain = 20 * (contestRate(course.distance) * (nige ? 1.2 : 1) + 0.5) / 3; this.spot = 150 / 18 + Math.sqrt(700 * guts) * 0.012;
	}
	tick(s: any, dt: number) {
		this.t += dt; const sec = s.pos / this.distance * 24;
		this.hp -= (this.hpPerSecond(s, s.currentSpeed) * (this.nige && s.pos > 150 && sec < 8 && this.t < this.spot ? 1.4 : 1) + (sec >= 10 && sec < 15 ? this.drain : 0)) * dt;
	}
	recover(m: number) { super.recover(m); if (m > 0) this.healed = true; }
}

/** 條件裡看運氣的部分有多少機率成立；n＝出賽匹數。人氣當成每一名機會相同 */
export function luck(id: string, n: number, wisdom: number) {
	const RUSH = (6.5 / Math.log10(0.1 * wisdom + 1)) ** 2 / 100;   // 焦躁機率
	const gates = Array.from({ length: n }, (_, i) => n <= 8 ? i + 1 : i < 16 - n ? i + 1 : 16 - n + ((i - (16 - n)) >> 1) + 1), share = (l: number[], op: string, v: number) => l.filter(x => op == '==' ? x == v : op == '>=' ? x >= v : op == '<=' ? x <= v : op == '>' ? x > v : op == '<' ? x < v : x != v).length / l.length, ranks = Array.from({ length: n }, (_, i) => i + 1);
	const one = (cond: string) => cond.split('&').reduce((p, t) => {
		const m = /^([a-z_0-9]+)(==|!=|>=|<=|>|<)(-?\d+)$/.exec(t); if (!m) return p; const [, k, op, v] = m;
		if (k == 'post_number') return p * share(gates, op, +v);
		if (k == 'popularity') return p * share(ranks, op, +v);
		if (k == 'random_lot') return p * +v / 100;
		if (k == 'is_badstart') return p * (+v ? LATE : 1 - LATE);
		if (k == 'is_temptation') return p * (+v ? RUSH : 1 - RUSH);
		if (k == 'temptation_count') return p * (op == '==' && !+v ? 1 - RUSH : RUSH);
		return p;
	}, 1);
	return Math.min(1, Math.max(...(SKILLS[id].raw as string[][]).map(([pre, cond]) => Math.max(...cond.split('@').map(one)) * (pre ? Math.max(...pre.split('@').map(one)) : 1))));
}
/** 要先發動幾個技能：[從哪裡, 到哪裡（跑完幾成）, 幾個] */
const SPAN: { [k: string]: [number, number] } = { start: [0, 1 / 6], middle: [1 / 6, 2 / 3], end_after: [2 / 3, 1], later_half: [1 / 2, 1], all: [0, 1] };
function need(id: string): [number, number, number] | null {
	const raw = SKILLS[id].raw as string[][]; if (!raw.every(r => /activate_count_(start|middle|end_after|later_half|all)>=/.test(r.join('&')))) return null;
	const m = /activate_count_(start|middle|end_after|later_half|all)>=(\d+)/.exec(raw[0].join('&'))!; return [...SPAN[m[1]], +m[2]];
}

export function judge(job: Setup, N = DRAWS) {
	const { apt, ...stat } = job.build, B = new Bench(job.course, job.style as Style, stat, job.ground), D = B.course.distance, unique = new Set(job.own);
	// Bench 固定用適性 A，這裡換成玩家選的；前面的領跑馬用同一組能力
	B.base = buildBaseStats({ ...stat, strategy: STYLES[job.style as Style], surfaceAptitude: apt[0], distanceAptitude: apt[1], strategyAptitude: apt[2] }, 2); B.horse = buildAdjustedStats(B.base, B.course, job.ground);
	if (B.pacer) B.pacer = { ...B.horse, strategy: STYLES.nige };
	B.spurt = B.run([]).spurt;
	/** 發動率 100 − 9000 ÷ 智力（%），固有一定發動 */
	const WISE = Math.max(0.2, 1 - 90 / stat.wisdom), nige = job.style == 'nige', G = B.horse.guts, last = B.course.straights[B.course.straights.length - 1].start;
	/** 追比：目標速度、加速度各加多少（看意志力） */
	const duelV = (200 * G) ** 0.708 * 1e-4, duelA = (160 * G) ** 0.59 * 1e-4;
	type Part = { x: any, r: any[], key: Key | null };
	type Ready = { id: string, heal: boolean, /** 每次抽樣的發動位置，用到才算 */ spots: any[][], /** 前提沒成立時剩下的效果 */ plain: Part[] | null, tag: string, order: number[], fires: boolean[], need: [number, number, number] | null, list: Part[] };
	const made = new Map<string, Ready>(), seat = (k: number) => job.seat[(k * 7 + 3) % N * job.seat.length / N | 0];
	const ready = (id: string): Ready => {
		const old = made.get(id); if (old) return old;
		// 發動位置和有沒有發動各打散一次，順序固定，比較時只差在多帶哪一招
		const mix = shuffler(id, N), order = mix(), draw = mix(), p = luck(id, job.runners, stat.wisdom) * (unique.has(id) ? 1 : WISE), rank = job.rank[id];
		// 一段一段建，才知道哪一段有前提；有前提的那段不成立時，改用沒有前提的那幾段（和遊戲一樣往下找）
		const S = SKILLS[id], all = S.alternatives, build = (use: any[]): Part[] => {
			const keys = new Map<any, Key | null>(use.map(a => [a, keyOf((S.raw[all.indexOf(a)] as string[]).join('&'))])), out: Part[] = [];
			S.alternatives = use; const full = buildSkillData(B.base, B.params, B.course, B.whole, parser, id, 1).filter((x: any) => x.regions[0].start < 9999); S.alternatives = all;
			for (const x of full) {
				// 用效果和位置認出是哪一段
				const from = use.find(a => { S.alternatives = [a]; const y = buildSkillData(B.base, B.params, B.course, B.whole, parser, id, 1)[0]; S.alternatives = all; return y && y.regions[0].start == x.regions[0].start && y.regions.length == x.regions.length && JSON.stringify(y.effects) == JSON.stringify(x.effects); });
				out.push({ x, r: spread(x.samplePolicy, x.regions), key: from ? keys.get(from)! : null });
			}
			return out;
		}, list = build(all), free = all.filter((_: any, i: number) => !keyOf((S.raw[i] as string[]).join('&')));
		const now: Ready = {
			id, heal: isHeal(id), spots: [],
			plain: list.some(x => x.key) ? free.length ? build(free) : [] : null,
			tag: String.fromCharCode(made.size + 1), order, need: need(id), fires: draw.map((d, k) => d + 0.5 < p * N && (!rank || rank.includes(seat(k)))),
			list
		};
		made.set(id, now); return now;
	};
	// 領跑馬每次都一樣，先跑好記下位置，之後照時間查
	const trace: number[] = [], TICK = 1 / 45;
	if (B.pacer) { const p = new RaceSolver({ horse: B.pacer, course: B.course, hp: NoopHpPolicy, rng: MID as any, skills: [3, 1.2].map((d, i) => ({ skillId: 'pacer' + i, perspective: 1, rarity: 1, trigger: { start: 0, end: 100 }, extraCondition: () => true, effects: [{ type: 31, baseDuration: d, modifier: 0.2 }] })) as any }); p.startDelay = 0; trace.push(0); while (p.pos < D / 2) { p.step(TICK); trace.push(p.pos); } }
	const shadow = (): any => ({ t: 0, pos: 0, startDelay: 0, fork(_: any, _c: any, into?: any) { const p = into ?? shadow(); p.t = this.t; p.pos = this.pos; return p; }, step(dt: number) { this.t += dt; const x = this.t / TICK, i = Math.min(Math.floor(x), trace.length - 2); this.pos = trace[i] + (trace[i + 1] - trace[i]) * (x - i); } });
	const marks = [D / 6, D * 2 / 3];
	/** 跑一趟要幾秒。換階段前後切細、其他地方一步 0.1 秒，和全程 1/45 秒比，單招平均差 0、最多 0.16 身 */
	let rich = false;   // 體力當成無限，用來算基準
	let state = { spurt: true, left: true, duel: true };   // 最近一趟：全力衝刺、跑完還有體力、追比撐到終點
	/** 存檔點：接著跑需要的全部狀態；cut＝發動位置在這之前的技能都交給引擎了，fed＝已經交了幾招 */
	type Save = { s: RaceSolver, tank: Tank, cut: number, fed: number, line: number, duel: number, top: number };
	const tanks = () => new Tank(B.course, job.ground, nige, stat.guts), born = (skills: any[], hp: Tank) => new RaceSolver({ pacer: B.pacer && shadow(), horse: B.horse, course: B.course, hp, skills, rng: MID as any, wisCoef: B.coef });
	const pool: Save[] = []; let work: RaceSolver | null = null, fuel: Tank;   // 存檔和接著跑用的物件都重複使用，不要每次新建
	/** feed＝照交給引擎的順序排好的技能（見 split）；from＝從哪個存檔接著跑；cuts＝跑到這幾個發動位置之前要存檔（由小到大），依序放進 stack */
	const run = (first: any[], feed: any[], from?: Save, cuts: number[] = [], stack: Save[] = []) => {
		let tank: Tank, s: RaceSolver, prev = 0, dt = TICK, line = -1, duel = 0, fed = 0, next = 0, top: number;
		if (from) { work ??= born([], fuel = tanks()); tank = Object.assign(fuel, from.tank); s = from.s.fork(from.s.pendingSkills, B.coef, work); s.hp = tank; ({ line, duel, fed, top } = from); }
		else { tank = tanks(); s = born(first, tank); top = s.lastSpurtSpeed; if (rich) tank.hp = tank.maxHp = 1e9; }
		while (s.pos < D) {
			prev = s.pos;
			while (next < cuts.length && cuts[next] < prev + 4) {
				const v = pool[stack.length] ??= { s: born([], tanks()), tank: tanks() } as Save; s.fork(s.pendingSkills, B.coef, v.s); Object.assign(v.tank, tank);
				v.cut = cuts[next++]; v.fed = fed; v.line = line; v.duel = duel; v.top = top; stack.push(v);
			}
			if (fed < feed.length && feed[fed].trigger.start < prev + 4) {
				do s.pendingSkills.push(feed[fed++]); while (fed < feed.length && feed[fed].trigger.start < prev + 4);
				// 引擎不會刪掉已經結束的計時器，每一步都要全部更新；順手清掉
				const e = s as any; if (s.timers.length > 8) s.timers = [s.accumulatetime, s.posKeepCooldown, e.kakariTimer, e.downhillTimer, ...[...s.activeTargetSpeedSkills, ...s.activeCurrentSpeedSkills, ...s.activeAccelSkills].map(x => x.durationTimer)];
			}
			dt = s.startDash || marks.some(m => prev > m - 3 && prev < m + 0.5) ? TICK : 0.1; tank.healed = false; s.step(dt);
			// 終盤才回復的，重新決定要用多快衝刺
			if (tank.healed && s.phase >= 2 && s.lastSpurtSpeed < top) { s.lastSpurtTransition = -1; s.lastSpurtSpeed = top; s.isLastSpurt = false; }
			// 最終直線跑 2 秒後追比：體力 15% 以上才會開始，低於 5% 結束
			if (s.pos >= last) {
				if (line < 0) line = s.accumulatetime.t; const r = tank.hpRatioRemaining();
				if (!duel && s.accumulatetime.t - line >= 2) { duel = r >= 0.15 ? 1 : 3; if (duel == 1) { s.modifiers.targetSpeed.add(duelV); s.modifiers.accel.add(duelA); } }
				else if (duel == 1 && r < 0.05) { duel = 2; s.modifiers.targetSpeed.add(-duelV); s.modifiers.accel.add(-duelA); }
			}
		}
		state = { spurt: s.lastSpurtSpeed >= top, left: tank.hp > 0, duel: duel < 2 };
		return s.accumulatetime.t - dt * (s.pos - D) / (s.pos - prev);
	};
	type Done = { t: number, spurt: boolean, left: boolean, duel: boolean };
	type Race = { key: string, first: any[], feed: any[], /** 一開始就交給引擎的是哪些；一樣的才能共用存檔 */ head: string };
	// 引擎每一步都會掃過所有還沒發動的技能，所以快到位置時才交給它（會隨機啟動其他金技的例外，它要看得到全部）
	const split = (key: string, skills: any[]): Race => {
		const all = skills.some(x => x.effects.some((e: any) => e.type == 37)), first = all ? skills : skills.filter(x => x.trigger.start <= 4);
		return { key, first, feed: all ? [] : skills.filter(x => x.trigger.start > 4).reverse().sort((x, y) => x.trigger.start - y.trigger.start), head: (all ? '*' : '') + first.map(x => x.tag).join() };
	};
	/** 兩場比賽從哪個發動位置開始不一樣；−1＝一開始就不一樣 */
	const apart = (a: Race, b: Race) => {
		if (a.head != b.head || a.head[0] == '*') return -1;
		for (let i = 0; ; i++) { const x = a.feed[i], y = b.feed[i]; if (!x && !y) return D; if (!x || !y || x.tag != y.tag) return Math.min(x?.trigger.start ?? D, y?.trigger.start ?? D); }
	};
	const order = (a: Race, b: Race) => {
		if (a.head != b.head) return a.head < b.head ? -1 : 1;
		for (let i = 0; ; i++) { const x = a.feed[i], y = b.feed[i]; if (!x || !y) return +!x - +!y; if (x.tag != y.tag) return x.trigger.start - y.trigger.start || (x.tag < y.tag ? -1 : 1); }
	};
	/** 一次跑完好幾場。前半段技能一樣的只跑一次：照發動順序排好，在和後面幾場分岔的地方存檔，後面的從存檔接著跑；結果和各自從頭跑一模一樣 */
	const runs = (list: Race[], put: (key: string, v: Done) => void) => {
		list.sort(order); const gap = list.map((x, i) => i ? apart(list[i - 1], x) : -1), stack: Save[] = [];
		list.forEach((x, i) => {
			while (stack.length && stack[stack.length - 1].cut > gap[i]) stack.pop();
			const from = gap[i] < 0 ? undefined : stack[stack.length - 1], cuts: number[] = [];
			for (let j = i + 1, low = Infinity; j < list.length && gap[j] > Math.max(gap[i], -1); j++) if (gap[j] < low) cuts.unshift(low = gap[j]);
			const t = run(x.first, x.feed, from, cuts, stack); put(x.key, { t, ...state });
		});
	};
	const time0 = run([], []), seen = Array.from({ length: N }, () => new Map<string, Done>()), tally = { spurt: 0, left: 0, duel: 0 };
	// 抽樣分組：先排粗選也會用到的，每組在粗選、定案時分到的次數才會差不多
	const turn = Array.from({ length: N }, (_, k) => k).sort((a, b) => (a % 4 ? a % 2 ? 2 : 1 : 0) - (b % 4 ? b % 2 ? 2 : 1 : 0) || a - b), rankOf = new Map(turn.map((k, i) => [k, i]));
	/** 每一組技能一起帶，期望各快幾身；step 越大抽越少次，粗選用。分給多個 Worker 時每個只算第 part 組（共 parts 組），各組加起來才是答案 */
	const gains = (sets: string[][], step = 1, part = 0, parts = 1) => {
		const alls = sets.map(ids => ids.map(ready)), t = sets.map(() => 0);
		for (let k = 0; k < N; k += step) {
			if (rankOf.get(k)! % parts != part) continue;
			const lack = new Map<string, Race>(), spot = (order: number[], list: Part[]) => list.map(({ r }) => r[Math.floor(order[k] * r.length / N)]), keys = alls.map(all => {
			const lit = all.filter(x => x.fires[k] && x.list.length).map(x => ({ id: x.id, tag: x.tag, plain: x.plain, need: x.need, heal: x.heal, order: x.order, list: x.list, at: x.spots[k] ??= spot(x.order, x.list), mark: '' })), on = lit.map(x => {
				if (!x.plain) return x;
				const heals = lit.filter(y => y.id != x.id && y.heal).map(y => y.at[y.at.length - 1]).sort((a, b) => a.start - b.start);
				let at = x.at, ok = true; x.list.forEach(({ key, x: p }, i) => {
					if (!key) return;
					// 要先回復幾次：到第幾次回復為止；隨機位置的要在那之後，固定位置的就等到那時候才發動
					const nth = key.heal ? heals[key.heal - 1] : null, end = p.regions[p.regions.length - 1].end, hit = nth && x.list[i].r.length == 1 && nth.start > at[i].start && nth.start < end ? nth : null;
					if (key.used.some(u => !lit.some(y => y.id == u)) || key.now && !heals.some(h => h.start >= D / 6 - 1 && h.start < D * 5 / 12) || key.heal && !(nth && (hit || nth.start <= at[i].start))) ok = false;
					else if (hit) at = at.map((a, j) => j == i ? hit : a);
				});
				if (ok) return { ...x, at, mark: '+' + at.map(a => a.start | 0) };
				const list = x.plain; return { ...x, list, at: spot(x.order, list), mark: '-' };
			}).filter(x => x.list.length);
			const go = on.filter(x => !x.need || on.filter(y => y != x && !y.need && y.at[0].start >= x.need![0] * D - 1 && y.at[0].start < x.need![1] * D).length >= x.need[2]);
			// 這次會發動的技能和之前跑過的一樣，結果就一樣，不用再跑
			const key = go.map(x => x.tag + x.mark).join('');
			if (!seen[k].has(key) && !lack.has(key)) lack.set(key, split(key, go.flatMap(({ id, tag, mark, list, at }) => list.map(({ x }, i) => ({ tag: tag + mark + '/' + i, skillId: id, perspective: x.perspective, rarity: x.rarity, extraCondition: x.extraCondition, effects: x.effects.slice(), trigger: at[i] })))));
			return key;
			});
			runs([...lack.values()], (key, v) => seen[k].set(key, v));
			keys.forEach((key, i) => { const v = seen[k].get(key)!; t[i] += time0 - v.t; tally.spurt += +v.spurt; tally.left += +v.left; tally.duel += +v.duel; });
		}
		return t.map(x => x / Math.ceil(N / step) * B.perSec);
	}, gain = (ids: string[]) => gains([ids])[0];
	/** 這一組跑完 N 次，體力撐得住的有幾次 */
	const stamina = (ids: string[], own: string[] = []) => {
		tally.spurt = tally.left = tally.duel = 0; gain(ids); const out = { ...tally }, poor = gain(own);
		// lack＝什麼都沒點時，因為體力不夠慢了幾身。總馬身扣掉它，耐力越低才會越少
		const keep = seen.splice(0, N, ...Array.from({ length: N }, () => new Map<string, Done>())); rich = true; const lack = gain(own) - poor; rich = false; seen.splice(0, N, ...keep);
		return { ...out, lack };
	};
	/** 要先發動幾個技能的那幾招，各有哪些技能能幫忙湊數 */
	const needs = (ids: string[]): Needs => Object.fromEntries(ids.flatMap(id => { const q = ready(id).need; if (!q && ready(id).plain) { const h = Math.max(0, ...ready(id).list.map(x => x.key ? Math.max(x.key.heal, +x.key.now) : 0)), from = ids.filter(y => y != id && isHeal(y)); return h && from.length ? [[id, { n: h - 1, from }]] : []; } return q ? [[id, { n: q[2], from: ids.filter(y => { const o = ready(y), r = o.list[0]?.r; return y != id && !o.need && r && r.length && r.every(z => z.start >= q[0] * D - 1 && z.start < q[1] * D) && o.fires.filter(Boolean).length > N / 2; }) }]] : []; }));
	/** 終盤（跑完 2/3 以後）的加速度：照這條賽道的發動位置看，過半的機會會接進終盤（效果至少四分之一在終盤）才算，例如中盤尾段下坡發動、延續到終盤的；整段在序盤、中盤的不算 */
	const late = (ids: string[]) => Object.fromEntries(ids.map(id => [id, lateAccel(ready(id).list, D)] as const).filter(x => x[1]));
	return { /** 記住了幾場比賽的結果 */ size: () => seen.reduce((a, x) => a + x.size, 0), gains, gain, needs, stamina, late, bare: time0 };
}

const me = globalThis as any;
if (typeof me.WorkerGlobalScope != 'undefined') {
	let J: ReturnType<typeof judge>, now: Setup, sign = '';
	// 場次、馬、賽道、能力都沒變（只改 PT、提示等級、技能清單）就沿用跑過的比賽；名次限制只看技能和場次，補上新技能的就好。記太多才清掉
	const open = (job: Setup, event: string) => { const { rank, ...rest } = job, k = JSON.stringify([event, rest]); if (k != sign || J.size() > 1e5) { J = judge(now = job); sign = k; } else Object.assign(now.rank, rank); };
	me.onmessage = (e: any) => { const { id, job, event, ids, tank, sets, step, part, parts } = e.data; try { if (job) { open(job, event); me.postMessage({ id, out: { needs: J.needs(ids), late: J.late(ids) } }); } else if (tank) me.postMessage({ id, out: J.stamina(tank, ids) }); else me.postMessage({ id, out: J.gains(sets, step, part, parts) }); } catch (x: any) { me.postMessage({ id, error: String(x?.stack ?? x) }); } };
}
