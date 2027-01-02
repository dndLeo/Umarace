// 身距試算核心：裸馬跑一趟、只帶一個技能再跑一趟，時間差換算成身距。
import { CourseHelpers } from '../engine/CourseData';
import { Strategy } from '../engine/HorseTypes';
import { NoopHpPolicy } from '../engine/HpPolicy';
import { Region, RegionList } from '../engine/Region';
import { Rule30CARng } from '../engine/Random';
import { RaceSolver } from '../engine/RaceSolver';
import { getParser } from '../engine/ConditionParser';
import { kTrue } from '../engine/ActivationConditions';
import { ImmediatePolicy, RandomPolicy, StraightRandomPolicy, AllCornerRandomPolicy } from '../engine/ActivationSamplePolicy';
import { buildBaseStats, buildAdjustedStats, buildSkillData, conditionsWithActivateCountsAsRandom, Perspective } from '../engine/RaceSolverBuilder';
import { WIS, wisCoef } from './wis';
import skills from '../data/skills.json';
export const SKILLS: any = skills;

export const STATS = { speed: 1800, stamina: 1300, power: 1300, guts: 1200, wisdom: WIS };
export const SAMPLES = 20;
const WIS_HIGH = wisCoef(1600), M_PER_BASHIN = 2.5, DT = 1 / 45;   // 遊戲是 1/15 秒一格；切細是為了避免換階段剛好卡在格子前後，整批技能一起偏 0.1 身
export const STYLES = { nige: Strategy.Nige, senkou: Strategy.Senkou, sasi: Strategy.Sasi, oikomi: Strategy.Oikomi, oonige: Strategy.Oonige };
export type Style = keyof typeof STYLES;
export interface Row { id: string, b: number, lo: number, hi: number, x?: number, rival: boolean, premise: boolean, debuff: boolean }

// 隨機全部固定在中位數 ⇒ 同條件永遠同結果，兩趟的差只來自技能
const MID = { int32: () => 0x80000000, random: () => 0.5, uniform: (n: number) => Math.floor(n / 2) };

// 需要對手／名次才成立 → 假設成立，標 *
const RIVAL = /^(order|order_rate.*|near_.*|blocked_.*|change_order_.*|is_overtake|overtake_.*|bashin_diff_.*|distance_diff_.*|infront_near.*|behind_near.*|is_surrounded|is_behind_in|is_move_lane|lane_type|compete_fight_count|visiblehorse|running_style_.*|same_skill_horse_count|temptation_(opponent_)?count_.*|is_other_character.*|is_exist_skill_id)$/;
// 單跑一隻量不到、或看當天環境的前提 → 改寫成恆真，標 †
const PREMISE: {[k: string]: (op: string, v: number) => boolean} = {
	season: () => true, weather: () => true, ground_condition: () => true, time: () => true, grade: () => true,
	popularity: () => true, post_number: () => true, random_lot: () => true, fan_count: () => true,
	is_popularity_top_character_activate_advantage_skill: () => true, is_used_skill_id: () => true, is_activate_any_skill: () => true, is_activate_heal_skill: () => true,
	activate_count_heal: () => true, activate_count_all_team: () => true,
	activate_count_middle: op => op == '==',
	hp_per: op => op[0] == '<',
	is_badstart: (_, v) => v == 1, is_temptation: (_, v) => v == 1, temptation_count: (op, v) => op[0] == '>' || v > 0
};
const MARK_ONLY = /^activate_count_/;   // 引擎會估一個位置，仍算「前提」

function rewrite(cond: string, debuff: boolean, flags: {rival: boolean, premise: boolean}) {
	return cond.split('@').map(c => c.split('&').map(term => {
		const m = /^([a-z_0-9]+)(==|!=|>=|<=|>|<)(-?\d+)$/.exec(term);
		if (!m) return term;
		if (RIVAL.test(m[1])) flags.rival = true;
		if (MARK_ONLY.test(m[1])) flags.premise = true;
		if (m[1] in PREMISE && PREMISE[m[1]](m[2], +m[3])) { flags.premise = true; return 'always==1'; }
		// 降速技能的跑法條件是「施放者」的，這裡量的是被打的那隻
		if (debuff && m[1] == 'running_style') return 'always==1';
		return term;
	}).join('&')).join('@');
}

const SELF_TYPES = new Set([1, 2, 3, 4, 5, 10, 14, 21, 22, 27, 31]);   // 引擎算得出速度差的效果
export const PREPARED: {[id: string]: {rival: boolean, premise: boolean, debuff: boolean}} = {};
for (const id of Object.keys(skills)) {
	const sk = (skills as any)[id];
	const efs = sk.alternatives.flatMap((a: any) => a.effects);
	const self = efs.some((e: any) => e.target == 1 && SELF_TYPES.has(e.type));
	const debuff = !self && efs.some((e: any) => e.target != 1 && e.modifier < 0 && SELF_TYPES.has(e.type));
	if (!self && !debuff) continue;
	const flags = { rival: false, premise: false };
	sk.raw = sk.alternatives.map((a: any) => [a.precondition, a.condition]);   // 顯示用原式
	for (const a of sk.alternatives) {
		a.condition = rewrite(a.condition, debuff, flags);
		if (a.precondition) a.precondition = rewrite(a.precondition, debuff, flags);
	}
	sk.wisdomCheck = 0;
	PREPARED[id] = { ...flags, debuff };
}

// 把「隨機發動位置」變成 SAMPLES 個等機率的固定位置
export function spread(policy: any, regions: RegionList): Region[] {
	if (policy === ImmediatePolicy) return regions.slice(0, 1);
	const us = Array.from({ length: SAMPLES }, (_, k) => (k + 0.5) / SAMPLES);
	const at = (r: Region, f: number) => {
		const p = r.start + f * Math.max(r.end - r.start - 10, 0);
		return new Region(p, p + 10);
	};
	// 直線／彎道：先等機率選一段，再選段內位置（彎道技能以第一個觸發點計）
	if (policy === StraightRandomPolicy || policy === AllCornerRandomPolicy) {
		return regions.flatMap(r => us.map(u => at(r, u)));
	}
	if (policy === RandomPolicy) {   // 依長度加權
		const total = regions.reduce((a, r) => a + r.end - r.start, 0);
		return us.map(u => {
			let x = u * total;
			for (const r of regions) {
				if (x < r.end - r.start) return at(r, x / (r.end - r.start));
				x -= r.end - r.start;
			}
			return at(regions[regions.length - 1], 1);
		});
	}
	// 對手條件：引擎用機率分布估，抽 2000 次取分位點
	const all: Region[] = policy.sample(regions, 2000, new Rule30CARng(20270101)).sort((a: Region, b: Region) => a.start - b.start);
	return us.map(u => all[Math.floor(u * all.length)]);
}

// 領跑馬帶兩個常見的起跑加速技（引擎作者的預設）
const PACER_SKILLS = (): any[] => [3.0, 1.2].map((d, i) => ({
	skillId: 'pacer' + i, perspective: 1, rarity: 1, trigger: new Region(0, 100), extraCondition: () => true,
	effects: [{ type: 31, baseDuration: d, modifier: 0.2 }]
}));

const parser = getParser(conditionsWithActivateCountsAsRandom);

export class Bench {
	memo = new Map<string, Row>(); /** 裸馬每隔一小段的存檔點，帶技能的從發動前最近的一個接著跑 */ saves: { horse: any, course: any, pacer: any, list: RaceSolver[], /** 接著跑時重複使用的物件 */ work: RaceSolver } | null = null; same = new Map<string, number>(); pacer: any = null; course: any; base: any; horse: any; params: any; whole: RegionList; time0: number; spurt: number; coef: number;
	/** ground：1 良～4 極差；身距表固定用良 */
	constructor(courseId: number, style: Style, stats = STATS, ground = 1) {
		this.course = CourseHelpers.getCourse(courseId);
		this.coef = wisCoef(stats.wisdom);
		this.params = { mood: 2, groundCondition: 1, weather: 1, season: 1, time: 2, grade: 100, popularity: 1 };
		this.base = buildBaseStats({ ...stats, strategy: STYLES[style], distanceAptitude: 'A', surfaceAptitude: 'A', strategyAptitude: 'A' }, 2);
		this.horse = buildAdjustedStats(this.base, this.course, ground);
		// 非逃馬前段會配合領跑馬調整位置（位置保持），所以要有一匹同五圍的逃馬在前面
		if (style != 'nige' && style != 'oonige') this.pacer = { ...this.horse, strategy: Strategy.Nige };
		this.whole = new RegionList();
		this.whole.push(new Region(0, this.course.distance));
		const s = this.run([]);
		this.time0 = s.time;
		this.spurt = s.spurt;
	}
	get perSec() { return this.spurt / M_PER_BASHIN; }

	start(pending: any[], wis = this.coef) {
		const pacer = this.pacer && new RaceSolver({ horse: this.pacer, course: this.course, hp: NoopHpPolicy, skills: PACER_SKILLS(), rng: MID });
		return new RaceSolver({ pacer, horse: this.horse, course: this.course, hp: NoopHpPolicy, skills: pending, rng: MID, wisCoef: wis });
	}
	/** 發動位置 first 之前最後一個存檔點；馬、賽道換過就重存 */
	save(first: number) {
		let v = this.saves;
		if (!v || v.horse != this.horse || v.course != this.course || v.pacer != this.pacer) {
			const s = this.start([]), list: RaceSolver[] = []; v = this.saves = { horse: this.horse, course: this.course, pacer: this.pacer, list, work: this.start([]) };
			for (let k = 1; s.pos < this.course.distance; k++) { s.step(DT); if (k % 24 == 0) list.push(s.fork([], 0)); }
		}
		let lo = 0, hi = v.list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (v.list[m].pos < first) lo = m + 1; else hi = m; }
		return lo ? v.list[lo - 1] : null;
	}

	run(pending: any[], wis = this.coef) {
		const D = this.course.distance, from = pending.length ? this.save(Math.min(D, ...pending.map(x => x.trigger.start))) : null, s = from ? from.fork(pending, wis, this.saves!.work) : this.start(pending, wis);
		let prev = 0;
		while (s.pos < D) { prev = s.pos; s.step(DT); }
		// 終點落在兩格之間，用內插取得精確時間
		return { time: s.accumulatetime.t - DT * (s.pos - D) / (s.pos - prev), spurt: s.lastSpurtSpeed, used: s.usedSkills };
	}

	measure(id: string): Row | null {
		const p = PREPARED[id];
		if (!p) return null;
		const sd = buildSkillData(this.base, this.params, this.course, this.whole, parser, id, p.debuff ? Perspective.Other : Perspective.Self)
			.filter((x: any) => x.regions[0].start < 9999);
		if (!sd.length) return null;
		// 條件與效果完全相同的技能結果也相同，直接沿用（引擎對少數 id 有特例，那些不沿用）
		const sk = (skills as any)[id], raw = JSON.stringify(sk.alternatives);
		const key = /accumulatetime|corner_random/.test(raw) || sk.rarity > 2 && sk.rarity < 6 || sk.cat == 'inherit' ? '' : raw + (sk.rarity == 6) + (sk.rarity > 1) + p.debuff;
		const hit = key && this.memo.get(key);
		if (hit) return { ...hit, id, ...p };
		const pos = sd.map((x: any) => spread(x.samplePolicy, x.regions));
		const n = Math.max(...pos.map(x => x.length));
		// 智力加成：同一個位置用智力 1600 再跑一次，換算成「係數每多 1 多幾身」
		const wis = !p.debuff && sk.rarity > 1 && sk.alternatives.some((a: any) => a.effects.some((e: any) => e.target == 1 && e.modifier > 0 && (e.type == 27 || e.type == 22)));
		const gains: number[] = []; let extra = 0;
		for (let k = 0; k < n; ++k) {
			const made = () => sd.map((x: any, i: number) => ({
				skillId: id, perspective: x.perspective, rarity: x.rarity, extraCondition: x.extraCondition,
				effects: x.effects.slice(), trigger: pos[i][Math.floor(k * pos[i].length / n)]
			}));
			// 效果、位置、稀有度都一樣，又沒有要看比賽狀況的條件，結果就一樣，不用再跑
			const time = (coef: number) => {
				const p = made(), key = p.every(x => x.extraCondition === kTrue) ? JSON.stringify([coef, p.map(x => [x.perspective, x.rarity, x.trigger.start, x.trigger.end, x.effects])]) : '';
				let t = key ? this.same.get(key) : undefined; if (t === undefined) { t = this.run(p, coef).time; if (key) this.same.set(key, t); } return t;
			}, t = time(this.coef);
			if (wis) extra += (t - time(WIS_HIGH)) * this.perSec / (WIS_HIGH - this.coef);
			gains.push((this.time0 - t) * this.perSec * (p.debuff ? -1 : 1));
		}
		const b = gains.reduce((a, x) => a + x, 0) / n;
		const row = { id, b, lo: Math.min(...gains), hi: Math.max(...gains), ...(wis ? { x: extra / n } : {}), ...p };
		if (key) this.memo.set(key, row);
		return row;
	}
}

/** 固定順序的洗牌：同一招（id）每次打散的結果都一樣，比較時只差在多帶哪一招。每呼叫一次給一種 0～n-1 的排列 */
export function shuffler(id: string, n: number) {
	let h = [...id].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
	const rnd = () => (h = Math.imul(h ^ h >>> 15, 2246822519) + 0x9e3779b9 >>> 0) / 2 ** 32;
	return () => { const o = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
}
/** 一招的終盤（跑完 2/3 以後）加速度：過半的發動位置、效果至少四分之一在終盤才算；整段在序盤、中盤的不算。D＝距離 */
export const lateAccel = (list: { x: any, r: any[] }[], D: number) => Math.max(0, ...list.map(({ x, r }) => {
	const a = x.effects.filter((e: any) => e.type == 31 && e.modifier > 0); if (!a.length) return 0;
	const run = Math.max(...a.map((e: any) => e.baseDuration)) * D / 1000 * 20;
	return r.filter(p => p.start + run * 0.75 >= D * 2 / 3).length * 2 >= r.length ? Math.round(a.reduce((v: number, e: any) => v + e.modifier, 0) * 1000) / 1000 : 0;
}));
/** 中盤搶位扣體力的距離係數 */
export const contestRate = (D: number) => D < 1801 ? 0.3 : D < 2101 ? 0.5 : D < 2201 ? 0.8 : D < 2401 ? 1 : D < 2601 ? 1.1 : 1.2;
