// 賽事攻略分頁：有人工攻略的照寫好的內容排，沒有的用試算結果自動列
import { courses, info, load, Row, Info } from '@source';
import { VENUE } from './text';
import { EVENTS, Event, Style, Pick } from './events';
import decks from 'virtual:decks';
import order from 'virtual:order';
import icons from 'virtual:icons';
import type { CardPick } from './events';
import { fits, rankRange, runners } from './fits';
import { island, SLOTS } from './island';
import { PLAN } from './deck';
import { titleOf } from './title';

const NAME: {[k: string]: [string, string]} = { nige: ['逃', '領頭'], senkou: ['先', '前列'], sasi: ['差', '居中'], oikomi: ['追', '後追'] };
const KIND = { cm: '冠軍聯賽 CM', loh: 'LoH 群英聯賽' };
const plainText = (s: string) => s.replace(/<[^>]+>/g, '');
/** 支援卡縮圖；名字就在旁邊，所以不用替代文字 */
const cardImg = (c: number) => icons[c] ? `<img class="card" src="${icons[c]}" alt="" width="56" height="56" loading="lazy">` : '';
const TYPES = ['速', '耐', '力', '意', '智', '友人', '團隊'], TYPE_NAME = ['速度', '耐力', '力量', '意志', '智力', '友人', '團隊'];
/** 一副卡排成一列：大圖、左下角類型、名字在下面。new＝這隻馬換上的卡 */
const cardRow = (list: (readonly [id: number, name: string, type: string, now?: boolean])[]) => `<ul class="cd">${[...list].sort((a, b) => TYPES.indexOf(a[2]) - TYPES.indexOf(b[2])).map(([c, n, t, now]) => { const k = TYPES.indexOf(t); return `<li${now ? ' class="new"' : ''}><span class="im">${cardImg(c)}<b class="ty${k}">${TYPE_NAME[k]}</b>${now ? '<em>換上</em>' : ''}</span>${n}</li>`; }).join('')}</ul>`;
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

export const place = (c: any) => `${VENUE[c.raceTrackId]} ${c.surface == 1 ? '草地' : '沙地'} ${c.distance}m${['', '', '・內', '・外', '・外→內'][c.course]}`;
const cornerNo = (c: any, i: number) => (i - c.corners.length % 4 + 8) % 4 + 1;

/** 賽道圖；spurt 為真時畫出衝刺起點 */
export function trackHtml(c: any, spurt = false) {
	const D = c.distance, pc = (m: number) => (m / D * 100).toFixed(2) + '%';
	const bar = (cls: string, a: number, len: number, t: string, top: number) => `<div class="${cls}" style="left:${pc(a)};width:${pc(len)};top:${top}px"><span>${t}</span></div>`;
	return bar('ph', 0, D / 6, '序盤', 0) + bar('ph', D / 6, D / 2, '中盤', 0) + bar('ph', D * 2 / 3, D / 3, '終盤', 0)
		+ c.corners.map((k: any, i: number) => bar('co', k.start, k.length, '彎' + cornerNo(c, i), 24)).join('')
		+ c.slopes.map((k: any) => bar(k.slope > 0 ? 'up' : 'dn', k.start, k.length, k.slope > 0 ? '上坡' : '下坡', 48)).join('')
		+ (spurt ? `<i style="left:${pc(D * 2 / 3)}"></i>` : '');
}

// 各賽道意志力 1200 全程追比比沒追比快幾身（tools/stamina.mjs，四種腳質平均）；0＝撐不到
const DUEL: { [course: number]: number } = { 10302: 2.6, 10903: 3.8, 10506: 2.6, 11703: 1.9, 11709: 2.2, 10606: 4.9, 10507: 0, 10603: 4.3, 11203: 4.8, 10808: 3.5, 11502: 2.4, 10602: 5.0, 10801: 2.2, 10504: 2.5, 10810: 3.5 };

/** 從賽道形狀推出哪類加速有用 */
export function analyze(c: any, id: number): string[] {
	const D = c.distance, s = D * 2 / 3, last = c.straights[c.straights.length - 1], m = (x: number) => Math.round(x) + 'm', out: string[] = [];
	const ci = c.corners.findIndex((k: any) => k.start <= s && s < k.start + k.length), fin = c.corners[c.corners.length - 1];
	const slope = c.slopes.find((k: any) => k.start <= s && s < k.start + k.length), on = slope ? `，同時在<b>${slope.slope > 0 ? '上坡' : '下坡'}</b>裡` : '';
	if (ci < 0) {
		const inLast = s >= last.start;
		out.push(`衝刺起點 ${m(s)} 在<b>${inLast ? '最終直線' : '直線'}</b>上${on}。${inLast ? '「最終直線」加速一開始就生效，彎道加速沒用。' : `「直線」加速有機會一開始就生效；「最終直線」加速要再等 ${m(last.start - s)}。`}`);
	} else if (ci == c.corners.length - 1) {
		out.push(`衝刺起點 ${m(s)} 在<b>最終彎道</b>${on}，再過 ${m(last.start - s)} 進最終直線。「終盤彎道」加速一開始就生效。`);
		if (last.start - s < 80) out.push(`「最終直線」加速只慢 ${m(last.start - s)}，也好用。`);
	} else {
		const gap = fin.start - s;
		out.push(`衝刺起點 ${m(s)} 在<b>第 ${cornerNo(c, ci)} 彎道</b>${on}。「終盤彎道」加速一開始就生效；「最終彎道」加速要再等 ${m(gap)}${gap < 80 ? '，還算能用' : '，會慢一拍'}。`);
	}
	const hit = (up: boolean) => c.slopes.find((k: any) => k.slope > 0 == up && k.start < s + 120 && k.start + k.length > s);
	const dn = hit(false), up = hit(true);
	if (dn) out.push(`下坡 ${m(dn.start)}～${m(dn.start + dn.length)} 蓋到加速區，下坡加速技有用。`);
	if (up) out.push(`上坡 ${m(up.start)}～${m(up.start + up.length)} 蓋到加速區，上坡加速技有用。`);
	if (!dn && !up) out.push(c.slopes.length ? '加速區沒有坡道，上坡、下坡加速技沒什麼用。' : '整條賽道沒有坡道，所有坡道技能都無效。');
	const L = D - last.start;
	out.push(`最終直線 ${m(L)}，${L < 340 ? '偏短，位置要在中盤就搶好。' : L > 450 ? '偏長，終盤提速有時間發揮，後段腳質比較追得上。' : '長度中等。'}`);
	const duel = DUEL[id];
	if (duel) out.push(`<b>追比</b>（並排加速）：意志力 1200、全程追比約快 ${duel.toFixed(1)} 身。${L > 450 ? '直線長，意志力值得練高，耐力也要留到終點。' : L < 340 ? '直線短，追比時間不長，先顧速度和力量，意志力再練滿。' : '意志力也盡量練滿。'}`);
	else if (duel === 0) out.push('<b>追比</b>（並排加速）需要體力剩 15% 以上，這個距離不帶回復技幾乎撐不到。');
	return out;
}

/** 名次條件文字 */
export function rankText(s: Info, e: Event) {
	const r = rankRange(s, e), n = runners(e);
	if (!r || r[0] == 1 && r[1] == n) return '';
	return r[0] == r[1] ? `第 ${r[0]} 名` : r[1] == n ? `第 ${r[0]} 名以後` : `第 ${r[0]}～${r[1]} 名`;
}
const INHERIT = ['inherit'], BASIC = ['gold', 'white'];
export function find(skills: {[id: string]: Info}, name: string, cats: string[]) {
	const id = Object.keys(skills).find(i => skills[i].name == name && cats.includes(skills[i].cat));
	if (!id) throw new Error('攻略裡的技能查不到：' + name);
	return id;
}

export function guideView(root: HTMLElement) {
	const S = { kind: 'cm' as 'cm' | 'loh', id: 'cm40', style: 'sasi' as Style, char: 0 };
	let skills: {[id: string]: Info} | null = null, rows: Map<string, Row> | null = null, rowsKey = '', failed = false;
	const ev = () => EVENTS.find(e => e.id == S.id)!;

	const line = (id: string, note: string, top = false) => {
		const s = skills![id], r = rows!.get(id) || { b: 0, lo: 0, hi: 0 };
		const sub = [s.cat != 'inherit' && s.sp ? s.sp + ' PT' : '', s.eff == 'both' ? '加速＋提速' : '', note].filter(Boolean).join('・');
		return `<tr><th scope="row"><b class="c-${s.cat}"></b><span>${esc(titleOf(s))}${top ? '<em class="top">優先</em>' : ''}${sub ? `<small>${esc(sub)}</small>` : ''}</span></th><td class="n">${r.b.toFixed(2)}</td><td>${r.hi - r.lo < 0.02 ? '固定' : `${r.lo.toFixed(1)}～${r.hi.toFixed(1)}`}</td></tr>`;
	};
	const table = (title: string, body: string) => body && `<h4>${title}</h4><table><thead><tr><th scope="col">技能</th><th scope="col">平均</th><th scope="col">最差～最好</th></tr></thead>${body}</table>`;
	// 依效果分段，加速在前；兩種都有的算加速
	type Item = readonly [id: string, note: string, top?: boolean];
	const GROUP: [string, string[]][] = [['加速', ['accel', 'both']], ['速度', ['speed']], ['其他（能力值、回復、起跑）', ['stat']]];
	const split = (list: Item[]) => GROUP.map(([t, effs]) => [t, list.filter(([id]) => effs.includes(skills![id].eff)).map(x => line(...x)).join('')]);
	const sections = (name: string, list: Item[]) => split(list).map(([t, body]) => table(name + t, body && `<tbody>${body}</tbody>`)).join('');
	const avg = (id: string) => rows!.get(id)?.b ?? 0;
	const picks = (list: Pick[], cats: string[], top = false): Item[] => {
		const x = list.map(([n, note]) => [find(skills!, n, cats), note || '', top] as const);
		return top ? x : x.sort((a, b) => avg(b[0]) - avg(a[0]));
	};

	// 沒有人工攻略：依試算自動挑。同一系列的金技／白技只列一筆，白技寫在說明
	function auto(e: Event) {
		const ids = [...rows!.keys()].filter(id => avg(id) > 0.05 && fits(skills![id], e)).sort((a, b) => avg(b) - avg(a));
		const group = (ok: (s: Info) => boolean, n: number) => {
			const seen = new Set<string>(), out: [string, string][] = [];
			for (const id of ids) {
				const s = skills![id], key = id.slice(0, 5);
				if (!BASIC.includes(s.cat) || !ok(s) || seen.has(key)) continue;
				seen.add(key);
				const w = s.cat == 'gold' && ids.find(x => x != id && x.startsWith(key) && skills![x].cat == 'white');
				out.push([id, [rankText(s, e), w ? `白技「${skills![w].name}」${avg(w).toFixed(2)} 身` : ''].filter(Boolean).join('・')]);
				if (out.length == n) break;
			}
			return out;
		};
		return sections('固有', ids.filter(id => skills![id].cat == 'inherit').slice(0, 10).map(id => [id, rankText(skills![id], e)] as const))
			+ sections('一般', [...group(s => s.eff == 'speed', 8), ...group(s => s.eff == 'accel' || s.eff == 'both', 8), ...group(s => s.eff == 'stat', 5)]);
	}

	const greenText = (g: [string, string][]) => g.map(([n, luck]) => n + (luck ? `（${luck}）` : '')).join('、');
	// 搶前排：綠技湊 3 個觸發「打好基礎」；逃馬加走位三件套；超過 2000m 時其他腳質靠「喜愛賽馬娘」解除開跑限速
	function startHtml(d: any, c: any) {
		const { war, base: [b, from], rich, like: [lb, likeFrom], move } = d.green, sure = war.filter((x: any) => !x[1]), luck = war.filter((x: any) => x[1]), nige = S.style == 'nige', front = nige || S.style == 'senkou', D = c.distance, gap = c.corners.length ? c.corners[0].start - D / 6 : 1;
		const combo = nige ? `<p><b>走位三件套：迴避危險＋取位天賦＋青春點火．智慧</b>（原價共 430 PT）。「迴避危險」開跑後把馬移到外側，另外兩招讓她快速切回內側；左右移動的時候速度約 +0.5 m/s（力量越高越多），所以能搶到領頭。身距表算不出這個效果。</p>
<ul>${move.map(([n, w, s]: any) => `<li><b>${n}：</b>${w.length ? w.join('、') + '，推薦卡組裡就有' : s.length ? '主推的六張沒有，從因子或' + s.join('、') + '補' : '推薦的卡都沒有，要靠因子'}</li>`).join('')}<li><b>青春點火．智慧：</b>台服現在沒有支援卡給，只能靠因子，借種馬時優先找。拿白技就好，金技切太快反而加速時間短</li><li><b>不要只帶「迴避危險」。</b>切不回來就會在第一個彎道跑外圈，至少要配另外兩招其中一招，兩招都有最穩</li><li>${gap > 0 ? `這場到第一個彎道有 ${Math.round(c.corners[0]?.start ?? D)}m，序盤結束前都還在直線，適合用` : '這場序盤還沒結束就進彎道，可能來不及切回內側，要小心用'}</li></ul>` : '';
		const fond = nige ? '' : D > 2000 ? `<p><b>「喜愛賽馬娘」很重要。</b>逃馬以外開跑都會被限速，提速技能可以提早解除。這招開跑 5 秒後、附近有 3 匹馬就發動，這場 ${D}m 來得及。${likeFrom.length ? `從${likeFrom.join('、')}拿。` : '這副卡沒有，要靠因子。'}</p>`
			: `<p><b>「喜愛賽馬娘」這場搶不到位置。</b>它的強項是提早解除開跑限速，但要 5 秒後才發動，2000m 以下限速那時已經結束。這場只當一般提速技，約 ${lb.toFixed(2)} 身（160 PT）；超過 2000m 的賽道才優先拿。</p>`;
		return `<h3>開跑搶位</h3>${combo}<p><b>綠技湊 3 個，觸發「打好基礎」。</b>${front ? `${NAME[S.style][1]}開跑就要搶位置，值得優先湊。` : `${NAME[S.style][1]}不用搶開頭，有餘力再拿。`}「打好基礎」要序盤先發動 3 個技能才會加速，綠技開跑就各算一個。單獨帶約快 <b>${b.toFixed(2)} 身</b>（100 PT）${nige ? '，搶到領頭的好處還沒算在內' : '，因為開跑有限速，效果比逃馬小'}。</p>
<p>這副卡會發動的綠技：${sure.length ? greenText(sure) : '沒有'}${luck.length ? `；看運氣的：${greenText(luck)}` : ''}。${sure.length < 3 ? `<b>還差 ${3 - sure.length} 個才穩</b>，用因子或下面的卡補。` : '提示都有拿到就湊得滿 3 個。'}${from.length ? `「打好基礎」從${from.join('、')}拿。` : '「打好基礎」這副卡沒有，要靠因子。'}</p>
${rich.length ? `<p>這場綠技多的卡（戰馬、種馬都能用）：</p><ul class="chars">${rich.map(([c, n, t, r, g, has]: any) => `<li class="pic">${cardImg(c)}<div><b>${n}</b>（${t}・${r}）：${greenText(g)}${has.length ? `；也給「${has.join('」「')}」` : ''}</div></li>`).join('')}</ul>` : ''}${fond}
<p class="sub">「打好基礎」${nige ? '和走位三件套' : ''}的 PT 沒有算進下面的表。</p>`;
	}

	/** 主推的六張（不含替換） */
	const sixOf = (id: string, list: CardPick[]) => cardRow(list.filter(x => x[1] != '替換').map(([c]) => [c, decks[id].cards[c][0], decks[id].cards[c][1]] as const));
	// 支援卡清單：分級、理由、給的好技能、上線狀態
	const cardList = (id: string, list: CardPick[], start: string, kind: 'deck' | 'stud') => `<ul class="chars">${list.map(([c, use, why]) => {
		const d = decks[id], [name, type, rare, date, [like, lv, rate, pt], est] = d.cards[c], [green, has] = d.green.cards[c];
		return `<li class="pic">${cardImg(c)}<div><div class="ch"><b class="use u${['必備', '優先', '自由', '替換'].indexOf(use)}">${use}</b><strong>${name}</strong><span>${type}・${rare}</span>${green.length ? `<b class="green${green.length > 1 ? '' : ' one'}">綠技 ${green.length}</b>` : ''}</div><p>${why}</p>${(d.choose[kind][c] ?? []).map(t => `<p class="sub"><b>事件二選一：</b>${t}</p>`).join('')}${green.length || has.length ? `<p class="sub">${[green.length && '綠技：' + greenText(green), has.length && `給「${has.join('」「')}」`].filter(Boolean).join('；')}</p>` : ''}${like || lv || pt ? `<p class="sub">滿凸：得意率 ${like}、提示 Lv+${lv}、提示率 +${rate}%、技能 PT +${pt}</p>` : ''}<p class="sub">${[d.give[c].length ? d.give[c].join('、') : '', date > start ? `<b class="soon">台服${est ? '預估' : ''} ${date} 才上線</b>` : `台服${est ? '預估' : ''} ${date} 上線`].filter(Boolean).join('；')}</p></div></li>`;
	}).join('')}</ul>`;
	// 這隻馬用的六張卡，和共用卡組不同的標出來並說明
	const deckOf = (x: (typeof order)[string][number]) => `<h4>這隻馬的支援卡</h4>${cardRow(x.deck)}${x.swap.map(w => `<p>${w.own ? `練她時不能帶自己的卡，<b>「${w.out}」換成「${w.in}」</b>` : `<b>「${w.out}」換成「${w.in}」</b>，整套多約 ${w.up.toFixed(1)} 身`}。${w.more.length ? `多拿到${w.more.join('、')}` : ''}${w.more.length && w.less.length ? '；' : ''}${w.less.length ? `少了${w.less.join('、')}` : ''}${w.more.length || w.less.length ? '。' : ''}${w.est ? `這張台服預估 ${w.day} 上線。` : ''}</p>`).join('') || '<p class="sub">和下面的共用卡組一樣，換別張沒有明顯更好。</p>'}`;
	// 技能順序：先點、接著點、PT 不夠先放掉、不用點
	/** 無人島五次建設：照這隻馬的六張卡排 */
	function islandHtml(x: (typeof order)[string][number]) {
		if (!x.deck.some(c => c[1] == '塔可拜茵')) return '';
		const { steps, final, alt } = island(x.deck.map(c => c[2]), x.grow);
		return `<h4>無人島建築順序（PT 優先）</h4><table class="info"><thead><tr><th scope="col" style="width:34%">第幾次</th><th scope="col">蓋什麼</th></tr></thead><tbody>${steps.map((s, i) => `<tr><th scope="row">第 ${i + 1} 次（${SLOTS[i]} 格）</th><td>${s.map(([t, lv]) => `${t}\u00a0${lv}`).join('、')}</td></tr>`).join('')}</tbody></table><p class="sub">數字是這次要蓋到的等級，Lv3 起都選「本能」路線。蓋完速耐力意智海是 ${final}。格數以塔可拜茵 3 凸以上計算。</p><p class="sub"><b>想多拿提示：</b>第 5 次的「${alt[0]} 5」換成「海之家 2」，蓋完是 ${alt[1]}，島訓練的技能 PT 加成少 1。</p>`;
	}
	/** 推薦進化的粉技：自帶金技各選一種，劇本金技最多選兩個 */
	function evoHtml(x: (typeof order)[string][number]) {
		const list = (s: boolean) => x.evo.filter(y => y[3] == s), item = ([n, o, up, s, rest, cond]: (typeof x.evo)[number]) => up == null ? `<li><b>${n}</b><span>${o} 進化。這個金技 CP 值不夠，PT 有剩再點</span>${cond ? `<small>條件：${esc(cond)}</small>` : ''}</li>` : n == o ? `<li><b>${o}</b><span>不要進化，進化成「${rest.join('」「')}」會少 ${up.toFixed(2)} 身</span></li>` : `<li><b>${n}</b><span>${o} 進化，${up >= 0.01 ? `整套多 ${up.toFixed(2)} 身` : '整套沒有更快'}</span>${!s && rest.length ? `<small>只能選一種，不選「${rest.join('」「')}」</small>` : ''}${cond ? `<small>條件：${esc(cond)}</small>` : ''}</li>`;
		const mine = list(false), sc = list(true), left = sc[0]?.[4] ?? [];
		return `<h4>推薦進化的粉技</h4>${mine.length ? `<p class="sub">自帶金技（同一個金技只能選一種）</p><ul class="evo">${mine.map(item).join('')}</ul>` : ''}${x.other.map(([o, a]) => `<p class="sub">「${o}」進化成「${a.join('」「')}」算不出身距，不影響速度。</p>`).join('')}${x.scen ? sc.length ? `<p class="sub">${x.scen[0]}劇本（最多進化 ${x.scen[1]} 個）</p><ul class="evo">${sc.map(item).join('')}</ul>${left.length ? `<p class="sub">「${left.join('」「')}」也能進化，但名額給上面的比較快。</p>` : ''}` : `<p class="sub">${x.scen[0]}劇本的粉技限${x.scen[2]}，這場沒有可推薦的，劇本金技不要進化。</p>` : ''}${x.evo.length ? '<p class="sub">條件用「；」分開的都要達成，「或」只要其中一個。</p>' : ''}`;
	}

	const skillOrder = (x?: (typeof order)[string][number]) => {
		let at = 0;
		const goal = ev().plan!.accel, own = x?.accel ?? 0;
		// 固有本身有加速度時，建議量扣掉固有，寫還要補多少
		const need = goal.replace(/[\d.]+/g, v => String(Math.max(0, +(+v - own).toFixed(3)))), enough = Math.max(...goal.match(/[\d.]+/g)!.map(Number)) <= own;
		const advice = !own ? `加速度建議 ${goal}` : enough ? `固有 ${own} 已經夠，不用再補` : `扣掉固有 ${own}，建議再補 ${need}`;
		// 括號裡的來源縮小，合成一個標籤，手機上才不會超過兩行
		const small = (n: string) => n.replace(/（.*）/, m => `<small>${m.replaceAll('）（', '・')}</small>`);
		const [fastBy, how] = ev().plan!.accels[S.style], row = (t: string, a: string[]) => `<tr><th scope="row">${t}</th>${a.map(v => `<td>${v}</td>`).join('')}</tr>`, r1 = (v: number) => Math.round(v * 10) / 10;
		const accelTable = `<table class="info acs"><thead><tr><th scope="col">加速合計</th>${fastBy.map((_, i) => `<th scope="col">${((i + 1) * .2).toFixed(1)}</th>`).join('')}</tr></thead><tbody>${row(`${NAME[S.style][0]}馬快幾身`, fastBy.map(v => r1(v).toFixed(1)))}${row('比前一格多', fastBy.map((v, i) => i ? `+${(r1(v) - r1(fastBy[i - 1])).toFixed(1)}` : ''))}</tbody></table><p>湊法 ${how}</p>`;
		const chips = (a: string[]) => `<ol class="sk" style="counter-reset:n ${(at += a.length) - a.length}">${a.map(n => `<li>${small(n)}</li>`).join('')}</ol>`;
		const plainList = (t: string, a: string[]) => a.length ? `<h4>${t}</h4><ul class="sk">${a.map(n => `<li>${small(n)}</li>`).join('')}</ul>` : '';
		return !x ? '' : `${deckOf(x)}${islandHtml(x)}${evoHtml(x)}${x.fast.length ? `<h4>先點加速（${advice}）</h4>${chips(x.fast.map(([n, v]) => `${n}${v ? `<b class="ac">+${v}</b>` : ''}`))}${accelTable}` : ''}<h4>再點速度（CP 值高到低）</h4>${chips(x.first)}${x.next.length ? `<h4>接著點</h4>${chips(x.next)}` : ''}${plainList('PT 不夠先放掉（由左到右放）', x.last)}${plainList('不用點', x.skip)}${plainList('自帶但算不出身距（回復等，看耐力需要再點）', x.plain)}${plainList('單看很高，一起帶就縮水（單獨→疊上去）', x.weak.map(([n, b, u, c]) => `${n}<small class="row">${b.toFixed(2)}→${u.toFixed(2)} 身，${c} PT</small>`))}`;
	};
	const useful = (e: Event) => `<h3>好用的技能</h3>${decks[e.id + S.style] ? '<p class="sub">推薦的戰馬卡、種馬卡給得到的有效技能全部列出，小字是哪張卡給的。種馬卡的要做成因子再繼承。</p>' : ''}`;
	/** 一般技能：攻略點名的排前面，再接卡片給得到的全部有效技能 */
	function basics(e: Event): Item[] {
		const q = e.plan!.styles[S.style], all = decks[e.id + S.style]?.all ?? [], from = new Map(all.map(([id, a, b]) => [id, [a && '戰馬：' + a, b && '種馬：' + b].filter(Boolean).join('；')]));
		const top = picks(q.must, BASIC, true), have = new Set(top.map(x => x[0])), rest = [...new Set([...picks(q.good.map(n => [n] as Pick), BASIC).map(x => x[0]), ...from.keys()])].filter(id => !have.has(id)).sort((a, b) => avg(b) - avg(a));
		return [...top.map(([id, note, t]) => [id, [plainText(note), from.get(id)].filter(Boolean).join('・'), t] as const), ...rest.map(id => [id, from.get(id) ?? ''] as const)];
	}
	const charsOf = (e: Event) => e.plan!.chars.filter(c => c.style == S.style);
	/** 點到的那隻：介紹、固有、進化、建議點的技能 */
	function charHtml(e: Event) {
		const c = charsOf(e)[S.char], list = order[e.id + S.style] ?? [];
		if (!c) return skillOrder(list[0]);
		const mine = list.find(x => x.name == c.name && x.look == c.look);
		return `<div class="ch"><b class="tier t${c.tier}">${c.tier}</b><strong>${c.name}</strong><span>${c.look}</span></div><p>${c.why}</p><p class="sub">${[c.own && `固有「${c.own}」${avg(find(skills!, c.own, ['unique'])).toFixed(2)} 身`, `台服 ${c.date}`].filter(Boolean).join('；')}</p>${skillOrder(mine)}`;
	}
	function charList(e: Event) {
		const list = charsOf(e);
		if (!list.length) return order[e.id + S.style] ? `<h3>建議點的技能</h3><div id="char">${charHtml(e)}</div>` : '';
		return `<h3>推薦角色</h3><p class="sub">點頭像，看這隻馬建議點的技能。</p><div class="faces" role="group" aria-label="推薦角色">${list.map((c, i) => `<button type="button" data-char="${i}" aria-pressed="${i == S.char}" aria-controls="char"><span class="face">${icons[`${c.name}|${c.look}`] ? `<img src="${icons[`${c.name}|${c.look}`]}" alt="" width="64" height="64">` : c.name[0]}<b class="tier t${c.tier}">${c.tier}</b></span>${c.name}</button>`).join('')}</div><div id="char" aria-live="polite">${charHtml(e)}</div>`;
	}
	// 適合做因子的技能：加速技不排 CP，其他照 CP 值由高到低
	function factorHtml(list: (typeof decks)[string]['factors'], who: (from: [number, boolean][]) => string) {
		const fast = (id: string) => ['accel', 'both'].includes(skills![id].eff), rest = list.filter(x => !fast(x[0]));
		return table('適合做因子的加速技', list.filter(x => fast(x[0])).map(([id, from,,, ac]) => line(id, who(from)).replace('</th>', `</th><td class="n">+${ac}</td>`)).join('')).replace('<th scope="col">平均', '<th scope="col">加速度</th><th scope="col">平均')
			+ (rest.length ? `<h4>適合做因子的速度技（CP 值高到低）</h4><p class="sub">CP＝疊在整套技能上，每 100 PT 還能多幾身，取這種腳質推薦角色的平均。</p><table><thead><tr><th scope="col">技能</th><th scope="col">CP</th><th scope="col">疊上去</th></tr></thead><tbody>${rest.map(([id, from, up, cp]) => `<tr><th scope="row"><b class="c-${skills![id].cat}"></b><span>${esc(skills![id].name)}<small>${esc(`${skills![id].sp} PT・${who(from)}`)}</small></span></th><td class="n">${cp.toFixed(2)}</td><td>${up.toFixed(2)} 身</td></tr>`).join('')}</tbody></table>` : '');
	}
	function support(e: Event) {
		const q = e.plan!.styles[S.style], key = e.id + S.style, d = decks[key], start = e.est.replace(/\/(\d)(?!\d)/g, '/0$1').replace(/\//g, '-');
		if (!q.deck) return q.cards ? `<h4>支援卡（SSR）</h4><p>${q.cards}</p>` : '';
		const [n, raw, low] = d.pt, near = (x: number) => Math.round(x / 50) * 50, [plain, sharp] = d.plan, who = (from: [number, boolean][]) => '來源：' + from.map(([c, gold]) => d.cards[c][0] + (gold ? '（金技）' : '')).join('、');
		return `<h3>戰馬支援卡</h3>${sixOf(key, q.deck)}<p class="sub">「替換」是手上沒有時的備案，其餘六張是推薦組合。「綠技」標的是這場會發動的數量，括號裡是要看運氣的條件。</p>${cardList(key, q.deck, start, 'deck')}
<h4>這副卡拿得到的金技</h4><p class="sub">事件要二選一的，只算選的那邊。</p><p>${d.gold.map(([n, heal]) => heal ? `<b>${n}</b>` : n).join('、')}</p>
${startHtml(d, courses[e.course])}
<h3>技能全點完要多少 PT</h3><table class="info"><thead><tr><th scope="col">花在哪</th><th scope="col">沒有切者</th><th scope="col">有切者</th></tr></thead><tbody>
<tr><th scope="row">卡片的 ${n} 個有用技能</th><td>${near(plain.cards)}</td><td>${near(sharp.cards)}</td></tr><tr><th scope="row">精髓＋${PLAN.uniq} 個繼承固有</th><td>${near(PLAN.fixed)}</td><td>${near(PLAN.fixed * PLAN.sharp)}</td></tr><tr><th scope="row"><b>合計</b></th><td><b>${near(plain.total)}</b></td><td><b>${near(sharp.total)}</b></td></tr><tr><th scope="row">以練到 7000 PT 來算</th>${[plain, sharp].map(x => `<td>${x.spare >= 110 ? `剩 ${near(x.spare)}，約再點 ${Math.floor(x.spare / 110)} 招因子` : x.spare > -100 ? '剛好用完' : `<b>少 ${near(-x.spare)}</b>`}</td>`).join('')}</tr></tbody></table>

<p class="sub">卡片技能以原價 ${raw} PT 的 75% 估（提示平均約 Lv3），切者以九折估，角色自帶技能要另外加。手上都是滿凸卡、每招都拿到提示時，卡片技能最低約 ${near(low)} PT。練得到多少 PT 因人而異，日服有玩家回報約 6000～6500，低於 7000 就從推薦角色的「PT 不夠先放掉」開始少點。</p>
<h3>種馬支援卡</h3>${q.stud ? sixOf(key, q.stud) : ''}<p>目標是把戰馬卡練不到的好技能做成白因子，再繼承給戰馬。</p>${factorHtml(d.factors, who)}
${d.none.length ? `<p class="sub">也有用，但沒有支援卡給：${d.none.join('、')}。借因子時順便看。</p>` : ''}${q.stud ? cardList(key, q.stud, start, 'stud') : ''}
<p class="sub">練種馬時只點要做成因子的技能。來源標「金技」的比較好：學金技時，底下的白技約四成會成因子；只學白技約兩成。繼承固有不會變因子，不用點。</p>`;
	}

	function panel(e: Event) {
		if (failed) return '<p class="sub">資料讀取失敗，請重新整理頁面</p>';
		if (!skills || !rows || rowsKey != e.course + S.style) return '<p class="sub">載入中…</p>';
		const more = `<p class="all"><a href="#${e.course}-${S.style}">看${NAME[S.style][0]}的完整身距表 →</a></p>`, p = e.plan;
		if (!p) return auto(e) + more;
		const q = p.styles[S.style];
		return `<h3>${NAME[S.style].join('（')}）<em>${q.verdict}</em></h3><p>${q.why}</p>` + charList(e) + useful(e) + sections('固有', picks(q.inherit, INHERIT)) + sections('一般', basics(e)) + more
			+ `<h4>能力值目標</h4><p>${q.stats}</p>` + support(e);
	}

	function fetchRows() {
		const e = ev(), key = e.course + S.style;
		if (rowsKey == key && rows) return;
		let now = true;
		failed = false;
		Promise.resolve(load(e.course, S.style, list => {
			if (ev().course + S.style != key) return;
			rows = new Map(list); rowsKey = key;
			if (!now) draw();
		})).catch(x => { console.error(x); failed = true; draw(); });
		now = false;
	}

	function draw() {
		const e = ev(), c = courses[e.course], p = e.plan;
		const li = (x: string[]) => `<ul>${x.map(t => `<li>${t}</li>`).join('')}</ul>`, dl = (x: [string, string][]) => `<dl>${x.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
		const trap = (p?.trap ?? []).flatMap(t => typeof t == 'string' ? [t] : t[0].includes(S.style) ? [t[1]] : []);
		const title = (x: Event) => `第${x.no}屆${x.name ? ' ' + x.name : ''}`;
		root.innerHTML = `<h1>賽事攻略</h1>
<div class="styles kinds" role="group" aria-label="賽事種類">${(['cm', 'loh'] as const).map(k => `<button type="button" data-kind="${k}" aria-pressed="${S.kind == k}">${KIND[k]}</button>`).join('')}</div>
<label class="pick">場次（★＝有完整攻略）<select id="event">${EVENTS.filter(x => x.kind == S.kind).map(x => `<option value="${x.id}" ${x.id == S.id ? 'selected' : ''}>${x.plan ? '★ ' : ''}${title(x)}　${place(courses[x.course])}</option>`).join('')}</select></label>
<h2>${title(e)}　${place(c)}</h2>
${dl([['台服日期', `預估 ${e.est} 前後，以遊戲公告為準`], ['環境', [['', '順', '逆', '', '直'][c.turn], ['季節隨機', '春', '夏', '秋', '冬'][e.season], ['天候隨機', '晴', '陰', '雨', '雪'][e.weather], ['場地隨機', '良', '稍差', '差', '極差'][e.ground]].join(' ')],
			...(c.courseSetStatus.length ? [['賽場加成', c.courseSetStatus.map((s: number) => ['', '速度', '耐力', '力量', '意志力', '智力'][s]).join('、')] as [string, string]] : [])])}
${c.jpOnly ? '<p class="sub">這個賽場台服還沒開放，用的是日服資料。</p>' : ''}
${e.ground > 1 ? '<p class="sub">這場不是良場地，下面的身距仍以良場地試算，實際會有些出入，耐力也要多準備。</p>' : ''}
${p ? `<div class="lead">${li(p.lead)}</div>` : '<p class="lead">這場還沒有人工攻略，下面是依賽道形狀和試算自動列出的結果。角色、支援卡、能力值等接近比賽再整理。</p>'}
<h2>賽道關鍵</h2>
<div class="track spurt" aria-hidden="true">${trackHtml(c, true)}</div><p class="mark">虛線＝終盤起點 ${Math.round(c.distance * 2 / 3)}m，衝刺從這裡開始</p>
${li(p ? p.keys : analyze(c, e.course))}
<h2>你要用哪種腳質？</h2>
<div class="styles" role="group" aria-label="腳質">${(Object.keys(NAME) as Style[]).map(k => `<button type="button" data-gstyle="${k}" aria-pressed="${S.style == k}">${NAME[k][0]}<small>${p ? p.styles[k].verdict : NAME[k][1]}</small></button>`).join('')}</div>
<section>${panel(e)}</section>
<p class="sub">數字是單獨帶這一招比不帶快幾身（1 身＝2.5m），假設條件有成立、體力足夠、場地良好、智力 1300。名次以${e.kind == 'cm' ? ' 9 匹' : ' 12 匹'}計。不能直接把數字相加。</p>
${p ? `<h2>能力值目標</h2>${dl(p.stats)}${(p.tables ?? []).map(t => `<h2>${t.title}</h2><table class="info"><thead><tr>${t.head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${t.rows.map(([a, ...r]) => `<tr><th scope="row">${a}</th>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>${li(t.notes)}`).join('')}<h2>隊伍怎麼組</h2>${li(p.team)}${trap.length ? `<h2>別拿的技能（${NAME[S.style][1]}）</h2>${li(trap)}` : ''}${p.dates ? `<h2>近期要注意</h2>${dl(p.dates)}` : ''}` : ''}
<footer><details><summary>資料來源</summary><p>${(p ? p.sources : [['GameTora 賽事資料', `https://gametora.com/zh-tw/umamusume/events/${e.kind == 'cm' ? 'champions-meeting?cm=' : 'league-of-heroes?loh='}${e.no}`]]).map(([t, u]) => `<a href="${u}">${t}</a>`).join('、')}</p></details></footer>`;
	}
	const go = () => { fetchRows(); draw(); try { history.replaceState(null, '', '#' + S.id); } catch {} };
	// 有人工攻略的場次先開最推薦的腳質
	const open = (id: string) => { const e = EVENTS.find(x => x.id == id); if (e) { S.kind = e.kind; S.id = id; S.char = 0; if (e.plan) S.style = e.plan.best; } };
	root.addEventListener('click', x => {
		const b = (x.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return;
		const d = b.dataset;
		if (d.kind && d.kind != S.kind) { open(EVENTS.find(e => e.kind == d.kind)!.id); go(); }
		else if (d.gstyle) { S.style = d.gstyle as Style; S.char = 0; go(); }
		// 只換下面那塊，畫面不跳
		else if (d.char) { S.char = +d.char; root.querySelectorAll<HTMLElement>('[data-char]').forEach(x => x.setAttribute('aria-pressed', String(x == b))); root.querySelector('#char')!.innerHTML = charHtml(ev()); }
	});
	root.addEventListener('change', x => { const t = x.target as HTMLSelectElement; if (t.id == 'event') { open(t.value); go(); } });
	info().then(x => { skills = x; draw(); }).catch(() => { failed = true; draw(); });
	return (id?: string) => { if (id) open(id); go(); };
}
