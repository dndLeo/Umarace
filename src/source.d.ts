// 打包時由 tools/build.mjs 算好：每場每腳質的卡片資料、PT、適合做因子的技能
declare module 'virtual:decks' {
	/** all＝身距表列的全部有效技能：[技能, 哪些戰馬卡給, 哪些種馬卡給] */
	export type Deck = { all: [string, string, string][], gold: [string, number][], pt: number[], plan: { cards: number, total: number, spare: number, take: number }[], cards: { [id: number]: [string, string, string, string, number[], number] }, give: { [id: number]: string[] }, choose: { deck: { [id: number]: string[] }, stud: { [id: number]: string[] } }, factors: [string, [number, boolean][], number, number][], none: string[]; green: { cards: { [id: number]: [[string, string][], string[]] }, war: [string, string][], base: [number, string[]], like: [number, string[]], move: [string, string[], string[]][], rich: [number, string, string, string, [string, string][], string[]][] } };
	const decks: { [key: string]: Deck };
	export default decks;
}
/** 每個推薦角色的技能順序（tools/order.mjs 算的）。evo＝推薦進化：[粉技, 原本的金技, 多幾身, 是不是劇本的, 沒選的, 條件]；other＝進化後算不出身距的金技；scen＝劇本 [名稱, 最多進化幾個, 距離限制]；plain＝自帶但算不出身距的；fast＝最先點的加速技 [名稱, 加速度]；accel＝[角色固有的加速度, fast 全點的合計]；first＝再來點的；next＝接著點；last＝PT 不夠從這裡放掉；skip＝不用點；weak＝[技能, 單獨幾身, 疊上去幾身, PT] */
declare module 'virtual:order' { const order: { [key: string]: { name: string, look: string, /** 速度成長率% */ grow: number, deck: [number, string, string, boolean][], swap: { out: string, in: string, day: string, est: number, up: number, own: boolean, more: string[], less: string[] }[], evo: [string, string, number | null, boolean, string[], string][], other: [string, string[]][], scen: [string, number, string] | null, plain: string[], fast: [string, number][], accel: [number, number], first: string[], next: string[], last: string[], skip: string[], weak: [string, number, number, number][] }[] }; export default order; }
/** 圖片網址：角色頭像用「名字|衣裝」查，支援卡用編號查 */
declare module 'virtual:icons' { const icons: { [key: string]: string }; export default icons; }
/** 攻略角色的進化技能條件：名稱 → 條件 */
// main.ts 的資料來源。網站版用 source-files.ts（讀預先算好的檔案），單檔版用 source-single.ts（結果全在檔案裡）
declare module '@source' {
	export type Row = { b: number, lo: number, hi: number, x?: number };
	export type Info = { name: string, cat: string, sp: number | null, eff: string, rival: boolean, premise: boolean, debuff: boolean, /** 固有是哪匹馬自帶的 */ who?: string, env?: [string, string, number][][], rank?: number[][] };
	export type Alt = { evo?: string, pre: string, cond: string, baseDuration: number, effects: {type: number, target: number, modifier: number}[] };
	export const courses: {[id: string]: any};
	export function info(): Promise<{[id: string]: Info}>;
	export function alts(id: string): Promise<Alt[]>;
	/** 可能同步也可能稍後才呼叫 take */
	export function load(course: number, style: string, take: (rows: [string, Row][], done: number) => void): Promise<void> | void;
	export function near(courses: number[]): void;
}
