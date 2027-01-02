// 咒馬：專門放降速技、拖慢對手的馬。禁止降速技的場次（plan.noDebuff）不顯示。卡組和技能由 tools/curse.mjs 在打包時排
import type { Event } from './types';
/** 金技只拿這些：獨佔力、慧眼（短距離的黃金城市用布陣）。dist＝哪些距離推薦（1 短、2 哩、3 中、4 長）。都跑追，留在最後面才打得到前面的對手 */
export const CURSERS: { name: string, look: string, style: 'sasi' | 'oikomi', dist: number[] }[] = [
	{ name: '草上飛', look: '穿岩之青', style: 'oikomi', dist: [1, 2, 3, 4] },
	{ name: '魯道夫象徵', look: '皇帝之路', style: 'oikomi', dist: [1, 2, 3, 4] },
	{ name: '優秀素質', look: 'RUN＆WIN', style: 'oikomi', dist: [1, 2, 3, 4] },
	{ name: '榮進閃耀', look: '精確無比巧克力師', style: 'oikomi', dist: [1, 2, 3, 4] },
	{ name: '愛麗速子', look: 'tach-nology', style: 'oikomi', dist: [1, 2, 3, 4] },
	{ name: '黃金城市', look: '秋櫻舞者', style: 'oikomi', dist: [1] }
];
/** 腳質按鈕下面的字和一句理由 */
export const curseNote = (e: Event): [string, string] => e.kind == 'loh' ? ['不建議', '三隻都計分，不建議帶。'] : e.id == 'cm41' ? ['少人用', '日服同場只有 7% 的馬專門降速。'] : ['可以帶', '主力夠強時，帶一到兩隻。'];
export const CURSE_SOURCES: [string, string][] = [['ウマ娘ラボ：10 月冠軍聯賽輔助馬育成', 'https://umamusumelabo.com/ikusei/supporter-chanmi-202610'], ['GameWith 降速馬育成', 'https://gamewith.jp/uma-musume/article/show/284144'], ['神ゲー攻略 降速馬育成', 'https://kamigame.jp/umamusume/page/162240697187987807.html'], ['神ゲー攻略 沙地降速馬育成', 'https://kamigame.jp/umamusume/page/274140394973885636.html'], ['巴哈：泳裝黃金船與咒馬', 'https://forum.gamer.com.tw/C.php?bsn=34421&snA=12207'], ['Game8 中距離降速馬育成', 'https://game8.jp/umamusume/615078'], ['Game8 一哩降速馬育成', 'https://game8.jp/umamusume/529750'], ['砂井裏鍵系主任：日本冠軍盃研究報告（影片）', 'https://www.youtube.com/watch?v=slzxOtQWWok']];
