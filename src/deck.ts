// 支援卡：這副卡練得到什麼、全部點完要多少 PT、缺哪些好技能、種馬卡補得到哪些
import type { Info, Row } from '@source';
import type { Event, Style } from './events';
import { fits, reachable } from './fits';
export type Card = { name: string, type: string, rare: number, date: string, v: number[], event: number[], hint: number[], est?: number, pick?: number[][][], lv?: { [id: string]: number } };
export type Cards = { [id: string]: Card };
type Skills = { [id: string]: Info };
export type Got = { id: string, b: number, pt: number, sure: boolean, from: number[] };
export const TYPE: { [k: string]: string } = { speed: '速', stamina: '耐', power: '力', guts: '根', intelligence: '智', friend: '友人', group: '團隊' };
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
	const x = s[id]; if (!x || x.hurts && e.plan?.noDebuff || x.premise && !x.env || !fits(x, e) || !reachable(x, e, st)) return 0;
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

const LV = [1, 0.9, 0.8, 0.7, 0.65, 0.6];
/** 這一階技能順利時的提示折扣：事件給的級數，加上滿凸卡提示一次（1＋卡片加成），最多 Lv5。金技的提示只看金技自己的 */
const off = (id: string, ids: number[], cards: Cards, s: Skills) => {
	const same = (n: number) => isGold(id, s) ? String(n) == id : series(String(n)) == series(id) && !(s[n] && isGold(String(n), s));
	const event = ids.reduce((a, c) => a + Math.max(0, ...cards[c].event.filter(same).map(n => cards[c].lv?.[n] ?? 1)), 0), hint = Math.max(0, ...ids.filter(c => cards[c].hint.some(same)).map(c => 1 + cards[c].v[1]));
	return LV[Math.min(5, event + hint)];
};
/** 一招分成幾步買：先白技，再升成金技（或◎）。每步的花費是順利時的價格 */
export const tiers = (x: Got, ids: number[], cards: Cards, s: Skills) => { const w = base(x.id, s); return (w == x.id ? [w] : [w, x.id]).map(id => ({ id, cost: (s[id].sp || 0) * off(id, ids, cards, s) })); };
/** 順利時的花費：滿凸卡、事件都拿到、每招都提示一次 */
export function lowest(got: Got[], ids: number[], cards: Cards, s: Skills) {
	return Math.round(got.reduce((a, x) => a + tiers(x, ids, cards, s).reduce((y, z) => y + z.cost, 0), 0));
}

/** PT 預算。用巴哈 LoH12 攻略（snA=15076）的三副卡組回推：全點完的實際花費約是原價 75%；精髓＋4 個繼承固有約 600，實際能繼承 6 個（父母 2＋祖父母 4），多的兩個照七折加 280；練到 7000 較充足 */
export const PLAN = { real: 0.75, factor: 0.7, fixed: 880, uniq: 6, have: 7000, sharp: 0.9 };
/** 卡片技能＋因子搶同一份 PT，照「每 PT 幾身」排，看哪些點得到、哪些該放掉。sharp＝有切者（全部九折） */
export function budget(got: Got[], factors: string[], s: Skills, value: (id: string) => number, sharp = false, have = PLAN.have) {
	const k = sharp ? PLAN.sharp : 1, cost = (x: { pt: number, f: boolean }) => x.pt * (x.f ? PLAN.factor : PLAN.real) * k;
	const all = [...got.map(x => ({ id: x.id, pt: x.pt, f: false })), ...factors.map(id => ({ id, pt: s[id].sp || 0, f: true }))].sort((a, b) => value(b.id) / cost(b) - value(a.id) / cost(a));
	const cards = Math.round(got.reduce((a, x) => a + x.pt, 0) * PLAN.real * k), total = Math.round(cards + PLAN.fixed * k);
	let left = have - PLAN.fixed * k; const take: typeof all = [], drop: typeof all = [];
	for (const x of all) if (cost(x) <= left) { left -= cost(x); take.push(x); } else drop.push(x);
	return { cards, total, spare: have - total, take: take.filter(x => !x.f).map(x => x.id), factors: take.filter(x => x.f).map(x => x.id), drop: drop.filter(x => !x.f).map(x => x.id) };
}

/** 身距表用：戰馬卡、種馬卡給得到的全部有效技能，各由哪些卡給。金技的白技另列一筆；種馬只能傳白技 */
export function usable(war: number[], mine: Cards, stud: number[], studCards: Cards, s: Skills, gain: (id: string) => number) {
	const out: { [id: string]: [number[], number[]] } = {}, add = (id: string, side: 0 | 1, c: number) => { if (gain(id) > 0.05 && !(out[id] ??= [[], []])[side].includes(c)) out[id][side].push(c); };
	([[war, mine, 0], [stud, studCards, 1]] as const).forEach(([ids, cards, side]) => ids.forEach(c => [...cards[c].event, ...cards[c].hint].map(String).filter(n => s[n]).forEach(n => {
		const whites = ladder(n, s).filter(x => !isGold(x, s)); // ○和◎當成兩個技能，都列
		if (isGold(n, s) && !side) add(n, side, c);
		for (const w of whites) add(w, side, c);
	})));
	return Object.entries(out).map(([id, [a, b]]) => [id, a, b] as const);
}
/** 一場一種腳質的卡組整理：二選一選完、練得到的技能、缺口、種馬補得到的因子。打包和 tools/order.mjs 共用，兩邊才不會算出不同的東西。swap＝換過卡的六張 */
export function lineup(e: Event, st: Style, cards: Cards, s: Skills, row: (id: string) => Row | undefined, swap?: number[]) {
	const q = e.plan!.styles[st], gain = gainOf(s, row, e, st), main = (x: readonly (readonly [number, string, string, string?])[] = []) => x.filter(y => y[1] != '替換').map(y => y[0]);
	const war = swap ?? main(q.deck), stud = main(q.stud), W = wants(q.deck), war1 = settleWar(war, cards, s, gain, W), mine = war1.cards, got = pool(war, mine, s, gain), G = gaps(got, s, gain);
	const must = q.must.map(x => Object.keys(s).find(i => s[i].name == x[0] && s[i].cat == 'white')).filter((i): i is string => !!i && !G.includes(i)), aim = [...G, ...must], stud1 = settleStud(stud, cards, s, aim, gain, wants(q.stud));
	return { gain, war, stud, W, war1, mine, got, G, must, aim, stud1, factors: G.filter(i => sources(i, stud, stud1.cards, s).length) };
}
/** 要排順序的技能：卡片給的（每招用各自的提示折扣，再整體調到平均 75%），加上種馬補得到的因子 */
export function wares(x: ReturnType<typeof lineup>, s: Skills) {
	const k = PLAN.real * x.got.reduce((a, g) => a + g.pt, 0) / lowest(x.got, x.war, x.mine, s);
	return [...x.got.map(g => ({ f: false, t: tiers(g, x.war, x.mine, s).map(y => ({ id: y.id, cost: Math.round(Math.min(y.cost * k, s[y.id].sp || 0)) })) })), ...x.factors.map(id => ({ f: true, t: [{ id, cost: Math.round((s[id].sp || 0) * PLAN.factor) }] }))];
}
/** data/order.json 一個角色的結果。evo：[進化技能, 原本的金技, 進化多幾身（null＝金技不值得點）, 是不是劇本的, 沒選的]；cp：每招白技疊在整套上多幾身（排因子用）；deck：這隻馬用的六張；swap：和共用卡組差在哪（own＝共用卡組有她本人所以一定要換，more／less＝多了、少了哪些技能）。take：照順序點的 [技能, 花費, 疊上去多幾身, 來源（自帶、繼承、因子，空白＝卡片）]；drop：PT 不夠先放掉的，越前面越不划算，true＝只點白技就好；weak：單看很高、疊上去縮水的 [技能, 單獨幾身, 疊上去幾身, 花費] */
export type Order = { name: string, look: string, evo: [string, string, number | null, boolean, string[]][], total: number, take: [string, number, number, string][], drop: [string, boolean, string, number, number][], weak: [string, number, number, number][], cp: [string, number][], deck: number[], swap: { out: number, in: number, up: number, own: boolean, more: string[], less: string[] }[] };

/** 劇本進化：有選中的金技、達成條件，育成完可以挑 max 個進化成粉技，和角色自己的進化分開算。用卡組裡的友人卡判斷是哪個劇本 */
const island = '最終評價會拿到「大好評」', all = '每次無人島評價會都拿到「大好評」', bath = '第 3 次湯浴會拿到「好湯」以上', baths = '每次湯浴會都拿到「好湯」以上';
export const SCENARIO: { name: string, friend: string, card?: number, max: number, limit: string, have?: number, pt?: string, evo: [string, string, string][] }[] = [{
	name: '無人島', friend: '塔可拜茵', max: 2, limit: '中、長距離',
	evo: [['411011', '203651', `學 2 個中距離或長距離技能；${island}`], ['411021', '203661', `學 2 個中距離或長距離技能；${island}`], ['411031', '202721', all], ['411041', '200511', all], ['411051', '202101', `學 2 個中距離技能；${island}`], ['411061', '200721', `學 2 個中距離技能；${island}`]]
}, {
	// 進化技能和部分金技台服還沒譯名，暫用名稱在 tools/soon.py
	// PT：推薦卡組都是滿凸強卡，用日服強卡的實績 8000（一般卡約 7000）
	name: '溫泉鄉', friend: '保科健子', max: 2, limit: '', have: 8000, pt: '7000～8300',
	evo: [['412011', '201662', baths], ['412021', '200531', `學 2 個逃馬技能；${bath}`], ['412031', '204001', `學 2 個先行技能；${bath}`], ['412041', '202791', baths], ['412051', '203361', `學 2 個差馬或追馬技能；${bath}`]]
}, {
	// 以下三個劇本台服還沒有，能力上限和 PT 看 kamigame 各劇本頁的育成實例；進化條件沒有台服譯文，留空
	name: 'Dreams', friend: 'カジノドライヴ', max: 2, limit: '', have: 8000, pt: '8200～8400',
	evo: [['413011', '201652', ''], ['413021', '204181', ''], ['413031', '204191', ''], ['413041', '200511', ''], ['413051', '203651', '']]
}, {
	name: '特雷森軒', friend: '駿川手綱', card: 30305, max: 2, limit: '', have: 9000, pt: '8800～9400',
	evo: [['414011', '201662', ''], ['414021', '204391', ''], ['414031', '203651', ''], ['414041', '202791', ''], ['414051', '201051', ''], ['414061', '204171', '']]
}, {
	name: '駿大祭', friend: '吾妻', max: 2, limit: '', have: 10000, pt: '9000～10000 以上',
	evo: [['415011', '202551', ''], ['415021', '203501', ''], ['415031', '202721', ''], ['415041', '200511', ''], ['415051', '204051', ''], ['415061', '202751', '']]
}];
export const scenarioOf = (war: number[], cards: { [id: string]: Card }) => SCENARIO.find(s => war.some(c => s.card ? c == s.card : cards[c].name == s.friend));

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
		// core.ts 沒處理的技能（算不出身距）沒有 raw，條件還是原式
		const r = (s.raw ?? s.alternatives.map((x: any) => [x.precondition, x.condition])).flatMap((x: string[]) => x[1].split('@').map(check)).filter((x: string | null) => x != null) as string[];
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
