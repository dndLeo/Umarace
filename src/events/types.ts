// 攻略資料格式。技能一律寫台服名稱，身距數字由程式帶入；打包時會檢查每個名稱都查得到。
export type Pick = [string, string?];          // [技能名, 說明]
export type Style = 'nige' | 'senkou' | 'sasi' | 'oikomi';
export type Char = { name: string, look: string, style: Style, tier: string, date: string, why: string, own?: string, evo?: string[], /** 換過卡、或點的耗體力技和其他馬不一樣的才寫：[不進溫存, 全程追比, 一個白回抵, 一個金回抵]，由 tools/stamina.mjs 寫入；超過劇本上限時寫「1800＋1 個金回」 */ need?: Need, /** 建議跑大逃的馬（tools/fresh.mjs 的 BIG），只列在「大逃」、不列在「逃」，這是她的耐力：[場上只有她一隻大逃, 還有別隻大逃一起搶]，由 tools/stamina.mjs 寫入 */ big?: [Need, Need] };
/** [不進溫存, 全程追比, 一個白回抵, 一個金回抵] */
export type Need = [number | string, number | string, number, number];
/** 支援卡：[卡片ID, 分級, 理由, 二選一時指定要選的技能?]；沒指定就由程式挑身距最高的。名稱、上線日、給什麼技能由打包時帶入 */
export type Use = '必備' | '優先' | '自由' | '替換';
export type CardPick = [number, Use, string, string?];
export type Table = { title: string, head: string[], rows: string[][], notes: string[] };
/** 別拿的技能：純文字＝四種腳質都顯示；只有某些腳質用得到的技能寫成 [腳質, 文字] */
export type Trap = string | [Style[], string];
export type Plan = {
	lead: string[], keys: string[], best: Style,
	/** 這場禁止降速技：會讓別人變慢的技能（含「速度吞噬者」這種自己也提速的）都不發動，不列入計算 */
	noDebuff?: true,
	/** 「大逃」的評語和一句理由；有推薦的大逃馬（chars 的 big）才寫 */
	big?: { verdict: string, why: string },
	styles: { [k in Style]: { verdict: string, why: string, must: Pick[], good: string[], inherit: Pick[], cards?: string, deck?: CardPick[], stud?: CardPick[], stats: string } },
	/** 加速度建議湊到多少（含固有） */
	accel: string,
	/** 各腳質：加速合計 0.2、0.4、0.6、0.8、1.0 各快幾身（tools/accel.mjs） */
	accels: { [k in Style]: number[] },
	chars: Char[], stats: [string, string][], tables?: Table[], team: string[], trap: Trap[], sources: [string, string][]
};
export type Event = { id: string, kind: 'cm' | 'loh', no: number, name: string, course: number, season: number, weather: number, ground: number, est: string, jp: string, plan?: Plan, /** 遊戲公告的正式日程（data/schedule.json），有就不標預估 */ days?: Days };
/** 正式日程，台灣時間。run＝活動舉辦、pick＝選擇聯盟或編組隊伍，各是 [開始, 結束]；還沒公布的結束時間是空字串 */
export type Days = { run: [string, string], pick?: [string, string], from: string };

export const GT = (kind: string, no: number): [string, string] => ['GameTora 賽場條件與台服預估日期', `https://gametora.com/zh-tw/umamusume/events/${kind == 'cm' ? 'champions-meeting?cm=' : 'league-of-heroes?loh='}${no}`];
export const KG = (name: string, id: string): [string, string] => ['kamigame ' + name, `https://kamigame.jp/umamusume/page/${id}.html`];
/** 「開跑搶位」段落的依據，每場攻略都附上 */
export const START: [string, string][] = [['uma.guide 走位技能（英文）', 'https://uma.guide/guides/skills-lane-movement'], ['N1729 逃馬三件套因子', 'https://n1729.com/umamusume-aoharu-leading-skills/'], ['GameWith 迴避危險', 'https://gamewith.jp/uma-musume/article/show/266304'], ['ウマ娘ラボ 開跑限速（PDM）', 'https://umamusumelabo.com/beginner/pacedownmode'], ['20マンモス 開跑限速的解除條件', 'https://note.com/200000is/n/n29b4c3df5cae'], ['ウマ娘ラボ 綠技與打好基礎', 'https://umamusumelabo.com/ikusei/chanmi-insigensen-202507']];
/** 無人島建築順序的依據（src/island.ts），用無人島卡組的攻略附上 */
export const ISLAND: [string, string][] = [['ウマ娘ラボ 無人島施設建設', 'https://umamusumelabo.com/beginner/mujintou-build'], ['kamigame 無人島攻略', 'https://kamigame.jp/umamusume/page/370932836061955238.html'], ['BWIKI 無人島劇本', 'https://wiki.biligame.com/umamusume/%E6%97%A0%E4%BA%BA%E5%B2%9B%E5%89%A7%E6%9C%AC%E7%AE%80%E4%BB%8B']];
/** 溫泉鄉劇本的來源 */
export const ONSEN: [string, string][] = [['kamigame 溫泉鄉挖掘順序', 'https://kamigame.jp/umamusume/page/394590984991723674.html'], ['Game8 溫泉鄉攻略', 'https://game8.jp/umamusume/733883'], ['GameWith 溫泉鄉攻略', 'https://gamewith.jp/uma-musume/article/show/521054'], ['ウマ娘ラボ 溫泉鄉育成', 'https://umamusumelabo.com/beginner/onsen-ikusei-kiso'], ['wpstud 溫泉鄉（中文）', 'https://www.wpstud.com/UmaMusume/UmaOnsen.htm']];
/** Dreams、特雷森軒、駿大祭三個劇本的來源（台服還沒開，名稱是暫用） */
export const DREAMS: [string, string][] = [KG('Dreams 劇本攻略', '410596894020997717')];
export const RAMEN: [string, string][] = [KG('特雷森軒劇本攻略', '427218893275192287'), KG('特雷森軒卡組', '428924736643289151')];
export const FEST: [string, string][] = [KG('駿大祭劇本攻略', '445485771034516181'), KG('駿大祭卡組', '445588237663094924')];
