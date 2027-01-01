// 打包時由 tools/build.mjs 算好：每場每腳質的卡片資料、PT、適合做因子的技能
declare module 'virtual:decks' {
	export type Deck = { gold: [string, number][], pt: number[], first: string[], plan: { cards: number, total: number, spare: number, take: number, factors: string[], drop: string[] }[], cards: { [id: number]: [string, string, string, string, number[], number] }, give: { [id: number]: string[] }, choose: { deck: { [id: number]: string[] }, stud: { [id: number]: string[] } }, factors: [string, [number, boolean][]][], none: string[]; green: { cards: { [id: number]: [[string, string][], string[]] }, war: [string, string][], base: [number, string[]], like: [number, string[]], move: [string, string[], string[]][], rich: [string, string, string, [string, string][], string[]][] } };
	const decks: { [key: string]: Deck };
	export default decks;
}
/** 攻略角色的進化技能條件：名稱 → 條件 */
declare module 'virtual:how' { const how: { [name: string]: string }; export default how; }
// main.ts 的資料來源。網站版用 source-files.ts（讀預先算好的檔案），單檔版用 source-single.ts（結果全在檔案裡）
declare module '@source' {
	export type Row = { b: number, lo: number, hi: number, x?: number };
	export type Info = { name: string, cat: string, sp: number | null, eff: string, rival: boolean, premise: boolean, debuff: boolean, env?: [string, string, number][][], rank?: number[][] };
	export type Alt = { evo?: string, pre: string, cond: string, baseDuration: number, effects: {type: number, target: number, modifier: number}[] };
	export const courses: {[id: string]: any};
	export function info(): Promise<{[id: string]: Info}>;
	export function alts(id: string): Promise<Alt[]>;
	/** 可能同步也可能稍後才呼叫 take */
	export function load(course: number, style: string, take: (rows: [string, Row][], done: number) => void): Promise<void> | void;
	export function near(courses: number[]): void;
}
