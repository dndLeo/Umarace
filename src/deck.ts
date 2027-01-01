// 支援卡：這副卡練得到什麼、全部點完要多少 PT、缺哪些好技能、種馬卡補得到哪些
import type { Info, Row } from '@source';
import type { Event, Style } from './events';
import { fits, reachable } from './fits';
export type Card = { name: string, type: string, rare: number, date: string, v: number[], event: number[], hint: number[], est?: number };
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
