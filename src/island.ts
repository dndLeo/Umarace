// 無人島的五次建設：順序照 kamigame「編成別のおすすめ施設建設例」的逐次表（網址在 events/types.ts 的 ISLAND），耐力固定只蓋到 1（使用者實測容易超過）
const STAT = ['速', '耐', '力', '根', '智'];
/** 五次建設各有幾格（友人卡 3 凸以上）；本能路線升到 Lv1～5 各要幾格；海之家 Lv1、Lv2 各要幾格 */
export const SLOTS = [4, 5, 6, 6, 8], COST = [1, 1, 2, 2, 3], HOUSE = [2, 3];

/**
 * 一律是兩個 Lv5、兩個 Lv3、耐 1，加海之家 1：29 格剛好用完，技能點加成也是最多的（本能 Lv3 +1、Lv5 +2）。
 * 速度卡 2 張：力、根 Lv5，海之家第 2 次才蓋，而且那次第一個蓋（BWIKI 寫明從左到右的順序、Game8 也列第一個；kamigame 的表是照等級分組，不是先後）。智力卡 2 張：智、力 Lv5（同ウマ娘ラボ 的 33515）。其他：速＋根，力量卡 2 張時速＋力。
 * 速度卡 1 張時看馬的速度成長率：有的話速度設施不用到 5，照速度卡 2 張的蓋法（ウマ娘ラボ：速度設施的技能點比其他少，馬沒有速度成長率才蓋到 5）。
 * 第 3 次照 2＋1＋2＋1 格交錯蓋：兩格的（升 Lv3）a 先 b 後，一格的（升 Lv2）c 先 d 後，例如根 3、速 2、力 3、智 2（使用者指定）。
 * alt：第 5 次可以把這個 Lv5 換成海之家 2，格數一樣，技能點加成少 1，換提示發生率 +100%→+200%、支援卡出現率 +10→+20（kamigame；兩個來源都建議海之家停在 1）。
 */
export function island(types: string[], grow = 0) {
	const n = (t: string) => types.filter(x => x == t).length, late = n('智') < 2 && (n('速') >= 2 || grow > 0), low = '耐';
	const [a, b] = n('智') >= 2 ? ['智', '力'] : late ? ['根', '力'] : ['速', n('力') >= 2 ? '力' : '根'];
	const [c, d] = STAT.filter(x => x != a && x != b && x != low).sort((x, y) => +(y == '速') - +(x == '速') || Math.sign(n(y)) - Math.sign(n(x)) || STAT.indexOf(x) - STAT.indexOf(y));
	const up = [...(late ? [[a, b, c, d], ['海之家', a, b, low]] : [[a, b, '海之家'], [a, b, c, d, low]]), [a, c, b, d], [a, b, c], [a, b, d]], lv: { [k: string]: number } = {};
	const steps = up.map(list => list.map(t => [t, lv[t] = (lv[t] ?? 0) + 1] as const)), digits = () => STAT.map(t => lv[t]).join('');
	const final = digits() + '1'; lv[b]--;
	return { steps, final, alt: [b, digits() + '2'] };
}
