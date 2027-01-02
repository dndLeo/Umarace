// 咒馬：專門放降速技、拖慢對手的馬。禁止降速技的場次（plan.noDebuff）不顯示。卡組和技能由 tools/curse.mjs 在打包時排
import type { Event } from './types';
/** 有金色降速技的角色。dist＝金技本來就會發動的距離（1 短、2 哩、3 中、4 長）；獨佔力在其他距離靠繼承的 Adventure of 564 發動 */
export const CURSERS: { name: string, look: string, style: 'sasi' | 'oikomi', dist: number[] }[] = [
	{ name: '草上飛', look: '穿岩之青', style: 'sasi', dist: [1, 2, 3, 4] },
	{ name: '優秀素質', look: 'RUN＆WIN', style: 'sasi', dist: [1, 2, 3, 4] },
	{ name: '魯道夫象徵', look: '皇帝之路', style: 'sasi', dist: [1, 2, 3, 4] },
	{ name: '榮進閃耀', look: '精確無比巧克力師', style: 'sasi', dist: [1, 2, 3, 4] },
	{ name: '愛麗速子', look: 'tach-nology', style: 'sasi', dist: [1, 2, 3, 4] },
	{ name: '黃金城市', look: '純正/1928', style: 'sasi', dist: [2] },
	{ name: '曼哈頓咖啡', look: 'Creeping Black', style: 'oikomi', dist: [4] },
	{ name: '里見光鑽', look: '當家花旦・彌榮之翠', style: 'sasi', dist: [4] }
];
/** 腳質按鈕下面的字和一句理由 */
export const curseNote = (e: Event): [string, string] => e.kind == 'loh' ? ['不建議', '三隻都計分，不建議帶。'] : e.id == 'cm41' ? ['少人用', '日服同場只有 7% 的馬專門降速。'] : ['可以帶', '主力夠強時，帶一到兩隻。'];
export const CURSE_SOURCES: [string, string][] = [['Game8 中距離降速馬育成', 'https://game8.jp/umamusume/615078'], ['Game8 一哩降速馬育成', 'https://game8.jp/umamusume/529750'], ['砂井裏鍵系主任：日本冠軍盃研究報告（影片）', 'https://www.youtube.com/watch?v=slzxOtQWWok']];
