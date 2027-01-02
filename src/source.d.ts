// 打包時由 tools/build.mjs 算好：每場每腳質的卡片資料、PT、適合做因子的技能
declare module 'virtual:decks' {
	/** all＝身距表列的全部有效技能：[技能, 哪些戰馬卡給, 哪些種馬卡給] */
	export type Deck = { all: string[], cards: { [id: number]: [string, string, string, string, number[], number] }, /** 種馬卡二選一要選哪個 */ choose: { [id: number]: string[] }, factors: [string, [number, boolean][], number, number, number][], none: string[]; green: { cards: { [id: number]: [string, string][] } } };
	const decks: { [key: string]: Deck };
	export default decks;
}
/** 每個推薦角色的技能順序（tools/order.mjs 算的）。evo＝推薦進化：[粉技, 原本的金技, 多幾身, 是不是劇本的, 沒選的, 條件]；scen＝劇本 [名稱, 最多進化幾個, 距離限制]；plain＝自帶但算不出身距的；fast＝最先點的加速技 [名稱, 加速度]；accel＝角色固有的加速度；best＝推薦加速 [合計, 怎麼湊]；skip＝不用點 */
declare module 'virtual:order' { /** 支援卡清單的一列：[卡片, 分級, 名稱, 類型, 稀有度, 綠技幾個, 要寫的話, 台服上線日, 是不是預估] */ export type CardRow = [number, string, string, string, string, number, string[], string, number]; const order: { [key: string]: { name: string, look: string, /** 全點完要多少 PT：[卡片幾招, 花費, 自帶幾招, 花費, 卡片原價] */ pt: number[], /** 期望總 PT（data/pt.json） */ expect?: number, /** 這隻馬的六張卡和替換卡 */ cards: CardRow[], /** 速度成長率% */ grow: number, /** 開跑搶位：own＝自帶綠技、deck＝卡片綠技 [名稱, 要看什麼運氣]；need＝還差幾個；get＝[技能, 自帶嗎, 這副卡誰給, 其他推薦卡誰給] */ start: { own: [string, string][], deck: [string, string][], need: number, get: [string, boolean, string[], string[]][] }, deck: [number, string, string, boolean][], swap: { out: string, in: string, day: string, est: number, up: number, own: boolean, more: string[], less: string[] }[], evo: [string, string, number | null, boolean, string[], string][], scen: [string, number, string] | null, plain: string[], /** 先點加速：[技能, 加速度]，照單獨快幾身由大到小 */ fast: [string, number][], accel: number, best: [number, string[]], /** [金技, 白技（含繼承固有）]，各照 CP 值由高到低 */ speed: [string, number][][], debuff: string[], skip: string[] }[] }; export default order; }
/** 圖片網址：角色頭像用「名字|衣裝」查，支援卡用編號查 */
declare module 'virtual:curses' { /** 咒馬（tools/curse.mjs）：own＝自帶、take＝卡片、factor＝因子的降速技 [名稱, 效果] */ const curses: { [event: string]: { name: string, look: string, style: 'sasi' | 'oikomi', deck: [number, string, string][], /** 二選一要選的降速技 */ choose: [string, string[]][], /** 專打這場最推薦腳質的紅技 [名稱, 效果, 來源] */ main: [string, string, string][], own: [string, string][], take: [string, string][], factor: [string, string][] }[] }; export default curses; }
/** 圖片 */
declare module 'virtual:icons' { const icons: { [key: string]: string }; export default icons; }
/** 攻略角色的進化技能條件：名稱 → 條件 */
// main.ts 的資料來源。網站版用 source-files.ts（讀預先算好的檔案），單檔版用 source-single.ts（結果全在檔案裡）
declare module '@source' {
	export type Row = { b: number, lo: number, hi: number, x?: number };
	export type Info = { name: string, cat: string, sp: number | null, eff: string, rival: boolean, premise: boolean, debuff: boolean, /** 會讓別人變慢（含自己也提速的） */ hurts?: boolean, /** 固有是哪匹馬自帶的 */ who?: string, env?: [string, string, number][][], rank?: number[][] };
	export type Alt = { evo?: string, pre: string, cond: string, baseDuration: number, effects: {type: number, target: number, modifier: number}[] };
	export const courses: {[id: string]: any};
	export function info(): Promise<{[id: string]: Info}>;
	export function lazy(name: string): Promise<any>;
	export function alts(id: string): Promise<Alt[]>;
	/** 可能同步也可能稍後才呼叫 take */
	export function load(course: number, style: string, take: (rows: [string, Row][], done: number) => void): Promise<void> | void;
	export function near(courses: number[]): void;
}
