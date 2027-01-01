// 賽事清單。一場一個攻略檔（同資料夾的 cm40.ts…）；沒有攻略檔的場次自動列試算結果
import { Days, Event, Plan } from './types';
import schedule from '../../data/schedule.json';
import { plan as cm40 } from './cm40';
import { plan as cm41 } from './cm41';
import { plan as cm42 } from './cm42';
import { plan as loh13 } from './loh13';
export * from './types';

const cm = (no: number, name: string, course: number, season: number, weather: number, ground: number, est: string, jp: string, plan?: Plan): Event => ({ id: 'cm' + no, kind: 'cm', no, name, course, season, weather, ground, est, jp, plan });
const loh = (no: number, course: number, season: number, est: string, jp: string, plan?: Plan): Event => ({ id: 'loh' + no, kind: 'loh', no, name: '', course, season, weather: 0, ground: 0, est, jp, plan });
// 季節 1春 2夏 3秋 4冬；天候 1晴 2陰 3雨 4雪；場地 1良 2略差 3差 4極差；0＝隨機。台服日期是 GameTora 預估，遊戲公告的正式日程寫在 data/schedule.json，有寫就以它為準
const LIST: Event[] = [
	cm(40, 'CLASSIC', 10807, 3, 1, 1, '2027/1/20', '2025/9/22～9/28', cm40),
	cm(41, 'SPRINT', 10302, 3, 2, 1, '2027/2/20', '2025/10/23～10/29', cm41),
	cm(42, 'MILE', 10903, 4, 1, 1, '2027/4/20', '2025/12/21～12/27', cm42),
	cm(43, 'LONG', 10506, 4, 1, 1, '2027/5/22', '2026/1/22～1/28'),
	cm(44, 'CLASSIC', 11703, 1, 1, 1, '2027/7/20', '2026/3/22～3/28'),
	cm(45, 'DIRT', 11709, 1, 1, 1, '2027/8/21', '2026/4/23～4/29'),
	cm(46, 'CLASSIC', 10606, 1, 2, 3, '2027/10/21', '2026/6/23～6/29'),
	cm(47, 'LONG', 10507, 2, 1, 1, '2027/11/21', '2026/7/24～7/30'),
	cm(48, 'MILE', 10603, 3, 1, 1, '2028/1/16', '2026/9/18～9/24'),
	cm(49, 'CLASSIC', 11203, 3, 1, 4, '2028/1/27', '2026/9/29～10/5'),
	cm(50, 'CLASSIC', 10808, 3, 2, 1, '2028/2/17', '2026/10/20～10/26'),
	cm(51, 'CLASSIC', 10606, 4, 1, 1, '2028/5/6', '2027/1/7～1/13'),
	loh(13, 11502, 3, '2027/3/21', '2025/11/21～11/30', loh13),
	loh(14, 10602, 4, '2027/6/15', '2026/2/15～2/24'),
	loh(15, 10801, 1, '2027/9/19', '2026/5/22～5/31'),
	loh(16, 10504, 2, '2027/12/12', '2026/8/14～8/23'),
	loh(17, 10810, 3, '2028/3/21', '2026/11/22～12/1')
];

const DAYS = schedule as unknown as { [id: string]: Days };
export const EVENTS = LIST.map(e => DAYS[e.id] ? { ...e, est: DAYS[e.id].run[0].split(' ')[0], days: DAYS[e.id] } : e);
/** 結束日的隔天 0 點（台灣時間）起算結束，從場次選單移除；沒有公布結束時間的不算 */
export const over = (e: Event, now = Date.now()) => { const d = e.days?.run[1]; if (!d) return false; const [y, m, day] = d.split(' ')[0].split('/').map(Number); return now >= Date.UTC(y, m - 1, day + 1) - 8 * 36e5; };
/** 場次選單列出的：還沒結束的；全部結束時照舊全列，畫面才不會是空的 */
export const live = (now?: number) => { const l = EVENTS.filter(e => !over(e, now)); return l.length ? l : EVENTS; };
/** 進站先開的一場：還沒結束、有攻略的裡面最早的 */
export const next = (now?: number) => { const day = (e: Event) => +new Date(e.est), l = [...live(now)].sort((a, b) => day(a) - day(b)); return l.find(e => e.plan) ?? l[0]; };
