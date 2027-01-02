import type { Info } from '@source';
import type { Event, Style } from './events';

/** 季節／天候／場地條件是否符合這場；LoH 的天候場地隨機，不當作符合 */
export function fits(s: Info, e: Event) {
	if (!s.env) return true;
	const now: {[k: string]: number} = { season: e.season, weather: e.weather, ground_condition: e.ground, time: 2 };
	return s.env.some(b => b.every(([k, op, v]) => now[k] ? op == '==' ? now[k] == v : op == '!=' ? now[k] != v : op == '>=' ? now[k] >= v : op == '<=' ? now[k] <= v : false : false));
}

/** CM 9 匹、LoH 12 匹 */
export const runners = (e: Event) => e.kind == 'cm' ? 9 : 12;
/** 一條名次條件在 n 匹時是第幾名到第幾名。% 先換成名次（四捨五入）再比，不含的那種（.5）往後或往前一名：9 匹的 >50 是第 5 名以後不含第 5 名 */
const span = ([a, b, ra, rb]: number[], n: number) => { const at = (x: number) => Math.round(n * x / 100); return [Math.max(a, ra % 1 ? at(ra - 0.5) + 1 : at(ra), 1), Math.min(b, rb % 1 ? at(rb + 0.5) - 1 : at(rb), n)]; };
/** 名次條件換算成第幾名到第幾名；沒有名次條件回傳 null */
export function rankRange(s: Info, e: Event): [number, number] | null {
	if (!s.rank) return null;
	const all = s.rank.map(r => span(r, runners(e))).filter(([a, b]) => a <= b);
	return all.length ? [Math.min(...all.map(x => x[0])), Math.max(...all.map(x => x[1]))] : null;
}
// 各腳質平常跑在第幾名（9 匹）；名次條件完全對不上的技能不算有效
const SEAT: { [k in Style]: [number, number] } = { nige: [1, 3], senkou: [2, 5], sasi: [3, 7], oikomi: [6, 9] };
/** 平常跑在第幾名到第幾名，依出賽匹數換算 */
export const seats = (e: Event, st: Style) => SEAT[st].map(x => Math.round(x * runners(e) / 9)) as [number, number];
/** 跑在第 p 名時，這招的名次條件過不過 */
export const passes = (s: Info, e: Event, p: number) => !s.rank || s.rank.some(r => { const [a, b] = span(r, runners(e)); return p >= a && p <= b; });
export function reachable(s: Info, e: Event, st: Style) {
	const r = rankRange(s, e), k = runners(e) / 9;
	return !r || r[0] <= Math.round(SEAT[st][1] * k) && r[1] >= Math.round(SEAT[st][0] * k);
}
