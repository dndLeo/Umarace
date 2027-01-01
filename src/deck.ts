// 支援卡：這副卡練得到什麼、全部點完要多少 PT、缺哪些好技能、種馬卡補得到哪些
import type { Info, Row } from '@source';
import type { Event, Style } from './events';
import { fits, reachable } from './fits';
export type Card = { name: string, type: string, rare: number, date: string, v: number[], event: number[], hint: number[], est?: number, pick?: number[][][] };
export type Cards = { [id: string]: Card };
type Skills = { [id: string]: Info };
export type Got = { id: string, b: number, pt: number, sure: boolean, from: number[] };
export const TYPE: { [k: string]: string } = { speed: '速', stamina: '耐', power: '力', guts: '意', intelligence: '智', friend: '友人', group: '團隊' };
/** 提示 Lv3 打 7 折、Lv5 打 6 折 */
export const OFF = [0.7, 0.6];

// 同系列的編號只有最後一碼不同；× 是負面版本
const series = (id: string) => id.slice(0, 5);
const ladder = (id: string, s: Skills) => [1, 2, 3, 4].map(n => series(id) + n).filter(x => s[x] && !/×$/.test(s[x].name));
const isGold = (id: string, s: Skills) => s[id].cat == 'gold';
/** 系列裡最便宜的白技（有○就是○），也是會變成因子的那個 */
export const base = (id: string, s: Skills) => { const w = ladder(id, s).filter(x => !isGold(x, s)); return w.find(x => /○$/.test(s[x].name)) || w[w.length - 1] || id; };

/**
 * 有些事件技能只能選一邊（cards.json 的 pick）。替整副卡挑出 value 最高的選法，回傳只留下拿得到的技能的卡片資料。
 * want 是攻略指定要選的技能名稱。算 PT、金技、因子前都要先過這一關，否則會把兩邊都算進去
 */
export function settle(ids: number[], cards: Cards, s: { [id: string]: { name: string } }, value: (mine: Cards) => number, want: { [card: number]: string | undefined } = {}) {
	const at = ids.flatMap(c => (cards[c].pick ?? []).map(o => { const i = want[c] ? o.findIndex(x => x.some(n => s[n]?.name == want[c])) : -1; return { c, o, i: Math.max(i, 0), fixed: i >= 0 }; }));
	const make = () => { const mine = { ...cards }; for (const { c, o, i } of at) mine[c] = { ...mine[c], event: mine[c].event.filter(n => o[i].includes(n) || !o.some(x => x.includes(n))) }; return mine; };
	let best = value(make());
	for (let go = true; go;) { go = false; for (const x of at) if (!x.fixed) for (let j = 0; j < x.o.length; j++) { const old = x.i; if (j == old) continue; x.i = j; const v = value(make()); if (v > best + 1e-9) { best = v; go = true; } else x.i = old; } }
	return { cards: make(), picks: at.map(({ c, o, i }) => ({ card: c, take: o[i].map(String), drop: o.filter((_, j) => j != i).flat().map(String) })) };
}
/** 戰馬卡的選法：有效身距合計最高 */
export const settleWar = (ids: number[], cards: Cards, s: Skills, gain: (id: string) => number, want?: { [card: number]: string | undefined }) => settle(ids, cards, s, m => pool(ids, m, s, gain).reduce((a, x) => a + x.b, 0), want);
/** 種馬卡的選法：想做的因子，金技來源算兩倍、事件給的比提示穩 */
export const settleStud = (ids: number[], cards: Cards, s: Skills, list: string[], gain: (id: string) => number, want?: { [card: number]: string | undefined }) => settle(ids, cards, s, m => list.reduce((a, i) => a + gain(i) * Math.max(0, ...sources(i, ids, m, s).map(x => (x.gold ? 2 : 1) * (x.sure ? 0.8 : 0.5))), 0), want);
/** 攻略指定的選擇（卡片第四格） */
export const wants = (list: readonly (readonly [number, string, string, string?])[] = []) => Object.fromEntries(list.map(x => [x[0], x[3]]));

/** 一副卡練得到的有效技能；同系列只留最好的一個，PT 含前置白技 */
export function pool(ids: number[], cards: { [id: string]: Card }, s: Skills, gain: (id: string) => number): Got[] {
	const by = new Map<string, { top: string, sure: boolean, from: number[] }>();
	for (const c of ids) for (const [list, sure] of [[cards[c].event, true], [cards[c].hint, false]] as const) for (const n of list) {
		const id = String(n), k = series(id), o = by.get(k);
		if (!s[id]) continue; // 回復技等沒有身距的不算
		// 有○的提示就能一路買到◎；金技要卡片真的有給
		const top = isGold(id, s) ? id : ladder(id, s).find(x => !isGold(x, s)) || id;
		if (!o) by.set(k, { top, sure, from: [c] });
		else { if (isGold(top, s)) o.top = top; o.sure ||= sure; if (!o.from.includes(c)) o.from.push(c); }
	}
	return [...by.values()].map(o => { const w = base(o.top, s); return { id: o.top, b: gain(o.top), pt: (s[o.top].sp || 0) + (w == o.top ? 0 : s[w].sp || 0), sure: o.sure, from: o.from }; })
		.filter(x => x.b > 0.05).sort((a, b) => b.b - a.b);
}
/** 這場、這種腳質真的用得到的身距：季節場地要符合、名次要到得了、不靠閘位人氣等運氣前提 */
export const gainOf = (s: Skills, row: (id: string) => Row | undefined, e: Event, st: Style) => (id: string) => {
	const x = s[id]; if (!x || x.premise && !x.env || !fits(x, e) || !reachable(x, e, st)) return 0;
	return row(id)?.b ?? 0;
};
/** 排序用：加速技位置不好就白費，取平均與最差的中間 */
export const steady = (s: Skills, row: (id: string) => Row | undefined, id: string) => { const r = row(id); return !r ? 0 : s[id].eff == 'accel' || s[id].eff == 'both' ? (r.b + r.lo) / 2 : r.b; };
/** 補這一招至少要和戰馬卡金技一樣划算（約每 100 PT 換 0.25 身）才值得占因子 */
export const WORTH = 0.0025;
/** 有效、划算、能做成白因子、但 have 練不到的技能 */
export function gaps(have: Got[], s: Skills, gain: (id: string) => number) {
	const got = new Set(have.map(x => series(x.id)));
	return Object.keys(s).filter(id => s[id].cat == 'white' && base(id, s) == id && !got.has(series(id)) && gain(id) / (s[id].sp || 999) >= WORTH).sort((a, b) => gain(b) - gain(a));
}
/** 種馬卡組對某個白因子：有金技的成因子機率較高（約 40%，白技約 20%） */
export function sources(id: string, ids: number[], cards: { [id: string]: Card }, s: Skills) {
	const k = series(id), out: { card: number, gold: boolean, sure: boolean }[] = [];
	for (const c of ids) for (const [list, sure] of [[cards[c].event, true], [cards[c].hint, false]] as const) for (const n of list) if (s[n] && series(String(n)) == k) {
		const o = out.find(x => x.card == c), gold = isGold(String(n), s);
		if (o) { o.gold ||= gold; o.sure ||= sure; } else out.push({ card: c, gold, sure });
	}
	return out;
}

/** 順利時的花費：滿凸卡、每招都拿到一次提示（Lv＝1＋卡片加成，最多 5）；只有事件給的以 Lv1 算 */
export function lowest(got: Got[], ids: number[], cards: { [id: string]: Card }) {
	return Math.round(got.reduce((a, x) => {
		const lv = ids.filter(c => cards[c].hint.some(h => series(String(h)) == series(x.id))).map(c => 1 + cards[c].v[1]);
		return a + x.pt * [1, 0.9, 0.8, 0.7, 0.65, 0.6][lv.length ? Math.min(5, Math.max(...lv)) : 1];
	}, 0));
}

/** PT 預算。用巴哈 LoH12 攻略（snA=15076）的三副卡組回推：全點完的實際花費約是原價 75%；精髓＋4 個繼承固有約 600；練到 7000 較充足 */
export const PLAN = { real: 0.75, factor: 0.7, fixed: 600, have: 7000, sharp: 0.9 };
/** 卡片技能＋因子搶同一份 PT，照「每 PT 幾身」排，看哪些點得到、哪些該放掉。sharp＝有切者（全部九折） */
export function budget(got: Got[], factors: string[], s: Skills, value: (id: string) => number, sharp = false) {
	const k = sharp ? PLAN.sharp : 1, cost = (x: { pt: number, f: boolean }) => x.pt * (x.f ? PLAN.factor : PLAN.real) * k;
	const all = [...got.map(x => ({ id: x.id, pt: x.pt, f: false })), ...factors.map(id => ({ id, pt: s[id].sp || 0, f: true }))].sort((a, b) => value(b.id) / cost(b) - value(a.id) / cost(a));
	const cards = Math.round(got.reduce((a, x) => a + x.pt, 0) * PLAN.real * k), total = Math.round(cards + PLAN.fixed * k);
	let left = PLAN.have - PLAN.fixed * k; const take: typeof all = [], drop: typeof all = [];
	for (const x of all) if (cost(x) <= left) { left -= cost(x); take.push(x); } else drop.push(x);
	return { cards, total, spare: PLAN.have - total, take: take.filter(x => !x.f).map(x => x.id), factors: take.filter(x => x.f).map(x => x.id), drop: drop.filter(x => !x.f).map(x => x.id) };
}

/** 綠技：開跑就發動的能力值技能（圖示 10xxx）。發動得了才算，luck＝要看閘位、人氣或對手的 */
export type Green = { id: string, name: string, luck: string };
const LUCK: [RegExp, string][] = [[/^post_number/, '看閘位'], [/^popularity|^running_style_equal/, '看人氣'], [/^random_lot/, '看機率'], [/^running_style_count/, '看同腳質人數'], [/^same_skill|^is_exist/, '看別人有沒有帶']];
export function greens(ids: number[], cards: { [id: string]: Card }, raw: any, e: Event, st: Style, c: any): Green[] {
	const now: { [k: string]: number } = {
		rotation: c.turn, track_id: c.raceTrackId, ground_type: c.surface, distance_type: c.distanceType, is_basis_distance: +(c.distance % 400 == 0), corner_count: c.corners.length, is_tight_track: +!!c.tight,
		is_dirtgrade: +[10101, 10103, 10104, 10105].includes(c.raceTrackId), season: e.season, weather: e.weather, ground_condition: e.ground, time: 2, running_style: ['', 'nige', 'senkou', 'sasi', 'oikomi'].indexOf(st), always: 1
	};
	// 回傳 null＝不會發動，空字串＝一定發動；天候場地隨機的 LoH，那類綠技不算
	const check = (cond: string): string | null => {
		let luck = '';
		for (const t of cond.split('&')) {
			const [, k, op, v] = /^([a-z_0-9]+)(==|!=|>=|<=|>|<)(-?\d+)$/.exec(t)!, l = LUCK.find(x => x[0].test(k));
			if (k == 'post_number' && op == '==') return null; // 幸運7：剛好第 7 閘，機會太低
			if (l) { luck = l[1]; continue; }
			if (/^base_|^motivation/.test(k)) continue; // 能力值照目標練就會過
			const n = now[k]; if (!n && !(k in now && k.startsWith('is_')) && k != 'corner_count') return null;
			if (!(op == '==' ? n == +v : op == '!=' ? n != +v : op == '>=' ? n >= +v : op == '<=' ? n <= +v : op == '>' ? n > +v : n < +v)) return null;
		}
		return luck;
	};
	const by = new Map<string, Green>();
	for (const id of ids.flatMap(x => [...cards[x].event, ...cards[x].hint]).map(String)) {
		const s = raw[id]; if (!s || !/^10\d\d[12]$/.test(s.icon) || !['white', 'gold'].includes(s.cat)) continue;
		const r = s.raw.flatMap((x: string[]) => x[1].split('@').map(check)).filter((x: string | null) => x != null) as string[];
		if (r.length && !by.has(series(id))) by.set(series(id), { id, name: s.name.replace(/[○◎]$/, ''), luck: r.includes('') ? '' : r[0] });
	}
	return [...by.values()].sort((a, b) => +!!a.luck - +!!b.luck);
}
/** 「打好基礎」系列：序盤發動 3 個技能就加速，綠技開跑就各算一個 */
export const BASE = '201601';
export const gives = (c: Card, id: string) => [...c.event, ...c.hint].some(x => series(String(x)) == series(id));
/** 搶前排要看的技能：打好基礎；逃馬的走位技；超過 2000m 時其他腳質用來解除開跑限速的喜愛賽馬娘 */
export const LIKE = '201591', MOVE = ['201262', '200452'];
export const startIds = (st: Style, distance: number) => [BASE, ...(st == 'nige' ? MOVE : distance > 2000 ? [LIKE] : [])];
/** 綠技卡排序：身距加上「多算一個發動數」的價值，看運氣的打四折 */
export const greenScore = (g: Green[], b: (id: string) => number) => g.reduce((a, x) => a + (b(x.id) + 0.1) * (x.luck ? 0.4 : 1), 0);
