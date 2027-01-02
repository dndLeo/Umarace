// 溫泉鄉、Dreams、特雷森軒、駿大祭的育成模擬（給 tools/pt.mjs 用）。屬性編號 0～4＝速耐力根智，5＝技能 PT
import { E1, E2, E3, bonusId, ev, mot, pick, races, rnd, shuffle, special, val } from './card.mjs';
import { F } from './island.mjs';
const T5 = [0, 1, 2, 3, 4], sumOf = (a, f = x => x) => a.reduce((n, x) => n + f(x), 0), best = a => a.reduce((x, y) => y.s > x.s ? y : x), last = (l, n) => l[Math.min(n, l.length - 1)];
// 訓練基礎值 [訓練][等級] ＝ [速耐力根智PT,體力]
export const BASE = {
  onsen:[[[12,0,2,0,0,7,-20],[14,0,3,0,0,7,-25],[17,0,4,0,0,7,-30],[20,0,5,0,0,7,-35],[23,0,6,0,0,7,-40]],[[0,11,0,3,0,7,-22],[0,14,0,4,0,7,-27],[0,17,0,5,0,7,-32],[0,20,0,6,0,7,-37],[0,23,0,8,0,7,-42]],[[0,3,11,0,0,7,-22],[0,4,14,0,0,7,-27],[0,5,17,0,0,7,-32],[0,6,20,0,0,7,-37],[0,8,23,0,0,7,-42]],[[2,0,2,12,0,7,-22],[2,0,2,15,0,7,-27],[2,0,2,18,0,7,-32],[3,0,3,21,0,7,-37],[4,0,3,24,0,7,-42]],[[2,0,0,0,11,7,5],[2,0,0,0,12,7,5],[2,0,0,0,13,7,5],[3,0,0,0,14,7,5],[3,0,0,0,15,7,5]]],
  dreams:[[[11,0,2,0,0,7,-20],[12,0,2,0,0,7,-21],[13,0,2,0,0,7,-22],[14,0,3,0,0,7,-24],[15,0,4,0,0,7,-25]],[[0,8,0,6,0,7,-20],[0,9,0,6,0,7,-21],[0,10,0,6,0,7,-22],[0,11,0,7,0,7,-24],[0,12,0,8,0,7,-26]],[[0,4,10,0,0,7,-20],[0,4,11,0,0,7,-21],[0,4,12,0,0,7,-22],[0,5,13,0,0,7,-24],[0,6,14,0,0,7,-26]],[[2,0,2,9,0,7,-20],[2,0,2,10,0,7,-21],[2,0,2,11,0,7,-22],[3,0,2,12,0,7,-24],[4,0,3,13,0,7,-26]],[[2,0,0,0,8,7,5],[2,0,0,0,9,7,5],[2,0,0,0,10,7,5],[3,0,0,0,11,7,5],[4,0,0,0,12,7,5]]],
  ramen:[[[11,0,2,0,0,7,-20],[12,0,2,0,0,7,-21],[13,0,2,0,0,7,-22],[14,0,3,0,0,7,-24],[15,0,4,0,0,7,-25]],[[0,10,0,3,0,7,-20],[0,11,0,4,0,7,-21],[0,12,0,4,0,7,-22],[0,13,0,5,0,7,-24],[0,14,0,6,0,7,-26]],[[0,6,9,0,0,7,-21],[0,6,10,0,0,7,-22],[0,6,11,0,0,7,-23],[0,7,12,0,0,7,-25],[0,8,13,0,0,7,-27]],[[2,0,2,11,0,7,-21],[2,0,2,12,0,7,-22],[2,0,2,13,0,7,-23],[3,0,3,14,0,7,-25],[3,0,3,15,0,7,-27]],[[3,0,0,0,7,7,5],[3,0,0,0,8,7,5],[3,0,0,0,9,7,5],[4,0,0,0,10,7,5],[5,0,0,0,11,7,5]]],
  festival:[[[12,0,2,0,0,7,-20],[13,0,2,0,0,7,-21],[14,0,2,0,0,7,-22],[15,0,3,0,0,7,-24],[16,0,3,0,0,7,-25]],[[0,10,0,3,0,7,-20],[0,11,0,4,0,7,-21],[0,12,0,4,0,7,-22],[0,13,0,5,0,7,-24],[0,14,0,6,0,7,-25]],[[0,6,9,0,0,7,-21],[0,6,10,0,0,7,-22],[0,6,11,0,0,7,-23],[0,7,12,0,0,7,-25],[0,8,13,0,0,7,-25]],[[2,0,2,12,0,7,-21],[2,0,2,13,0,7,-22],[2,0,2,14,0,7,-23],[3,0,2,15,0,7,-25],[3,0,2,16,0,7,-25]],[[2,0,0,0,8,6,5],[2,0,0,0,9,6,5],[2,0,0,0,10,6,5],[3,0,0,0,11,6,5],[3,0,0,0,12,6,5]]],
};
/** 駿大祭演目稽古的基礎值 [訓練][第 1 年／第 2 年起] */
export const PRACTICE = [[[16,0,3,0,0,9,-25],[21,0,3,0,0,10,-25]],[[0,14,0,6,0,10,-25],[0,20,0,8,0,12,-25]],[[0,6,14,0,0,10,-25],[0,8,20,0,0,12,-25]],[[3,0,2,15,0,10,-25],[3,0,2,23,0,12,-25]],[[3,0,0,0,12,8,5],[4,0,0,0,14,9,5]]];
/** 下段。mem＝[{c,rel}]，total＝連路人的人數，cost＝劇本的體力消耗減少 */
export function lower(b, t, lv, mem, total, m, q, grow = [0, 0, 0, 0, 0], cost = 0, max = 100) {
  const rb = mem.filter(x => x.c.type == t && x.rel >= 80), Q = { ...q, train: t, lv, joined: mem.length, friend: rb.length > 0 };
  let fr = 1, mo = 0, tr = 0, wis = 0;
  for (const x of mem) { const { c, rel } = x; if (c.type == t && rel >= 80) { fr *= (100 + (c.s[1] || 0)) * (100 + (c.u[1] || 0)) * (100 + special(c, 1, rel, Q)) / 1e6; wis += val(c, 31, rel, Q); } mo += val(c, 2, rel, Q); tr += val(c, 8, rel, Q); cost += val(c, 28, rel, Q); }
  const k = fr * (1 + mot(m) * (1 + mo / 100)) * (1 + tr / 100) * (1 + .05 * total), lo = [];
  for (let i = 0; i < 6; i++) lo.push(b[i] ? Math.trunc(Math.min(max, (b[i] + sumOf(mem, x => val(x.c, bonusId[i], x.rel, Q))) * k * (i < 5 ? 1 + grow[i] / 100 : 1) + 2e-4)) : 0);
  return { lo, hp: t == 4 ? b[6] + wis : b[6] - Math.trunc(b[6] * cost / 100), rainbow: rb.length };
}
// ── 上段 ──
/** 溫泉鄉：eff＝訓練效果，fb＝這個訓練的友情加成 */
export const onsenUp = (lo, eff, fb) => lo.map(b => Math.trunc(b * (100 + eff) * (100 + fb) / 10000) - b);
const D = { eff: [10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30], fr: [0, 10, 15, 20, 25, 30, 35, 40, 45, 50], spec: [0, 0, 10, 20, 30, 40, 55, 70, 85, 100], hint: [0, 20, 30, 40, 50, 60, 70, 80, 90, 100, 105, 110, 115, 120, 125, 130, 135], pf: [0, 10, 20, 25, 35, 40, 50, 55, 65], sub: [0, 15, 25, 30, 35, 40, 45, 50, 55], cost: [0, 0, 40, 70, 100, 100, 100, 100, 100], sp: [0, 10, 15, 20, 25, 30, 30, 30, 30], min: [0, 0, 0, 1, 2, 2, 3, 4, 5], rel: [0, 3, 5, 7, 7, 7, 7, 7, 7], fail: [0, 5, 50, 100, 100, 100, 100, 100, 100], lim: [0, 0, 15, 25, 35, 40, 45, 50, 60], slim: [0, 0, 0, 40, 60, 80, 100, 110, 120] };
/** Dreams：team＝一起練的隊員 [{rank,g}]，rank＝隊伍等級，par＝[體能,技術,精神]，dream＝夢之訓練中。lo 要用上限 300 算 */
export function dreamsUp(lo, t, rainbow, team, rank, par, dream) {
  const eff = sumOf(team, x => last(D.eff, x.rank) + (x.g == 3 ? 30 : 0)), fb = rainbow ? (100 + last(D.fr, rank)) * (dream ? 100 + D.pf[par[0]] : 100) / 10000 : 1, hi = lo.map((b, i) => Math.trunc(b * (100 + eff + (i == 5 && dream ? D.sp[par[1]] : 0)) * fb / 100) - b);
  const lim = l => !dream ? l : l.map((b, i) => !b ? 0 : i == 5 ? Math.min(100 + D.slim[par[2]], b) : i == t ? Math.min(100 + D.lim[par[2]], b) : Math.max(1, Math.trunc(Math.min(100, b) * (10 + D.sub[par[0]]) / 100)));
  return { lo: lim(lo), hi: lim(hi) };
}
// 特雷森軒的地區 [麵,湯,配料,對象,{效果}]
const A = (n, s, t, on, e) => ({ use: [n, s, t], on, eff: 0, sp: 0, fr: 0, add: 0, lim: 0, hint: 0, ...e }), R1 = { eff: 20, hint: 1 }, R2 = { fr: 50, add: 1, hint: 2 }, R3 = { fr: 60, sp: 50, add: 1 }, R4 = { fr: 40, sp: 50, add: 1 };
export const REGION = {
  SAPPORO: A(2, 2, 1, [0], R1), HAKODATE: A(1, 2, 2, [1], R1), NIIGATA: A(3, 1, 1, [2], R1), FUKUSHIMA: A(2, 3, 0, [3], R1), TOKYO: A(1, 1, 3, [4], R1),
  NAKAYAMA: A(2, 0, 3, T5, { fr: 10, add: 1, hint: 2 }), CHUKYO: A(3, 2, 0, [2, 3], R2), KYOTO: A(0, 3, 2, [1, 3], R2), HANSHIN: A(2, 1, 2, [1, 2], R2), KOKURA: A(1, 3, 1, [4], R2),
  SAPPORO2: A(2, 2, 1, [0], { ...R3, fr: 50 }), HAKODATE2: A(1, 2, 2, [1], R3), NIIGATA2: A(3, 1, 1, [2], R3), FUKUSHIMA2: A(2, 3, 0, [3], R3), TOKYO2: A(1, 1, 3, [4], R3),
  NAKAYAMA2: A(2, 0, 3, [0, 2, 4], R4), CHUKYO2: A(3, 2, 0, [0, 2, 3], R4), KYOTO2: A(0, 3, 2, [0, 1, 4], R4), HANSHIN2: A(2, 1, 2, [0, 1, 2], R4), KOKURA2: A(1, 3, 1, [0, 3, 4], R4),
  FINALS1: A(0, 0, 0, [0, 1, 3, 4], { lim: 100 }), FINALS2: A(0, 0, 0, [0, 1, 2, 4], { lim: 100 }), FINALS3: A(0, 0, 0, [0, 2, 3, 4], { lim: 100 }),
};
const RB = [{ eff: 15, fr: 0, fail: 30, lim: 0, sp: 0 }, { eff: 15, fr: 30, fail: 50, lim: 20, sp: 0 }, { eff: 15, fr: 45, fail: 100, lim: 40, sp: 0 }, { eff: 0, fr: 150, fail: 0, lim: 0, sp: 100 }];
const hot = p => p < 250 ? [0, 50, 0] : p < 500 ? [3, 55, 30] : p < 1000 ? [5, 60, 40] : p < 1500 ? [8, 63, 50] : p < 2000 ? [10, 65, 60] : p < 2500 ? [12, 68, 70] : p < 3000 ? [14, 70, 80] : p < 3500 ? [16, 73, 90] : p < 4000 ? [18, 75, 100] : p < 5000 ? [20, 78, 110] : [20, 80, 120];
export const RMJ = [[[3, 30, 15], [5, 80, 30]], [[5, 60, 30], [10, 120, 75]], [[15, 150, 75], [25, 250, 125]]]; // [友情,得意率,提示] × [普通,超盛況]
const GOALP = [1500, 3000, 3500, 9999], GAINP = [30, 40, 50, 0], RANKB = [0, 3, 5, 7, 9, 10];
export const rankBonus = (p, period) => RANKB[Math.min(5, Math.trunc(p * 5 / GOALP[period]))];
/** 特雷森軒：p＝盛況 Pt，period＝第幾年，rmj＝比賽給的友情加成，reg＝試吃中的地區，rb＝地區等級加成 */
export function ramenUp(lo, t, rainbow, p, period, rmj, reg, rb) {
  let eff = hot(p)[0], fb = rainbow ? rmj : 0, sp = 0, lim = 0; const B = RB[period], on = reg?.on.includes(t);
  if (reg) { eff += B.eff; sp += B.sp; lim = B.lim; if (on) { if (reg.eff) eff += reg.eff + rb; if (reg.sp) sp += reg.sp + rb; } if (rainbow) fb += B.fr + (on && reg.fr ? reg.fr + rb : 0); }
  const k = (100 + eff) * (100 + fb) / 10000, all = reg?.lim || 0;
  return lo.map((b, i) => i == 5 ? Math.min(Math.trunc(b * k * ((100 + sp) / 100) - b), 100 + lim + all) : Math.min(Math.trunc(b * k - b), 100 + lim + (reg?.on.includes(i) ? all : 0)));
}
// 駿大祭的教義：[各演目等級的效果], 轉成後留下的效果
const tl = (k, l, e = {}) => l.map(v => ({ [k]: v, ...e }));
export const TEACH = {
  絆: [tl('pmain', [3, 5, 7, 9, 10, 11, 12, 13, 14, 15], { rel: 3 }), { pmain: 15, camp: 1 }], 得意率: [tl('spec', [10, 13, 16, 20, 25, 30, 35, 40, 45, 50]), { spec: 50, pfr: 10 }], 提示: [tl('hint', [30, 33, 36, 40, 45, 50, 55, 60, 70, 80]), { hint: 80 }],
  助力: [tl('non', [20, 22, 24, 26, 28, 30, 32, 34, 37, 40], { aid: 1 }), { non: 20, aid: 1 }], 體力: [tl('cost', [1, 2, 3, 4, 5, 6, 8, 10, 12, 15]), { pcost: 15 }],
  特化: [[5, 6, 7, 8, 9, 10, 13, 16, 20, 25].map(v => ({ main: v, lim: v })), {}], 研鑽: [tl('more', [20, 22, 24, 27, 30, 35, 40, 50, 65, 80]), {}], 協力: [tl('fr', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { add: 1 }), {}],
  不屈: [[45, 40, 35, 30, 25, 20, 15, 10, 5, 0].map((v, i) => ({ safe: v, peff: [0, 0, 0, 0, 0, 0, 0, 1, 3, 5][i] })), {}], 兩道: [[1, 2, 3, 4, 5, 8, 11, 15, 20, 25].map((v, i) => ({ sub: v, peff: [1, 2, 3, 4, 5, 7, 9, 11, 13, 15][i] })), {}],
};
const MAXI = new Set(['rel', 'more', 'aid']), merge = l => { const r = {}; for (const e of l) if (e) for (const k in e) r[k] = k == 'safe' ? Math.min(r[k] ?? 999, e[k]) : MAXI.has(k) ? Math.max(r[k] || 0, e[k]) : (r[k] || 0) + e[k]; return r; };
/** slots＝每個演目 [教義,轉成前的教義]，lvs＝演目等級，perf＝一起練的人各自的演目 */
export const teach = (slots, lvs, perf) => merge(perf.flatMap(p => p >= 0 && slots[p] ? [TEACH[slots[p][0]][0][lvs[p] - 1], slots[p][1] ? TEACH[slots[p][1]][1] : null] : []));
const PE = [[2, 20, 0, 0], [3, 25, 0, 0], [4, 30, 0, 0], [5, 40, 0, 10], [6, 50, 0, 20], [7, 60, 0, 30], [8, 80, 0, 50], [10, 100, 0, 100], [12, 135, 20, 120], [15, 170, 25, 120]];
export const SHOW = [[[0, 20, 20, 0], [5, 40, 50, 0]], [[5, 40, 50, 0], [10, 60, 100, 0]], [[10, 60, 100, 30], [20, 80, 150, 100]]]; // [友情,得意率,提示,比賽加成] × [成功,大成功]
/** 駿大祭：e＝teach()，bonus＝發表會的友情加成，pr＝演目稽古的等級（0＝一般訓練），aid＝助力的支持還有效，all＝五種卡都有 */
export function festivalUp(lo, t, rainbow, e, bonus, pr, aid, all) {
  let fb = 0, eff = aid ? 5 : 0, main = e.main || 0, sp = 0, lim = 100 + (e.lim || 0), slim = lim; const P = PE[pr - 1];
  if (rainbow) fb += bonus + (e.fr || 0) + (pr ? P[0] + (e.pfr || 0) : 0); else eff += e.non || 0;
  if (pr) { eff += e.peff || 0; main += e.pmain || 0; if (all) { sp = P[1]; lim += P[2]; slim += P[3]; } }
  const f = (b, x, y) => Math.trunc(b * (100 + fb) * x * y / 1e6) - b;
  return lo.map((b, i) => i == 5 ? Math.min(f(b, 100 + eff + sp, 100), slim) : Math.min(i == t ? f(b, 100 + eff, 100 + main) : f(b, 100 + eff + (e.sub || 0), 100), lim) + (pr ? 10 : 0));
}

// ── 整場 ──
// 友人卡事件：[第一次一起練, 之後 40%, 外出 1～6, 新年, 結束]。hp 會吃卡片的事件回復量
const e = (pt = 0, hp = 0, x = {}) => ({ pt, hp, mo: 1, ...x }), all = v => [v, v, v, v, v];
const FRIEND = {
  onsen: { first: { pt: 3, rel: 5 }, again: { pt: 5 }, out: [e(0, 0, { st: all(3) }), e(15, 0, { mh: 4, st: [10, 0, 10, 0, 10] }), e(20, 0, { st: [0, 25, 0, 0, 0] }), e(10, 0, { st: all(8) }), e(25, 0, { st: [15, 0, 20, 0, 0] }), e(30, 0, { st: [20, 0, 0, 25, 0] })], year: e(0, 0, { mh: 4, st: [0, 8, 8, 8, 0] }), end: () => 40 },
  dreams: { first: { mo: 1, mh: 4, rel: 5 }, again: {}, out: [e(5), e(10, 30, { mh: 4 }), e(10, 30), G => G.hp >= 80 ? e(20) : e(0, 50), e(5, 30), e(20, 30)], year: e(5), end: () => 45 },
  ramen: { first: { pt: 5, mo: 1, mh: 4, rel: 15 }, again: { pt: 7 }, out: [G => G.maxHp - G.hp >= 15 ? e(5, 25) : e(5), e(0, 35, { mh: 4 }), e(10, 30), G => G.maxHp - G.hp > 20 ? e(0, 50) : e(20), e(10, 30), e(10, 40)], year: e(), end: () => 50 },
  festival: { first: { pt: 5, mo: 1, mh: 4, rel: 15 }, again: { pt: 4 }, out: [G => G.maxHp - G.hp >= 15 ? e(0, 25) : e(5), e(10, 35), e(10, 30), G => G.maxHp - G.hp >= 30 ? e(0, 50) : e(20), e(5, 35), e(20, 35)], year: e(5), end: s => s >= 7 ? 50 : 40 },
};
const camps = (from, len, race) => { const r = []; for (let t = from, n = len; n > 0; t++) { r.push(t); if (!race(t)) n--; } return r; };
/** BC 的目標賽程（turn＝回合），照場地和距離挑 */
const ROUTE = { '1': [21, 34, 42, 54], '2': [23, 33, 46, 59], '3': [24, 34, 46, 60], '4': [24, 34, 46, 60], d1: [21, 29, 45, 50], d2: [24, 36, 43, 52], d3: [24, 37, 45, 60], d4: [24, 37, 45, 60] };
/** 評分：每 1 點能力、PT、體力、幹勁、羈絆值多少（PT 看得比能力重十倍） */
const TERMS = {
  dreams: [[100, 1000, 600, 1000, 10000, 24000, 1000, 350], [100, 1000, 750, 1000, 10000, 24000, 700, 300], [100, 1000, 750, 1000, 10000, 24000, 1200, 350], [100, 1000, 600, 1000, 10000, 24000, 1100, 400]],
  ramen: [[100, 1000, 300, 1000, 20000, 20000, 900, 225], [100, 1000, 300, 1000, 20000, 20000, 500, 175], [100, 1000, 300, 1000, 20000, 20000, 200, 50], [100, 1000, 0, 0, 0, 0, 0, 0]],
  ramenUma: [[100, 200, 100, 1000, 9000, 9000, 500, 225], [100, 200, 90, 1000, 9000, 9000, 250, 175], [100, 200, 95, 1000, 9000, 9000, 50, 50], [100, 1000, 0, 0, 0, 0, 0, 0]],
};
/**
 * 跑一場育成，回傳各來源的 PT。kind＝劇本，goal＝目標賽程 {回合:等級}
 * o：grow 成長率、factor 青因子（各屬性幾個 ★3）、order 溫泉挖掘順序（三年）、route BC 路線、guests 特雷森軒的路人數、uma＝用對照組的評分
 */
export function run(kind, cards, goal, o = {}) {
  const grow = o.grow ?? [0, 0, 0, 0, 0], factor = o.factor ?? [6, 0, 0, 0, 0], FR = FRIEND[kind], end = kind == 'dreams' ? 69 : 78;
  const sup = cards.map(c => ({ c, rel: Math.min(100, val({ ...c, sp: [] }, 14, 0, {}) + sumOf(cards, x => sumOf(x.sp, k => k[0] == 115 && k[1] == 14 ? k[2] : 0))), next: 0, now: 0, at: [], hint: false, fc: 0, perf: -1 }));
  const count = [0, 0, 0, 0, 0, 0, 0]; for (const c of cards) count[c.type]++;
  const types = count.filter(x => x).length, fri = sup.find(x => x.c.type == 5), nf = sup.filter(x => x.c.type < 5), raceB = sumOf(cards, c => (c.s[15] || 0) + (c.u[15] || 0)), evHp = fri ? (100 + (fri.c.s[25] || 0)) * (100 + (fri.c.u[25] || 0)) / 1e4 : 1, evSt = fri ? (100 + (fri.c.s[26] || 0)) * (100 + (fri.c.u[26] || 0)) / 1e4 : 1;
  const pt = { init: 120 + sumOf(cards, c => (c.s[32] || 0) + (c.u[32] || 0)), train: 0, camp: 0, special: 0, goalRace: 0, race: 0, eval: 0, event: 0 }, n = { train: 0, camp: 0, special: 0, race: 0, goalRace: 0, rest: 0, out: 0, rain: 0, fail: 0 };
  const st = (o.start ?? [110, 90, 110, 100, 100]).map((v, i) => v + sumOf(cards, c => (c.s[9 + i] || 0) + (c.u[9 + i] || 0))), G = { turn: 0, hp: 100, maxHp: 100, mo: 0 }, total = () => sumOf(Object.values(pt));
  let lv = [1, 1, 1, 1, 1], cnt = [0, 0, 0, 0, 0], gs = [], step = 0, fresh = 0, raced = new Set(), S, Q0, camp = false;
  if (kind == 'dreams') { const d = Math.min(...Object.keys(goal).map(Number)); goal = { [d]: 5 }; for (const t of ROUTE[o.route ?? 'd3']) goal[t] = 1; goal[69] = 1; }
  const goalTurns = Object.keys(goal).map(Number), isGoal = t => t in goal, campTurns = new Set(kind == 'festival' ? [13, 37, 61].flatMap(t => camps(t, 4, isGoal)) : [37, 38, 39, 40, 61, 62, 63, 64]);
  const HP = (v, max) => { if (v < 0) S.used?.(Math.min(-v, G.hp)); G.hp = Math.max(0, Math.min(Math.max(G.hp, max ?? G.maxHp), G.hp + v)); }, MO = v => { G.mo = Math.max(-2, Math.min(2, G.mo + v)); }, REL = (x, v) => { x.rel = Math.min(100, x.rel + v); };
  const add = ({ pt: p = 0, hp = 0, mo = 0, mh = 0, st: s }, src = 'event') => { pt[src] += p; G.maxHp += mh; if (hp) HP(hp); if (mo) MO(mo); if (s) for (const i of T5) st[i] += s[i]; };
  const friend = (x, r = 5) => { if (typeof x == 'function') x = x(G); add({ ...x, hp: Math.trunc((x.hp || 0) * evHp), st: x.st?.map(v => Math.trunc(v * evSt)) }); REL(fri, x.rel ?? r); };
  const who = t => sup.filter(x => x.at.includes(t)), crowd = t => gs.filter(x => x.at.includes(t)), num = t => who(t).length + crowd(t).length, inherit = () => factor.forEach((v, i) => { st[i] += v * 21; }), lvUp = () => { lv = lv.map(x => Math.min(5, x + 1)); };
  /** 每個指定訓練各多塞一張沒上場的支援卡；滿 5 人就擠掉路人 */
  const plus = on => { const c = shuffle(nf.filter(x => !x.at.length)), was = T5.map(t => [who(t), crowd(t)]); for (const t of on) { if (was[t][0].length >= 5) continue; let i = c.findIndex(x => !was[t][0].includes(x)); if (i < 0 && c.length < 6) { c.push(...shuffle([...nf])); i = c.findIndex(x => !was[t][0].includes(x)); } if (i < 0) continue; c.splice(i, 1)[0].at.push(t); if (was[t][0].length + was[t][1].length >= 5) was[t][1].at(-1).at = []; } };
  const spare = x => T5.filter(t => !x.at.includes(t) && num(t) < 5);
  const place = () => {
    const up = sumOf(sup, x => sumOf(x.c.sp, k => k[0] == 119 && x.rel >= k[3] ? k[1] : 0)), none = 50 * (100 - up);
    Q0 = { types, count, fans: 1, sp: total(), totalRel: sumOf(sup, x => x.rel), totalLv: camp ? 25 : sumOf(lv), fcount: c => sup.find(x => x.c == c).fc };
    do {
      for (const x of sup) { x.at = []; if (x.c.type == 5 && G.turn < 3 && (kind == 'onsen' || kind == 'festival')) continue; const w = x.c.type < 5 ? (100 + (x.c.s[19] || 0)) * (100 + (x.c.u[19] || 0)) * (100 + special(x.c, 19, x.rel, Q0)) * (100 + x.now + (S.spec?.(x) ?? 0)) / 1e4 : 0; let r = rnd() * (w ? w + 4e4 + none : 5e4 + none * 2); if (w && (r -= w) < 0) { x.at.push(x.c.type); continue; } let i = Math.trunc(r / 1e4); if (w && i >= x.c.type) i++; if (i < 5) x.at.push(i); }
      for (const x of gs) { const r = rnd() * (5e4 + none); x.at = r < 5e4 ? [Math.trunc(r / 1e4)] : []; }
      S.mod?.();
    } while (T5.some(t => num(t) > 5));
    S.placed?.();
  };
  /** 五個訓練的結果。hp 可以換成假設的體力 */
  const trains = (hp = G.hp, alt) => T5.map(t => {
    const mem = who(t), all = num(t), f0 = S.train(t, mem, all, alt), { lo, hi, rainbow } = f0; let f = 0;
    if (hp < 100) { f = (hp - 100) * (hp * 10 - F[t] - ((f0.lv ?? (camp ? 5 : lv[t])) - 1) * (t == 4 ? 1 : 4)) / 400; for (const x of mem) f *= (100 - (x.c.s[27] || 0)) * (100 - (x.c.u[27] || 0)) / 1e4; f = Math.max(0, Math.min(99, Math.ceil(f * (100 - (f0.safe ?? 0)) / 100))); }
    return { k: 'train', t, mem, all, tot: lo.map((v, i) => v + hi[i]), hp: f0.hp, f, rainbow, need: mem.filter(x => x.rel < x.c.need), x: f0 };
  });
  const race = (g, fin) => { const r = S.race?.(g, fin); if (r != null) return r; const b = g == 9 ? { 74: 40, 76: 60, 78: 80 }[G.turn] : fin ? [0, 45, 35, 35, 30, 30][g] : [0, 45, 35, 35, 30, 0][g]; return Math.trunc(b * (100 + raceB) / 100); };
  const raceAct = () => { const g = races[G.turn]; return g ? { k: 'race', pt: race(g, false), st: g == 1 ? 10 : g < 4 ? 8 : 5, back: raced.has(G.turn - 1) && raced.has(G.turn - 2) } : null; };
  const SLEEP = () => camp && !(kind == 'festival' && G.turn < 37) ? [[40, 1, 100]] : [[70, 0, 25], [50, 0, 62], [30, 0, 10], [30, -1, 3]];
  /** 通用評分（Dreams、特雷森軒）。w＝[能力,PT,體力,幹勁,羈絆,友人羈絆,體力低於 50 的扣分,負分倍率] */
  const yearEnd = t => [24, 48, 72].some(y => y >= t && y - t < 3 && Array.from({ length: y - t }, (_, i) => t + 1 + i).every(isGoal)), preCamp = t => [36, 60].some(y => y >= t && y - t < 3 && Array.from({ length: y - t }, (_, i) => t + 1 + i).every(isGoal));
  const worth = (w, s, p, hp, mo) => { const v = s * w[0] + p * w[1] + hp * w[2] + mo * w[3] + Math.min(0, G.hp + hp - 50) * w[6] * (preCamp(G.turn) ? 20 : 1); return v < 0 ? v * w[7] / 100 : v; };
  const rate = (w, a, extra = 0) => {
    if (a.k == 'train') return (worth(w, sumOf(a.tot.slice(0, 5)), a.tot[5], a.hp, 0) + sumOf(a.need, x => x.c.type == 5 ? w[5] : w[4]) + extra) * (1 - a.f / 100) + (a.t == 4 ? worth(w, 0, 0, a.hp, 0) : a.f >= 30 ? worth(w, -30, 0, 10, -2) : worth(w, -5, 0, 0, -1)) * a.f / 100;
    if (a.k == 'sleep') return sumOf(SLEEP(), ([h, m, p]) => worth(w, 0, 0, h, m) * p / 100) + extra;
    return 0;
  };
  const canOut = () => step >= 2 && step <= 6 && SLEEP().length > 1;

  const S_ = { onsen, dreams, ramen, festival };
  S = S_[kind]();

  // 事件佇列
  const q = [], seen = new Map(), com = new Set(shuffle([...nf]).slice(0, 3)); for (const x of nf) { q.push(['c', x], ['c', x]); if (x.c.rare >= 3) q.push(['c', x]); if (com.has(x)) q.push(['m', x]); } q.push(['o'], ['o'], ['h'], ...T5.map(i => ['u', i])); shuffle(q);
  inherit();
  for (let turn = 1; turn <= end; turn++) {
    if (fresh > 0) { fresh--; HP(5); }
    G.turn = turn; camp = campTurns.has(turn); S.start?.();
    for (const x of sup) { x.now = x.next; x.next = 0; x.hint = x.c.type < 5 && rnd() < (.025 + .05 * (100 + (x.c.s[18] || 0)) * (100 + (x.c.u[18] || 0)) / 1e4) * (1 + (S.hint?.(x) ?? 0) / 100); }
    if (step == 1 && rnd() < (fri.rel >= 60 ? .5 : .05)) { step = 2; friend(FR.out[0]); if (kind == 'onsen') fresh = pick([3, 3, 3, 3, 4, 4, 4, 5, 5, 6]); }
    if (turn == 31 || turn == 55) inherit();
    S.before?.(turn);
    if (turn % 2 == 0 && !(turn >= 37 && turn <= 40) && !(turn >= 60 && turn <= 63) && turn < 72 && q.length) { const [k, x] = q.shift(), s = (seen.get(x) || 0) + 1; let r; if (k == 'c') { seen.set(x, s); r = pick(s == 1 ? E1 : s == 2 ? E2 : E3); } else r = k == 'h' ? ev(10, 0, 0, 0) : k == 'u' ? ev(0, 0, 0, 0) : pick(E2); add({ hp: r.hp, mo: r.mo, pt: r.sp }); if (r.st) st[pick(T5)] += r.st; if (k == 'u') st[x] += 15; else if (k != 'h') st[k == 'o' ? pick(T5) : x.c.type] += k == 'c' ? [0, 10, 15, 20][s] : 10; if (k == 'c' || k == 'm') REL(x, 7); }
    if (turn == 25 && step >= 2) friend(FR.year);
    place();
    let a; do { a = isGoal(turn) ? S.goal?.() ?? { k: 'goal' } : S.select(); if (a.free) a.free(); } while (a.free);
    const ok = a.k != 'train' || rnd() * 100 >= a.f;
    if (a.k == 'goal') { const g = goal[turn], p = race(g, true); pt.goalRace += p; n.goalRace++; raced.add(turn); S.goalSt?.(g); }
    else if (a.k == 'race') { pt.race += a.pt; n.race++; HP(-15); if (a.back) MO(-1); raced.add(turn); st[pick(T5)] += a.st; }
    else if (a.k == 'sleep') { n.rest++; let r = rnd() * 100; for (const [h, m, p] of SLEEP()) if ((r -= p) < 0) { HP(h); MO(m); break; } }
    else if (a.k == 'out') { n.out++; friend(FR.out[step - 1]); S.outing?.(); step++; }
    else if (a.k == 'pr') S.pr();
    else if (!ok) { n.fail++; if (a.t == 4) HP(a.hp); else if (a.f >= 30) { HP(10); MO(-2); } else MO(-1); S.done?.(a, false); }
    else {
      const src = a.x.src ?? (camp ? 'camp' : 'train'); pt[src] += a.tot[5]; n[src]++; if (a.rainbow) n.rain++; for (const i of T5) st[i] += a.tot[i]; if (a.hp) HP(a.hp);
      if (!camp && src != 'special' && ++cnt[a.t] >= 4 && lv[a.t] < 5) { lv[a.t]++; cnt[a.t] = 0; }
      const hs = a.mem.filter(x => x.hint), allHint = S.allHint?.(a), h = allHint ? null : hs.length ? pick(hs) : null, nu = sumOf(a.mem, x => sumOf(x.c.sp, k => k[0] == 122 && k[1] == 19 ? k[2] : 0)), rb = (S.rel?.(a) ?? 0) + sumOf(sup, x => sumOf(x.c.sp, k => k[0] == 121 ? k[1] + (a.mem.includes(x) ? k[2] : 0) : 0));
      for (const x of a.mem) { REL(x, (x.c.type == 5 ? 4 : 7) + rb + (x == h || allHint && x.c.type < 5 ? 5 : 0)); x.next += nu; if (a.rainbow) x.fc++; }
      for (const x of allHint ? a.mem.filter(x => x.c.type < 5) : h ? [h] : []) if (x.c.type == 4 && rnd() < (o.uma ? 1 : .12)) pt.event += 5; // 提示事件剛好給能力時，智力卡多 5 PT
      if (a.mem.some(x => x.c.type == 5)) { if (step == 0) { friend(FR.first); step = 1; } else if (rnd() < .4) friend(FR.again); }
      if (rnd() <= .2) HP(5);
    }
    if (a.k != 'train' || ok) S.done?.(a, true);
    S.after?.(turn);
  }
  if (step >= 2) pt.event += FR.end(step); pt.event += 10; S.end();
  return { pt, n, total: total(), st, x: S.info?.() };

  // ── 溫泉鄉 ──
  function onsen() {
    const SP = { 疾驅: [2, [[0, 400]], 5, { fr: [15, 0, 20, 0, 0] }], 堅忍: [2, [[1, 400]], 5, { fr: [0, 20, 0, 20, 0] }], 明晰: [2, [[2, 400]], 5, { fr: [0, 0, 0, 0, 20], goal: 30 }], 天翔: [24, [[1, 270], [2, 180]], 15, { fr: [0, 0, 0, 0, 40], goal: 60 }], 健壯: [24, [[1, 180], [2, 270]], 15, { fr: [0, 40, 0, 0, 0], cost: 10 }], 剛腳: [24, [[0, 300], [2, 150]], 15, { fr: [0, 0, 40, 40, 0] }], 駿閃: [24, [[0, 300], [1, 150]], 15, { fr: [25, 0, 0, 0, 0], hint: 100 }], 秘湯: [48, [[0, 180], [1, 180], [2, 180]], 30, { fr: [45, 60, 60, 60, 60], more: 1 }], 傳說: [65, [[0, 90], [1, 90], [2, 90]], 0, { goal: 80 }] };
    const POW = [[5, 3, 0], [8, 5, 3], [12, 8, 4], [16, 11, 6], [20, 14, 8], [25, 18, 10], [30, 22, 12], [35, 25, 15]], WHO = [[0, 4, 1], [3, 0, 2], [2, 4, 1]], GIVE = [[2, 1, 0, 0, 2], [2, 0, 1, 2, 0], [0, 1, 2, 0, 2]], rk = v => v >= 1200 ? 7 : v >= 1000 ? 6 : v >= 600 ? 5 : v >= 400 ? 4 : v >= 300 ? 3 : v >= 200 ? 2 : v >= 100 ? 1 : 0, EQ = [0, 0, 30, 50, 70, 100, 130];
    const LINK = [['トウカイテイオー'], ['ミホノブルボン', 'トランセンド'], ['ホッコータルマエ', 'ワンダーアキュート']], base = WHO.map((w, s) => sumOf(w, (i => factor[i] * [10, 6, 3][w.indexOf(i)])) + 10 * LINK[s].filter(l => cards.some(c => c.jp == l)).length), SSR = fri?.c.rare == 3 ? 2 : 1;
    const order = o.order ?? [['明晰', '堅忍'], ['明晰', '堅忍', '天翔', '剛腳', '駿閃'], ['傳說', '秘湯', '明晰', '堅忍', '天翔', '剛腳', '駿閃', '疾驅', '健壯']], early = order[0].map(x => SP[x][1][0][0]), EO = [...[...new Set([...early, 0, 1, 2])].map(s => [s, 2]), [1, 3], [0, 4], [2, 3], [1, 6], [0, 6], [2, 6]];
    let ticket = 2, usedHp = 0, sr = false, act = 0, dug = [], cur = null, prog = {}, eq = [1, 1, 1]; const zero = { eff: 10, fail: 20, fr: [0, 0, 0, 0, 0], hint: 0, goal: 0, cost: 0, more: 0 }; let got = zero, live = zero, log = [];
    const choose = () => { const y = G.turn < 25 ? 0 : G.turn < 49 ? 1 : 2, ok = x => !dug.includes(x) && SP[x][0] < G.turn; cur = (G.turn >= 66 && ok('傳說') ? '傳說' : [...order[y], ...Object.keys(SP)].find(ok)) ?? null; const s = EO.find(([s, l]) => eq[s] < l); if (s) eq[s[0]]++; };
    const power = s => sumOf([0, 1, 2], i => POW[rk(st[WHO[s][i]])][i]) + EQ[eq[s]] + base[s];
    const where = () => { let p = prog[cur] || 0; const l = SP[cur][1]; for (let i = 0; i < l.length; i++) { if (p < l[i][1]) return [l[i][0], p, l[i][1] - p, l[i + 1]?.[0]]; p -= l[i][1]; } return null; };
    /** 挖掘：點數和加成 */
    const dig = b => { const r = { p: 0, st: all(0), hp: 0 }; if (camp || G.turn >= 73 || G.turn < 3 || !cur) return r; const w = where(); if (!w) return r; const [s, done, left, nx] = w, gain = (s, done, left, p) => { const c = Math.trunc((done + Math.min(left, p)) / 30) - Math.trunc(done / 30); for (const i of T5) r.st[i] += GIVE[s][i] * c; r.hp -= 3 * c; }, pw = power(s); r.p = Math.floor(b * (100 + pw) / 100); gain(s, done, left, r.p); if (r.p > left) { if (nx == null) r.p = left; else { const m = Math.floor((b - Math.ceil(left * 100 / (100 + pw))) * (100 + power(nx)) / 100); r.p = left + m; gain(nx, 0, 1e9, m); } } return r; };
    const rest = () => { if (!cur) return 1e9; let p = prog[cur] || 0, t = 0; for (const [s, l] of SP[cur][1]) { if (p >= l) { p -= l; continue; } t += (l - p) / (26.8 * (100 + power(s)) / 100); p = 0; } return t; };
    const ryokan = () => { const k = dug.length + 1; return k >= 7 && dug.includes('傳說') ? 4 : k >= 6 ? 3 : k == 5 ? 2 : k >= 3 ? 1 : 0; }, more = () => { const l = shuffle(sup.filter(x => x.at.length)).slice(0, 3); for (const x of l) { const s = spare(x); if (s.length) x.at.push(pick(s)); } }, give = k => { ticket = Math.min(3, ticket + k); };
    const train = (t, mem, all, alt) => { const on = alt ?? (act ? live : null), r = lower(BASE.onsen[t][(camp ? 5 : lv[t]) - 1], t, camp ? 5 : lv[t], mem, mem.length, G.mo, Q0, grow, on?.cost ?? 0), d = dig(25 + all); return { ...r, hi: (on ? onsenUp(r.lo, on.eff, r.rainbow ? on.fr[t] : 0) : all5()).map((v, i) => v + (d.st[i] || 0)), hp: r.hp + d.hp, safe: on?.fail ?? 0, dig: d }; }, all5 = () => [0, 0, 0, 0, 0, 0];
    const score = (a, can) => { const sc = (s, p, hp, mo, dg, rel) => (s * 10 + p * 100 + hp + mo * 100 + rel + dg * 100) * (G.hp + hp < 50 && G.turn < 49 && !can ? .88 : 1); if (a.k == 'race') return sc(a.st, a.pt, -15, a.back ? -1 : 0, a.dig.p, 0); const good = sc(sumOf(a.tot.slice(0, 5)), a.tot[5], a.hp, 0, a.x.dig.p, 1000 * a.need.length), bad = a.t == 4 ? sc(0, 0, a.hp, 0, 0, 0) : a.f >= 30 ? sc(-30, 0, 10, -2, 0, 0) : sc(-5, 0, 0, -1, 0, 0); return (good * (100 - a.f) + bad * a.f) / (100 - a.f + 1.45 * a.f); };
    const OUT = [[55, 7, 7], [53, 6, 7], [48, 6, 6], [43, 5, 6], [41, 4, 6], [36, 4, 5], [25, 3, 5], [24, 3, 3], [1, 2, 3]], LIMIT = { 傳說: 69, 秘湯: 57, 明晰: 11, 堅忍: 22, 天翔: 33, 剛腳: 45, 駿閃: 65, 疾驅: 99, 健壯: 99 };
    const bath = { k: 'bath', free() { for (const x of shuffle([...sup]).sort((a, b) => a.rel - b.rel).slice(0, 3)) REL(x, 10); HP(35 + sumOf(dug, x => SP[x][2]) + (sr ? 20 : 0), sr ? 150 : undefined); MO(1); if (sr) { pt.special += 100; n.special++; sr = false; usedHp = 0; } ticket--; act = 2; live = got; if (live.more) more(); } };
    return {
      spec: () => [0, 40, 70, 100, 120][ryokan()], hint: () => act ? live.hint : 0, train,
      used(h) { if (sr) return; const l = fri ? 42.5 : 50, a = Math.trunc(usedHp / l), b = Math.trunc((usedHp + h) / l), r = last([0, 0, 10, 20, 30, 40, 100], b); if (b > a && rnd() * 99 < r || rnd() < r / 400) sr = true; else usedHp += h; },
      start() { act = Math.max(0, act - 1); if (ryokan() == 4) sr = true; },
      before(t) { if (t == 25) G.hp + 20 > G.maxHp ? pt.event += 20 : HP(20); if (t == 40) st[3] += 10; if (t == 49) G.hp + 30 > G.maxHp ? pt.event += 35 : HP(30); if (t == 50) add({ hp: 20, mo: 1, st: all(5) }); if (t == 55) MO(1); if ([3, 25, 49, 66].includes(t)) choose(); if (t == 37 || t == 61) give(SSR); },
      placed() { if (act && live.more) more(); },
      goal() { const keep = G.turn == 49 ? 2 : G.turn == 50 ? 1 : 0; return G.turn < 73 && !act && ticket > keep && (got.goal > 0 || sr) ? bath : null; },
      race(g, fin) { if (!fin || g == 9) return null; const b = Math.trunc([0, 45, 35, 35, 30, 30][g] * 150 * (100 + raceB) / 10000); return act && live.goal && G.turn < 73 ? Math.trunc(b * (100 + live.goal) / 100) : b; },
      goalSt(g) { for (const i of shuffle([...T5]).slice(0, g == 9 ? 5 : [0, 5, 4, 4, 3, 3][g])) st[i] += Math.trunc((g == 9 ? 10 : 4.5) * (100 + raceB) / 100); },
      select() {
        const on = G.turn >= 3, can = on && !act && ticket > (G.turn == 49 ? 2 : G.turn == 50 ? 1 : 0), left = rest(), ts = trains(); for (const a of ts) a.s = score(a, can);
        const sl = { k: 'sleep', s: 0 }, r = raceAct(), list = [...ts, sl]; if (r) { r.dig = dig(15); r.s = r.back ? 0 : G.turn == 24 ? 1e9 : LIMIT[cur] - G.turn - left < .056 ? 0 : score(r, can); list.push(r); }
        let out = null; if (canOut()) { const [, lo, hi] = OUT.find(x => G.turn >= x[0]); out = { k: 'out', s: step < lo ? 1e9 : step >= hi || act ? 0 : ticket == 0 && left >= 2 ? 1e9 : sr || ticket + 1 - Math.trunc(left / 2) > 3 ? 0 : 1 }; if (out.s) list.push(out); else out = null; }
        const a = best(list), b = can ? bath : null; if (a.s >= 1e9 || !out && !b) return a;
        if (G.hp < 50 && (a.k != 'train' || a.t == 4)) { const m = trains(G.hp + 100); if (Math.max(...m.map(x => score(x, can))) > a.s) return out ?? b; }
        if (out && (a.k == 'race' && races[G.turn] != 1 || a.k == 'train' && a.mem.length <= 1)) return out;
        if (b) { if (sr || G.turn >= 49) return b; if (a.k == 'train') { if (a.f > 0 || a.rainbow && got.fr[a.t] > 0) return b; } const h = G.hp, mo = G.mo; MO(1); const m = trains(Math.min(G.maxHp, h + 35 + sumOf(dug, x => SP[x][2])), got), v = Math.max(...m.map(x => score(x, can))); G.mo = mo; if (v > a.s * 1.45) return b; }
        return a;
      },
      pr() { },
      done(a, ok) { if (!ok || !cur) return; const d = a.k == 'train' ? a.x.dig : dig(a.k == 'goal' || a.k == 'out' ? 25 : 15); if (!d.p) return; if (a.k != 'train') { for (const i of T5) st[i] += d.st[i]; if (d.hp) HP(d.hp); } prog[cur] = (prog[cur] || 0) + d.p; if (prog[cur] >= sumOf(SP[cur][1], x => x[1])) { dug.push(cur); log.push([cur, G.turn]); const e = SP[cur][3]; got = { ...got, fr: got.fr.map((v, i) => v + (e.fr?.[i] || 0)), goal: got.goal + (e.goal || 0), hint: got.hint + (e.hint || 0), cost: got.cost + (e.cost || 0), more: got.more || e.more || 0 }; give(SSR); choose(); } },
      outing() { if (step < 2) return; sr = true; give(step == 6 ? 2 : 1); },
      after(t) { const p = { 24: [150, 10], 48: [200, 30], 72: [300, 40] }[t]; if (p) { add({ pt: p[0], st: all(p[1]) }, 'eval'); if (t < 72) lvUp(); else give(SSR); } },
      end() { pt.eval += 250; }, info: () => log,
    };
  }
  // ── Dreams ──
  function dreams() {
    const NAME = ['エスポワールシチー', 'ラブズオンリーユー', 'レッドディザイア', 'フォーエバーヤング', 'マルシュロレーヌ'], own = shuffle(nf.filter(x => NAME.includes(x.c.jp))).slice(0, 3), team = [...own.map(x => ({ x, jp: x.c.jp })), ...shuffle(NAME.filter(j => !own.some(x => x.c.jp == j))).slice(0, 3 - own.length).map(jp => ({ jp }))].map(m => ({ ...m, g: 0, rank: 0, pos: -1 })), SSR = fri?.c.rare == 3;
    let par = [1, 1, 1], dp = 0, left = 0, dream = false; const PLAN = [[2, 3], [0, 3], [2, 5], [0, 4], [1, 5], [2, 8], [0, 8], [1, 8]], rank = () => Math.min(...team.map(m => m.rank)), low = () => { for (let k = 0; k < 3; k++) { const m = team.map((m, i) => [m, m.g * 1000 + m.rank * 10 + i]).sort((a, b) => a[1] - b[1])[0][0]; if (m.g < 3) m.g++; } }, any = () => { const l = team.filter(m => m.g < 3); if (l.length) pick(l).g++; };
    const meet = (max, p) => { dp += p; left = max == 8 && G.turn == 60 ? 4 : 2; while (dp >= 5) { const ok = PLAN.find(([i, l]) => par[i] < l && par[i] < max) ?? [0, 1, 2].filter(i => par[i] < max).map(i => [i]).at(0); if (!ok) break; par[ok[0]]++; dp -= 5; } };
    const join = t => dream ? team : team.filter(m => m.pos == t), W = () => TERMS.dreams[G.turn <= 12 ? 0 : G.turn <= 24 ? 1 : G.turn <= 48 ? 2 : 3], GA = () => G.turn <= 12 ? 24000 : G.turn <= 24 ? 16000 : G.turn <= 48 ? 8000 : 10000;
    return {
      spec: () => last(D.spec, rank()), hint: () => last(D.hint, rank()),
      start() { dream = false; for (const m of team) m.pos = pick(T5); },
      placed() { for (const m of team) if (m.x) { if (m.x.at.length) m.pos = m.x.at[0]; else m.x.at = [m.pos]; } },
      before(t) { if (t == 3) { meet(3, SSR ? 10 : 8); left = 0; } const p = { 25: 40, 41: 60, 49: 40, 59: 60 }[t]; if (p) pt.eval += p; if (camp) any(); },
      train(t, mem) { const l = camp ? 5 : lv[t], r = lower(BASE.dreams[t][l - 1], t, l, mem, mem.length, G.mo, Q0, grow, dream ? D.cost[par[0]] : 0, dream ? 300 : 100), u = dreamsUp(r.lo, t, r.rainbow, join(t), rank(), par, dream); return { ...r, ...u, safe: dream ? D.fail[par[2]] : 0, src: dream ? 'special' : undefined }; },
      rel: () => dream ? D.rel[par[2]] : 0, allHint: () => dream && par[1] >= 5,
      race(g, fin) { if (!fin) return null; const i = goalTurns.indexOf(G.turn); return Math.trunc((i < 2 ? 105 : i < 5 ? 135 : 150) * (100 + raceB) / 100); },
      select() {
        const w = W(), ga = GA(), ord = team.map(m => m).sort((a, b) => a.rank * 100 + a.g - b.rank * 100 - b.g), ts = trains(); for (const a of ts) a.s = rate(w, a, sumOf(join(a.t), m => ga + 1000 * (2 - ord.indexOf(m))));
        if (dream) return best(ts);
        const r = raceAct(), sl = { k: 'sleep' }; sl.s = rate(w, sl); const list = [...ts, sl]; if (r) { r.s = 1; list.push(r); } const a = best(list), gap = sumOf(team, m => 3 - m.g), full = team.filter(m => m.g == 3).length, D_ = { k: 'dream', free() { left--; dream = true; const l = shuffle([...nf]).slice(0, 5); for (const x of sup) x.at = l.includes(x) ? [...T5] : []; } };
        if (left > 0) {
          if (G.turn >= 69 - left) return D_; const e = (Math.trunc((G.turn - 1) / 12) + 1) * 12; if (e - G.turn + 1 - goalTurns.filter(t => t >= G.turn && t <= e).length <= left || a.k == 'race') return D_;
          if (a.k == 'train') { const m = a.mem.length + join(a.t).length; if (G.turn <= 12) { if (nf.some(x => x.rel >= 80) && (!a.rainbow && m < 3 || full >= 2)) return D_; } else if (G.turn <= 24) { if (T5.some(t => nf.filter(x => x.c.type == t && x.rel >= 80).length >= 2) && (!a.rainbow && m < 5 || m < 3)) return D_; } else if (full <= 1 && (!a.rainbow && m < 5 || m < 3)) return D_; }
          if (G.turn >= 25 && a.k == 'sleep' && gap <= 2) return D_;
        }
        if (canOut() && gap >= 2) { if (a.k == 'sleep' || G.hp <= 70 && a.k == 'race') return { k: 'out' }; if (gap >= 3 && G.hp <= 50 && ord[0].g <= 1) return { k: 'out' }; }
        if (a.k == 'race' && G.hp - 15 <= 50) return canOut() ? { k: 'out' } : sl;
        return a;
      },
      done(a, ok) { if (!ok) return; if (a.k == 'train') { for (const m of join(a.t)) if (m.g == 3) { m.g = 0; m.rank++; dp += SSR ? 2 : 1; } else m.g++; } else if (a.k == 'sleep' || a.k == 'goal') any(); },
      outing() { if (step >= 2) low(); },
      after(t) { const p = { 12: [15, 3], 24: [25, 5], 36: [30, 5], 48: [60, 8], 60: [110, 8] }[t]; if (t == 16) pt.eval += 10; if (p) { add({ pt: p[0], hp: 15, mo: 1 }, 'eval'); if (t == 24 || t == 48) lvUp(); meet(p[1], SSR ? 5 : 4); } },
      end() { pt.eval += 100; }, info: () => [team.map(m => m.rank), par],
    };
  }
  // ── 特雷森軒 ──
  function ramen() {
    const SETS = [['SAPPORO', 'HAKODATE', 'NIIGATA', 'FUKUSHIMA', 'TOKYO'], ['NAKAYAMA', 'CHUKYO', 'KYOTO', 'HANSHIN', 'KOKURA'], Object.keys(REGION).slice(10, 20), ['FINALS1', 'FINALS2', 'FINALS3']], GB = { 861: [5, 4, 1], 771: [5, 4, 1], 852: [5, 3, 2], 762: [5, 4, 1], 933: [6, 2, 2], 843: [5, 3, 2], 753: [5, 3, 2], 663: [4, 4, 2], 654: [4, 3, 3], 744: [5, 3, 2], 555: [4, 3, 3] };
    let period = 0, regs = [], bg = [0, 0, 0], ga = [0, 0, 0], tips = [], hid = 0, hotP = 0, eating = null, tipAt = [], rmj = [0, 0, 0], log = [], eatN = 0;
    const has = i => tips.filter(x => x == i).length, tip = i => { tips.push(i); if (tips.length > 10) tips.shift(); }, hide = k => { hid = Math.min(4, hid + k); }, fill = (i, v) => { if (v <= 0) return; ga[i] += v; if (ga[i] >= 7) { ga[i] = 0; tip(i); } };
    /** 三個地區：照卡組的訓練種類蓋得最滿的一組 */
    const choose = p => {
      ga = [0, 0, 0]; hotP = 0; const val = l => sumOf(T5, t => (count[t] + (t == 0 ? .1 : 0)) * Math.max(0, ...l.map(r => REGION[r].on.includes(t) ? 100 + REGION[r].fr + REGION[r].eff : 0))) + .1 * sumOf(l, r => sumOf(REGION[r].on, t => count[t])) + (l.includes('NAKAYAMA') ? 50 : 0);
      if (p == 3) { eating = [REGION[SETS[3].reduce((a, b) => val([b]) > val([a]) ? b : a)], 0]; return; }
      let top = null; const s = SETS[p]; for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) for (let k = j + 1; k < s.length; k++) { const l = [s[i], s[j], s[k]], v = val(l); if (!top || v > top[0]) top = [v, l]; } const l = o.regions?.[p] ?? top[1]; regs = l.map(r => REGION[r]);
      const u = [0, 1, 2].map(i => sumOf(regs, r => r.use[i])), idx = [0, 1, 2].sort((a, b) => u[b] * 10 + b - u[a] * 10 - a), g = GB[+[...u].sort((a, b) => b - a).join('')]; bg = [0, 0, 0]; idx.forEach((x, i) => { bg[x] = g[i]; }); tips = [0, 1, 2, 0, 1, 2]; hide(2);
    };
    const param = (a) => { if (G.turn >= 73 || G.turn < 3) return [0, 0, 0]; const cap = l => l.map((v, i) => Math.min(7 - ga[i], v)), b = cap(camp ? [7, 7, 7] : bg); if (a.k != 'train') return b; b[tipAt[a.t]] += 1 + Math.trunc((2 * a.mem.length + a.all - a.mem.length) / 2); return cap(a.rainbow ? b.map(v => v + 2) : b); };
    const W = () => TERMS[o.uma ? 'ramenUma' : 'ramen'][Math.min(3, period)], up = (r, t, e, b) => ramenUp(r.lo, t, r.rainbow, hotP, period, rmj[0], e, b), TH = o.th ?? [25000, 30000, 30000];
    const train = (t, mem, all, alt) => { const l = camp ? 5 : lv[t], r = lower(BASE.ramen[t][l - 1], t, l, mem, all, G.mo, Q0, grow, 0), e = alt ? [alt, rankBonus(hotP, period)] : eating; return { ...r, hi: up(r, t, e?.[0], e?.[1]), safe: e ? RB[period].fail : 0, src: eating && G.turn < 73 ? 'special' : undefined }; };
    return {
      spec: () => G.turn < 3 ? 0 : hot(hotP)[1] + rmj[1], hint: () => G.turn < 3 ? 0 : hot(hotP)[2] + rmj[2], train,
      start() { period = Math.trunc((G.turn - 1) / 24); if (G.turn >= 73) { HP(20); MO(1); } },
      before(t) { if (t == 3) { gs = Array.from({ length: o.guests ?? 11 - nf.length }, () => ({ at: [] })); choose(0); } if (t == 37 || t == 61) { HP(15); MO(1); hide(2); } else if (camp) { HP(10); hide(1); } tipAt = shuffle([0, 0, 1, 1, 2, 2]); },
      mod() { if (G.turn >= 73) plus(T5); },
      race(g, fin) { if (!fin) return null; return g == 9 ? 2 * Math.trunc({ 74: 40, 76: 60, 78: 80 }[G.turn] * (100 + raceB) / 100) : Math.trunc(45 * 150 * (100 + raceB) / 10000); },
      allHint: () => !!eating && period == 2,
      select() {
        const w = W(), ts = trains(), tv = a => { const p = param(a); return sumOf(p) * 200 + 6000 * p.filter((v, i) => ga[i] + v >= 7).length; }; for (const a of ts) a.s = rate(w, a, G.turn < 73 ? tv(a) : 0);
        if (eating && G.turn < 73) return best(ts.filter(a => eating[0].on.includes(a.t)));
        const r = raceAct(), sl = { k: 'sleep' }; sl.s = rate(w, sl, G.turn < 73 ? tv(sl) : 0); const list = [...ts, sl]; if (r) { r.s = worth(w, r.st, r.pt, -15, r.back ? -1 : 0) + (G.turn < 73 ? tv(r) : 0); list.push(r); } let a = best(list);
        if (G.turn >= 3 && G.turn < 73) {
          const gain = param(a), now = tips.length + gain.filter((v, i) => ga[i] + v >= 7).length, miss = sup.filter(x => x.rel < x.c.need).length, k = yearEnd(G.turn) || now > 10 || yearEnd(G.turn + 1) && now >= 5 ? 0 : preCamp(G.turn) ? hid > 2 ? 0 : now <= 7 ? 1.5 : 1 : camp && !(G.turn == 40 || G.turn == 64) ? hid > 2 ? 0 : 1 : period == 0 && miss >= 3 ? .3 : 1; let eat = null;
          for (const g of regs) {
            const use = g.use.map((u, i) => Math.max(0, u - has(i))), need = sumOf(use); if (need > Math.min(2, hid) || period == 0 && need) continue; while (hid > 2 && period && sumOf(use) < Math.min(2, hid - 2)) { const i = [0, 1, 2].filter(i => use[i] < g.use[i]).sort((x, y) => has(x) - g.use[x] - has(y) + g.use[y])[0]; if (i == null) break; use[i]++; }
            const m = trains(G.hp, g).filter(x => g.on.includes(x.t)).map(x => ({ x, s: rate(w, x, tv(x)) })), v = Math.max(...m.map(y => y.s)) - (a.s > 0 ? a.s : 0) + 50 * g.fr; if (!eat || v > eat.v) eat = { v, g, use };
          }
          if (eat && (k == 0 || eat.v >= TH[period] * k)) return { k: 'eat', free() { const { g, use } = eat; eatN++; hid -= sumOf(use); g.use.forEach((u, i) => { for (let j = use[i]; j < u; j++) tips.splice(tips.indexOf(i), 1); }); eating = [g, rankBonus(hotP, period)]; if (period == 0) for (const x of sup) REL(x, 10); hotP += GAINP[period] * (10 + Math.min(5, Math.trunc(hotP / GAINP[period] / 10))); if (g.add) plus2(g.on); } };
        }
        if (a.k == 'race' && G.hp - 15 <= 50 && sl.s > 0) a = sl;
        if (canOut() && hid <= 2 && G.turn > 24) { const out = step - 2, min = G.turn >= 65 ? 5 : G.turn >= 55 ? 4 : G.turn >= 49 ? 3 : G.turn >= 41 ? 2 : G.turn >= 31 ? 1 : 0; if (a.k == 'sleep' || !yearEnd(G.turn) && (a.k == 'race' || a.k == 'train' && G.hp < 65) && out < min) return { k: 'out' }; }
        return a;
      },
      done(a, ok) { if (ok && G.turn < 73) param(a).forEach((v, i) => fill(i, v)); },
      outing() { if (step >= 2) hide(2); },
      after(t) { if (t <= 72) eating = null; if (![24, 48, 72].includes(t)) return; const ok = hotP >= GOALP[period]; log.push([hotP, eatN]); add({ pt: [[50, 100], [75, 150], [150, 250]][period][+ok], hp: [30, ok ? 40 : 30, 30][period] + [0, 3, 3, 5, 5][tips.length > 4 ? -1 : tips.length] || 40 }, 'eval'); if (ok) lvUp(); rmj = RMJ[period][+ok]; choose(period + 1); },
      end() { }, info: () => log,
    };
    function plus2(on) { plus(on.length == 5 ? shuffle([...T5]).slice(0, 5) : on); }
  }
  // ── 駿大祭 ──
  function festival() {
    const LINK = { 'ダイワスカーレット': 0, 'マヤノトップガン': 2, 'ユキノビジン': 3, 'ノーリーズン': 1, 'ブラストワンピース': 4 }, OVER = [[3, 1], [0, 3], [4, 0], [2, 4], [1, 2]], max = fri?.c.rare == 3 ? 10 : 6, five = types >= 5;
    let g = [0, 0, 0, 0, 0], L = [1, 1, 1, 1, 1], slot = [], show = [0, 20, 0, 0], shows = [], aid = 0, map = T5; const on = () => G.turn >= 3, up = (i, k = 1) => { L[i] = Math.min(max, L[i] + k); }, lowest = (skip = true) => { const l = T5.filter(i => !skip || g[i] < 5); return l.length ? l.reduce((a, b) => L[b] < L[a] || L[b] == L[a] && g[b] < g[a] ? b : a) : -1; }, low = k => { for (; k-- > 0;) { const i = lowest(); if (i < 0) return; g[i]++; } }, prac = t => on() && (camp || G.turn >= 73 || g[t] >= 5), perfs = t => [...who(t), ...crowd(t)].map(x => x.perf);
    // 教義照演目的人數排：人最多的演目拿最值錢的教義
    const PLAN = [['助力', '體力', '提示', '得意率', '絆'], ['特化', '提示', '體力', '助力', '研鑽'], ['協力', '特化', '兩道', '不屈', '研鑽']], CAMP = [PLAN[0], ['特化', '體力', '研鑽', '提示', '助力'], ['協力', '特化', '研鑽', '不屈', '兩道']], set = l => { const old = Object.fromEntries(slot.map(s => [s[0], s])); const s = []; l.forEach((n, i) => { s[map[i]] = old[n]; }); slot = s; }, turn = l => { for (const [n, from] of l) { const i = slot.findIndex(s => s[0] == from); slot[i] = [n, from]; } };
    const add1 = p => { gs.push({ at: [], perf: p }); }, judge = i => { const ok = Math.min(...L) >= [3, 5, 6][i]; shows.push(ok); show = SHOW[i][+ok]; return ok; };
    const W = () => { const i = G.turn <= 24 ? 0 : G.turn <= 48 ? 1 : G.turn <= 72 ? 2 : 3; return o.uma ? [{ st: [.94, 1.66, 1, .98, .5], pt: 2.1, hp: 2.1, lv: 27.5, urge: 169, ga: 53.8 }, { st: [.82, 1.87, 1.9, 1.26, 2.4], pt: 2.1, hp: 5.7, lv: 13, urge: 92, ga: 103 }, { st: [.6, 1.4, 1.2, 1, 1.6], pt: 2.3, hp: 6.8, lv: 17, urge: 105, ga: 103 }, { st: [2, 1.5, 1.5, .75, 1.5], pt: 3, hp: 3, lv: 0, urge: 0, ga: 0 }][i] : { st: all(.25), pt: 2.5, hp: [2.1, 4.5, 5.5, 0][i], lv: [27.5, 13, 17, 0][i], urge: [169, 92, 105, 0][i], ga: [53.8, 80, 80, 0][i] }; };
    return {
      spec: x => on() ? show[1] + (teach(slot, L, [x.perf]).spec || 0) : 0, hint: x => on() ? show[2] + (teach(slot, L, [x.perf]).hint || 0) : 0,
      before(t) {
        if (t == 3) {
          const c = [0, 0, 0, 0, 0]; for (const x of nf) if (x.c.jp in LINK) c[x.perf = LINK[x.c.jp]]++; for (const x of shuffle(nf.filter(x => x.perf < 0))) c[x.perf = [x.c.type, ...OVER[x.c.type], ...T5].find(i => c[i] < 2)]++;
          map = [...T5].sort((a, b) => c[b] - c[a] || a - b); for (let i = 0; i < (fri ? 6 : 5); i++) { const p = i < 5 ? i : T5.reduce((a, b) => c[b] < c[a] ? b : a); c[p]++; add1(p); } slot = []; PLAN[0].forEach((n, i) => { slot[map[i]] = [n]; });
        }
        if ([13, 37, 61].includes(t)) { HP(15); MO(1); set(CAMP[Math.trunc(t / 24)].map(x => x)); }
      },
      mod() {
        if (!on()) return; const P = T5.filter(prac); for (const t of P) for (const x of [...sup, ...gs]) if (x.perf == t) x.at = [t, ...x.at.slice(1).filter(i => i != t)];
        for (const t of P) while (num(t) > 5) { const l = [...sup, ...gs].filter(x => x.at.includes(t)), x = l.find(x => x.perf != t) ?? l.at(-1); x.at = x.at.filter(i => i != t); }
        if (fri) { const l = P.filter(t => fri.at.includes(t) || num(t) <= 4); if (l.length) fri.at = [pick(l)]; }
        for (const t of T5) { const e = teach(slot, L, [t]), k = (e.add || 0) + (camp ? e.camp || 0 : 0); for (let i = 0; i < k; i++) { const l = nf.filter(x => x.perf == t && x.at.length == 1); if (!l.length) break; const x = pick(l), s = spare(x); if (s.length) x.at.push(pick(s)); } }
        if (G.turn >= 73) plus(P); if (five) for (const x of nf) if (x.at.some(t => P.includes(t))) x.hint = true;
      },
      train(t, mem, total) { const p = prac(t), e = on() ? teach(slot, L, perfs(t)) : {}, l = p ? L[t] : camp ? 5 : lv[t], r = lower(p ? PRACTICE[t][+(G.turn > 24)] : BASE.festival[t][l - 1], t, l, mem, total, G.mo, Q0, grow, (e.cost || 0) + (p ? e.pcost || 0 : 0)); return { ...r, lv: p ? 5 : l, hi: on() ? festivalUp(r.lo, t, r.rainbow, e, show[0], p ? L[t] : 0, aid > 0, five) : r.lo.map(() => 0), e, p, safe: G.turn >= 73 ? 100 : e.safe != null && G.hp >= e.safe ? 100 : 0, src: p ? 'special' : undefined, fin: G.turn >= 73 }; },
      allHint: a => a.x.p && five && L[a.t] >= 4,
      race(g, fin) { const b = raceB + show[3]; return Math.trunc((g == 9 ? { 74: 40, 76: 60, 78: 80 }[G.turn] : fin ? 72 : [0, 45, 35, 35, 30, 0][g]) * (100 + b) / 100); },
      select() {
        const w = W(), i = shows.length, goalLv = [3, 5, 6][i], dead = [24, 48, 68][i], ends = i > 2 ? 0 : [...campTurns].filter(t => !campTurns.has(t + 1) && t >= G.turn && t <= dead).length, short = T5.map(k => i > 2 ? 0 : Math.max(0, goalLv - L[k] - ends)), hf = Math.max(0, Math.min(1, (72 - G.turn) / 5)), gf = G.turn > 48 ? Math.max(0, Math.min(1, (72 - G.turn) / 3)) : 1;
        const hpV = d => { const v = Math.min(G.maxHp, G.hp + d); return ((v - G.hp) * w.hp - Math.max(0, 62 - v) * 5.6) * hf; }, gv = (k, v) => Math.max(0, Math.min(v, 5 - g[k])) * (w.ga * gf + (short[k] ? w.urge / 5 : 0)), neg = v => v < 0 ? v * 1.029 : v, l1 = () => { const k = lowest(); return k < 0 ? 0 : gv(k, 1); };
        const ts = trains(); for (const a of ts) { const x = a.x, e = x.e; let v = sumOf(T5, i => a.tot[i] * w.st[i]) + a.tot[5] * w.pt + hpV(a.hp + (x.fin ? 30 : 0)) + sumOf(a.need, y => G.turn > 72 ? 0 : y.c.type == 5 ? 30 : 20); if (on()) { if (!x.p) { const c = [0, 0, 0, 0, 0]; for (const y of [...a.mem, ...crowd(a.t)]) if (y.perf >= 0) c[y.perf] += y.c?.type == a.t && y.rel >= 80 ? 2 : 1; x.g = c; v += sumOf(T5, k => gv(k, c[k])); } else if (!camp && L[a.t] < max) v += w.lv + (short[a.t] ? w.urge : 0); if (x.p && e.aid) v += 30; if (e.more) v += (20 * w.pt + 20 * w.st[a.t] - 5 * w.hp * hf + w.ga) * e.more / 100; if (e.rel) v += sumOf(sup, y => !a.mem.includes(y) && y.rel < y.c.need ? 6 : 0); } const bad = a.t == 4 ? hpV(a.hp) : a.f >= 30 ? -30 + hpV(10) - 84 : -5 - 42 + hpV(0); a.s = neg(v) * (1 - a.f / 100) + neg(bad) * a.f / 100; }
        const sl = { k: 'sleep', s: sumOf(SLEEP(), ([h, m, p]) => neg(hpV(h) + m * 42 + (on() ? l1() : 0)) * p / 100) }, r = raceAct(), list = [...ts, sl]; if (r) { r.s = neg(r.pt * w.pt + r.st * w.st[0] + hpV(-15) - (r.back ? 42 : 0) + (on() ? l1() : 0)) - 100; list.push(r); }
        const out = canOut() ? { k: 'out', s: neg(hpV(0)) + l1() } : null; if (out) { const k = lowest(false); if (L[k] < max) out.s += w.lv + (short[k] ? w.urge : 0); list.push(out); } const a = best(list); return a.k == 'sleep' && out ? out : a;
      },
      done(a, ok) {
        if (!on() || !ok) return; if (a.k != 'train') return low(a.k == 'goal' ? 4 : 1); const x = a.x, e = x.e;
        if (x.fin) { HP(30); MO(1); } if (x.p) { if (!camp) { up(a.t); g[a.t] = 0; } } else if (x.g) T5.forEach(k => { g[k] = Math.min(5, g[k] + x.g[k]); });
        aid = x.p && e.aid ? 3 : Math.max(0, aid - 1); if (e.rel) for (const y of sup) REL(y, e.rel); if (e.more && rnd() * 100 < e.more) { pt.special += 20; HP(-5); low(1); }
      },
      outing() { if (step >= 2) up(lowest(false)); },
      after(t) {
        if (camp && !campTurns.has(t + 1)) { T5.forEach(k => up(k)); return; }
        if (t == 24) { const ok = judge(0); pt.eval += ok ? 200 : 100; if (ok) lvUp(); turn([['特化', '得意率'], ['研鑽', '絆']]); set(PLAN[1]); } if (t == 48) { const ok = judge(1); pt.eval += ok ? 300 : 150; if (ok) { lvUp(); T5.forEach(add1); } turn([['不屈', '提示'], ['兩道', '助力'], ['協力', '體力']]); set(PLAN[2]); } if (t == 68) { const ok = judge(2); pt.eval += ok ? 400 : 200; if (ok) { HP(30); MO(1); } }
      },
      end() { pt.eval += shows.every(x => x) ? 350 : 150; }, info: () => [shows.map(Number), L],
    };
  }
}
