// 攻略資料格式。技能一律寫台服名稱，身距數字由程式帶入；打包時會檢查每個名稱都查得到。
export type Pick = [string, string?];          // [技能名, 說明]
export type Style = 'nige' | 'senkou' | 'sasi' | 'oikomi';
export type Char = { name: string, look: string, style: Style, tier: string, date: string, why: string, own?: string, evo?: string[] };
/** 支援卡：[卡片ID, 分級, 理由]；名稱、上線日、給什麼技能由打包時帶入 */
export type Use = '必備' | '優先' | '自由' | '替換';
export type CardPick = [number, Use, string];
export type Table = { title: string, head: string[], rows: string[][], notes: string[] };
export type Plan = {
	lead: string[], keys: string[], best: Style,
	styles: { [k in Style]: { verdict: string, why: string, must: Pick[], good: string[], inherit: Pick[], cards?: string, deck?: CardPick[], stud?: CardPick[], stats: string } },
	chars: Char[], stats: [string, string][], tables?: Table[], team: string[], trap: string[], dates?: [string, string][], sources: [string, string][]
};
export type Event = { id: string, kind: 'cm' | 'loh', no: number, name: string, course: number, season: number, weather: number, ground: number, est: string, jp: string, plan?: Plan };

export const GT = (kind: string, no: number): [string, string] => ['GameTora 賽場條件與台服預估日期', `https://gametora.com/zh-tw/umamusume/events/${kind == 'cm' ? 'champions-meeting?cm=' : 'league-of-heroes?loh='}${no}`];
export const KG = (name: string, id: string): [string, string] => ['kamigame ' + name, `https://kamigame.jp/umamusume/page/${id}.html`];
