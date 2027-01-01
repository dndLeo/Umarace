// 技能配置推薦的試算：一組技能「期望」快幾身。和 core.ts 的身距表不同，表上假設條件都成立，這裡把不會發動的機會也算進去：
// 每次抽一個常跑的名次、發動位置，再照機率決定這招有沒有發動（智力發動率、閘位、人氣、要先發動幾個技能），整套疊在一起跑，100 次的平均就是期望值。
// 對手擋路、被超越這類量不到機率的，照樣假設成立。在 Worker 裡跑，打包成一段文字（UMA.odds），由 planner.ts 用 Blob 開啟。
import { Bench, spread, Style, SKILLS } from './core';
import { NoopHpPolicy } from '../engine/HpPolicy';
import { RaceSolver } from '../engine/RaceSolver';
import { getParser } from '../engine/ConditionParser';
import { buildSkillData, conditionsWithActivateCountsAsRandom } from '../engine/RaceSolverBuilder';
import { DRAWS, Setup, Needs } from './solver';

const STAT = { speed: 1850, stamina: 1400, power: 1700, guts: 1600, wisdom: 1300 };   // 和 tools/order.mjs 相同
const MID = { int32: () => 0x80000000, random: () => 0.5, uniform: (n: number) => Math.floor(n / 2) };
const parser = getParser(conditionsWithActivateCountsAsRandom);
/** 發動率 100 − 9000 ÷ 智力（%），固有一定發動；出遲機率 20%；焦躁機率照智力公式 */
const WISE = 1 - 90 / STAT.wisdom, LATE = 0.2, RUSH = (6.5 / Math.log10(0.1 * STAT.wisdom + 1)) ** 2 / 100;

/** 條件裡看運氣的部分有多少機率成立；n＝出賽匹數。人氣當成每一名機會相同 */
export function luck(id: string, n: number) {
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
	const B = new Bench(job.course, job.style as Style, STAT), D = B.course.distance, unique = new Set(job.own);
	type Ready = { tag: string, order: number[], fires: boolean[], need: [number, number, number] | null, list: { x: any, r: any[] }[] };
	const made = new Map<string, Ready>(), seat = (k: number) => job.seat[(k * 7 + 3) % N * job.seat.length / N | 0];
	const ready = (id: string): Ready => {
		const old = made.get(id); if (old) return old;
		// 發動位置和有沒有發動各打散一次，順序固定，比較時只差在多帶哪一招
		let h = [...id].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
		const rnd = () => (h = Math.imul(h ^ h >>> 15, 2246822519) + 0x9e3779b9 >>> 0) / 2 ** 32;
		const mix = () => { const o = Array.from({ length: N }, (_, i) => i); for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
		const order = mix(), draw = mix(), p = luck(id, job.runners) * (unique.has(id) ? 1 : WISE), rank = job.rank[id];
		const now = {
			tag: String.fromCharCode(made.size + 1), order, need: need(id), fires: draw.map((d, k) => d + 0.5 < p * N && (!rank || rank.includes(seat(k)))),
			list: buildSkillData(B.base, B.params, B.course, B.whole, parser, id, 1).filter((x: any) => x.regions[0].start < 9999).map((x: any) => ({ x, r: spread(x.samplePolicy, x.regions) }))
		};
		made.set(id, now); return now;
	};
	// 領跑馬每次都一樣，先跑好記下位置，之後照時間查
	const trace: number[] = [], TICK = 1 / 45;
	if (B.pacer) { const p = new RaceSolver({ horse: B.pacer, course: B.course, hp: NoopHpPolicy, rng: MID as any, skills: [3, 1.2].map((d, i) => ({ skillId: 'pacer' + i, perspective: 1, rarity: 1, trigger: { start: 0, end: 100 }, extraCondition: () => true, effects: [{ type: 31, baseDuration: d, modifier: 0.2 }] })) as any }); p.startDelay = 0; trace.push(0); while (p.pos < D / 2) { p.step(TICK); trace.push(p.pos); } }
	const shadow = () => ({ t: 0, pos: 0, startDelay: 0, step(dt: number) { this.t += dt; const x = this.t / TICK, i = Math.min(Math.floor(x), trace.length - 2); this.pos = trace[i] + (trace[i + 1] - trace[i]) * (x - i); } });
	const marks = [D / 6, D * 2 / 3];
	/** 跑一趟要幾秒。換階段前後切細、其他地方一步 0.1 秒，和全程 1/45 秒比，單招平均差 0、最多 0.16 身 */
	const run = (skills: any[]) => {
		// 引擎每一步都會掃過所有還沒發動的技能，所以快到位置時才交給它（會隨機啟動其他金技的例外，它要看得到全部）
		const wait = skills.some(x => x.effects.some((e: any) => e.type == 37)) ? [] : skills.filter(x => x.trigger.start > 4).sort((x, y) => y.trigger.start - x.trigger.start), later = new Set(wait);
		const s = new RaceSolver({ pacer: B.pacer && shadow() as any, horse: B.horse, course: B.course, hp: NoopHpPolicy, skills: skills.filter(x => !later.has(x)), rng: MID as any, wisCoef: B.coef });
		let prev = 0, dt = TICK;
		while (s.pos < D) {
			prev = s.pos; while (wait.length && wait[wait.length - 1].trigger.start < prev + 4) s.pendingSkills.push(wait.pop());
			dt = s.startDash || marks.some(m => prev > m - 3 && prev < m + 0.5) ? TICK : 0.1; s.step(dt);
		}
		return s.accumulatetime.t - dt * (s.pos - D) / (s.pos - prev);
	};
	const time0 = run([]), seen = Array.from({ length: N }, () => new Map<string, number>());
	// 抽樣分組：先排粗選也會用到的，每組在粗選、定案時分到的次數才會差不多
	const turn = Array.from({ length: N }, (_, k) => k).sort((a, b) => (a % 4 ? a % 2 ? 2 : 1 : 0) - (b % 4 ? b % 2 ? 2 : 1 : 0) || a - b), rankOf = new Map(turn.map((k, i) => [k, i]));
	/** 這幾招一起帶，期望快幾身；step 越大抽越少次，粗選用。分給多個 Worker 時每個只算第 part 組（共 parts 組），各組加起來才是答案 */
	const gain = (ids: string[], step = 1, part = 0, parts = 1) => {
		const all = ids.map(id => ({ id, ...ready(id) })); let t = 0;
		for (let k = 0; k < N; k += step) {
			if (rankOf.get(k)! % parts != part) continue;
			const spot = (x: typeof all[0]) => x.list.map(({ r }) => r[Math.floor(x.order[k] * r.length / N)]), on = all.filter(x => x.fires[k] && x.list.length).map(x => ({ ...x, at: spot(x) }));
			const go = on.filter(x => !x.need || on.filter(y => y != x && !y.need && y.at[0].start >= x.need![0] * D - 1 && y.at[0].start < x.need![1] * D).length >= x.need[2]);
			// 這次會發動的技能和之前跑過的一樣，結果就一樣，不用再跑
			const key = go.map(x => x.tag).join(''); let v = seen[k].get(key);
			if (v === undefined) seen[k].set(key, v = run(go.flatMap(({ id, list, at }) => list.map(({ x }, i) => ({ skillId: id, perspective: x.perspective, rarity: x.rarity, extraCondition: x.extraCondition, effects: x.effects.slice(), trigger: at[i] })))));
			t += time0 - v;
		}
		return t / Math.ceil(N / step) * B.perSec;
	};
	/** 要先發動幾個技能的那幾招，各有哪些技能能幫忙湊數 */
	const needs = (ids: string[]): Needs => Object.fromEntries(ids.flatMap(id => { const q = ready(id).need; return q ? [[id, { n: q[2], from: ids.filter(y => { const o = ready(y), r = o.list[0]?.r; return y != id && !o.need && r && r.every(z => z.start >= q[0] * D - 1 && z.start < q[1] * D) && o.fires.filter(Boolean).length > N / 2; }) }]] : []; }));
	return { gain, needs };
}

const me = globalThis as any;
if (typeof me.WorkerGlobalScope != 'undefined') {
	let J: ReturnType<typeof judge>;
	me.onmessage = (e: any) => { const { id, job, ids, sets, step, part, parts } = e.data; try { if (job) { J = judge(job); me.postMessage({ id, out: J.needs(ids) }); } else me.postMessage({ id, out: sets.map((s: string[]) => J.gain(s, step, part, parts)) }); } catch (x: any) { me.postMessage({ id, error: String(x?.stack ?? x) }); } };
}
