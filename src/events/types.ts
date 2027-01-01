// 攻略資料格式。技能一律寫台服名稱，身距數字由程式帶入；打包時會檢查每個名稱都查得到。
export type Pick = [string, string?];          // [技能名, 說明]
export type Style = 'nige' | 'senkou' | 'sasi' | 'oikomi';
export type Char = { name: string, look: string, style: Style, tier: string, date: string, why: string, own?: string, evo?: string[] };
/** 支援卡：[卡片ID, 分級, 理由, 二選一時指定要選的技能?]；沒指定就由程式挑身距最高的。名稱、上線日、給什麼技能由打包時帶入 */
export type Use = '必備' | '優先' | '自由' | '替換';
export type CardPick = [number, Use, string, string?];
export type Table = { title: string, head: string[], rows: string[][], notes: string[] };
/** 別拿的技能：純文字＝四種腳質都顯示；只有某些腳質用得到的技能寫成 [腳質, 文字] */
export type Trap = string | [Style[], string];
export type Plan = {
	lead: string[], keys: string[], best: Style,
	styles: { [k in Style]: { verdict: string, why: string, must: Pick[], good: string[], inherit: Pick[], cards?: string, deck?: CardPick[], stud?: CardPick[], stats: string } },
	chars: Char[], stats: [string, string][], tables?: Table[], team: string[], trap: Trap[], dates?: [string, string][], sources: [string, string][]
};
export type Event = { id: string, kind: 'cm' | 'loh', no: number, name: string, course: number, season: number, weather: number, ground: number, est: string, jp: string, plan?: Plan };

export const GT = (kind: string, no: number): [string, string] => ['GameTora 賽場條件與台服預估日期', `https://gametora.com/zh-tw/umamusume/events/${kind == 'cm' ? 'champions-meeting?cm=' : 'league-of-heroes?loh='}${no}`];
export const KG = (name: string, id: string): [string, string] => ['kamigame ' + name, `https://kamigame.jp/umamusume/page/${id}.html`];
/** 「開跑搶位」段落的依據，每場攻略都附上 */
export const START: [string, string][] = [['uma.guide 走位技能（英文）', 'https://uma.guide/guides/skills-lane-movement'], ['N1729 逃馬三件套因子', 'https://n1729.com/umamusume-aoharu-leading-skills/'], ['GameWith 迴避危險', 'https://gamewith.jp/uma-musume/article/show/266304'], ['ウマ娘ラボ 開跑限速（PDM）', 'https://umamusumelabo.com/beginner/pacedownmode'], ['20マンモス 開跑限速的解除條件', 'https://note.com/200000is/n/n29b4c3df5cae'], ['ウマ娘ラボ 綠技與打好基礎', 'https://umamusumelabo.com/ikusei/chanmi-insigensen-202507']];
