// 賽事攻略分頁：有人工攻略的照寫好的內容排，沒有的用試算結果自動列
import { courses, info, load, Row, Info } from '@source';
import { VENUE } from './text';
import { EVENTS, Event, Style, Pick, live, next } from './events';
import decks from 'virtual:decks';
import type { CardRow } from 'virtual:order';
import order from 'virtual:order';
import curses from 'virtual:curses';
import icons from 'virtual:icons';
import { CURSE_SOURCES, curseNote } from './events/curse';
import type { CardPick } from './events';
import { fits, rankRange, runners } from './fits';
import { island, SLOTS } from './island';
import { onsen, SPRING } from './onsen';
import { PLAN, SCENARIO, isoDay } from './deck';
import { titleOf } from './title';

const NAME: {[k: string]: [string, string]} = { nige: ['逃', '領頭'], senkou: ['先', '前列'], sasi: ['差', '居中'], oikomi: ['追', '後追'] };
/** 腳質按鈕：大逃和逃各列各的馬，技能、身距沿用逃，耐力另算；咒馬是專門放降速技的馬 */
type Tab = Style | 'big' | 'curse';
const TAB: [Tab, string][] = [['nige', '逃'], ['big', '大逃'], ['senkou', '先'], ['sasi', '差'], ['oikomi', '追'], ['curse', '咒馬']];
const SHORT = { cm: 'CM', loh: 'LoH' };
const plainText = (s: string) => s.replace(/<[^>]+>/g, '');
/** 這張表放在每隻馬的區域，不放頁尾 */
const STAMINA = '耐力要多少';
/** 支援卡縮圖；名字就在旁邊，所以不用替代文字 */
const cardImg = (c: number) => icons[c] ? `<img class="card" src="${icons[c]}" alt="" width="56" height="56" loading="lazy">` : '';
const TYPES = ['速', '耐', '力', '根', '智', '友人', '團隊'], TYPE_NAME = ['速度', '耐力', '力量', '意志', '智力', '友人', '團隊'];
/** 一副卡排成一列：大圖、左下角類型、名字在下面。new＝這隻馬換上的卡 */
const cardRow = (list: (readonly [id: number, name: string, type: string, now?: boolean])[]) => `<ul class="cd">${[...list].sort((a, b) => TYPES.indexOf(a[2]) - TYPES.indexOf(b[2])).map(([c, n, t, now]) => { const k = TYPES.indexOf(t); return `<li${now ? ' class="new"' : ''}><span class="im">${cardImg(c)}<b class="ty${k}">${TYPE_NAME[k]}</b>${now ? '<em>換上</em>' : ''}</span>${n}</li>`; }).join('')}</ul>`;
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

const when = (e: Event) => {
	if (!e.days) return `預估 ${e.est} 前後，以遊戲公告為準`;
	const { run, pick } = e.days, year = run[0].slice(0, 5), cut = (s: string) => s.startsWith(year) ? s.slice(5) : s, span = ([a, b]: [string, string]) => `${a} ${b ? '～ ' + cut(b) : '起'}`;
	return span(run) + (pick ? `（${e.kind == 'cm' ? '選擇聯盟' : '編組隊伍'} ${span([cut(pick[0]), pick[1]])}）` : '');
};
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
	const S = { id: next().id, style: next().plan?.best ?? 'sasi' as Style, tab: (next().plan?.best ?? 'sasi') as Tab, char: 0 };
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

	// 沒有人工攻略：依試算自動挑。同一系列的金技／白技只列一筆，白技（◎的話是○）寫在說明
	function auto(e: Event) {
		const ids = [...rows!.keys()].filter(id => avg(id) > 0.05 && fits(skills![id], e)).sort((a, b) => avg(b) - avg(a));
		const group = (ok: (s: Info) => boolean, n: number) => {
			const seen = new Set<string>(), out: [string, string][] = [];
			for (const id of ids) {
				const s = skills![id], key = id.slice(0, 5);
				if (!BASIC.includes(s.cat) || !ok(s) || seen.has(key)) continue;
				seen.add(key);
				const w = (s.cat == 'gold' || s.name.endsWith('◎')) && ids.find(x => x != id && x.startsWith(key) && skills![x].cat == 'white');
				out.push([id, [rankText(s, e), w ? `${s.cat == 'gold' ? '白技' : '單圈'}「${skills![w].name}」${avg(w).toFixed(2)} 身` : ''].filter(Boolean).join('・')]);
				if (out.length == n) break;
			}
			return out;
		};
		return sections('固有', ids.filter(id => skills![id].cat == 'inherit').slice(0, 10).map(id => [id, rankText(skills![id], e)] as const))
			+ sections('一般', [...group(s => s.eff == 'speed', 8), ...group(s => s.eff == 'accel' || s.eff == 'both', 8), ...group(s => s.eff == 'stat', 5)]);
	}

	const greenText = (g: [string, string][]) => g.map(([n, luck]) => n + (luck ? `（${luck}）` : '')).join('、');
	/** 開跑搶位：這隻馬的綠技扣掉自帶還差幾個、要拿的技能從哪裡來。只寫要做什麼，不介紹原理 */
	function startHtml(x: (typeof order)[string][number]) {
		const { own, deck, need, get } = x.start, c = courses[ev().course], nige = S.style == 'nige', row = (t: string, v: string) => `<tr><th scope="row" style="width:38%">${t}</th><td>${v}</td></tr>`;
		const from = ([n, mine, now, more]: (typeof get)[number]) => row(n, mine ? '自帶' : now.length ? now.join('、') : more.length ? `這副卡沒有，從因子或${more.join('、')}補` : '靠因子');
		const risky = nige && get.some(y => y[0] == '迴避危險' && (y[1] || y[2].length)) && !get.some(y => y[0] == '取位天賦' && (y[1] || y[2].length));
		return `<h4>開跑搶位${nige || S.style == 'senkou' ? '' : '（有餘力再湊）'}</h4><table class="info"><tbody>${own.length ? row('自帶綠技', greenText(own)) : ''}${row('支援卡綠技', greenText(deck) || '沒有')}${row('還要補的綠技', need ? `<b>${need} 個</b>，用因子` : '不用補')}${get.map(from).join('')}${nige ? row('青春點火．智慧', '靠因子，拿白技就好') : ''}</tbody></table>${risky ? '<p class="sub">「取位天賦」「青春點火．智慧」都沒補到時，不要帶「迴避危險」。</p>' : ''}${nige && c.corners.length && c.corners[0].start <= c.distance / 6 ? '<p class="sub">這場很早就進彎道，「迴避危險」要小心用。</p>' : ''}`;
	}

	/** 主推的六張（不含替換） */
	const sixOf = (id: string, list: CardPick[]) => cardRow(list.filter(x => x[1] != '替換').map(([c]) => [c, decks[id].cards[c][0], decks[id].cards[c][1]] as const));
	// 支援卡清單：只寫固定有的金技和二選一要選哪個；沒得選的不列，種馬的替換卡和還沒上線的例外
	const cardList = (e: Event, list: CardRow[]) => {
		const start = isoDay(e.est), rows = list.map(([c, use, name, type, rare, green, say, date, est]) => {
			const lines = say.map(t => `<p>${t}</p>`);
			if (date > start) lines.push(`<p class="sub"><b class="soon">台服${est ? '預估' : ''} ${date} 才上線</b></p>`);
			return lines.length ? `<li class="pic">${cardImg(c)}<div><div class="ch"><b class="use u${['必備', '優先', '自由', '替換', '換上'].indexOf(use)}">${use}</b><strong>${name}</strong><span>${type}・${rare}</span>${green ? `<b class="green${green > 1 ? '' : ' one'}">綠技 ${green}</b>` : ''}</div>${lines.join('')}</div></li>` : '';
		}).join('');
		return rows && `<ul class="chars">${rows}</ul>`;
	};
	const studList = (e: Event, id: string, list: CardPick[]) => cardList(e, list.map(([c, use, why]) => { const d = decks[id], [name, type, rare, date, , est] = d.cards[c]; return [c, use, name, type, rare, d.green.cards[c].length, [...(use == '替換' ? [why.split('。')[0]] : []), ...(d.choose[c] ?? [])], date, est]; }));
	// 這隻馬用的六張卡，和共用卡組不同的標出來並說明
	const deckOf = (x: (typeof order)[string][number]) => `<h4>戰馬支援卡</h4>${cardRow(x.deck)}${x.swap.map(w => `<p>${w.own ? `練她時不能帶自己的卡，<b>「${w.out}」換成「${w.in}」</b>` : `<b>「${w.out}」換成「${w.in}」</b>，整套多約 ${w.up.toFixed(1)} 身`}。${w.more.length ? `多拿到${w.more.join('、')}` : ''}${w.more.length && w.less.length ? '；' : ''}${w.less.length ? `少了${w.less.join('、')}` : ''}${w.more.length || w.less.length ? '。' : ''}${w.est ? `這張台服預估 ${w.day} 上線。` : ''}</p>`).join('')}`;
	/** 這隻馬的能力值目標和耐力。換過卡的馬耐力另外算，寫在攻略的 chars.need */
	function goalHtml(x: (typeof order)[string][number]) {
		const p = ev().plan!, t = p.tables?.find(t => t.title == STAMINA), need0 = p.chars.find(c => c.style == S.style && c.name == x.name && c.look == x.look), t0 = t?.rows.find(r => r[0] == NAME[S.style][0])?.slice(1), big = S.tab == 'big' ? need0?.big : undefined, need = need0?.need ?? t0;
		const cells = (v: readonly (string | number)[]) => v.map(y => `<td>${y}</td>`).join('');
		return `<h4>能力值目標</h4><dl>${p.stats.map(([a, b]) => `<dt>${a}</dt><dd>${a.startsWith('耐力') && big ? `只有一隻大逃 ${big[0][1]}<br>有別隻大逃 ${big[1][1]}` : a.startsWith('耐力') && need ? need[1] : b}</dd>`).join('')}</dl>${t && need ? `<h4>${STAMINA}</h4><table class="info need"><thead><tr>${big ? '<th scope="col">大逃</th>' : ''}${t.head.slice(1).map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${big ? big.map((v, i) => `<tr><th scope="row">${['只有一隻', '有別隻'][i]}</th>${cells(v)}</tr>`).join('') : `<tr>${cells(need)}</tr>`}</tbody></table>` : ''}`;
	}
	/** 這隻馬的卡片技能、自帶技能、繼承固有全部點完要多少 PT */
	function ptHtml(x: (typeof order)[string][number]) {
		const near = (v: number) => Math.round(v / 50) * 50, scen = SCENARIO.find(s => s.name == x.scen?.[0]), have = x.expect ? near(x.expect) : scen?.have ?? PLAN.have, [n, cards, m, own] = x.pt, all = cards + own + PLAN.fixed, row = (t: string, v: number) => `<tr><th scope="row">${t}</th><td>${near(v)}</td><td>${near(v * PLAN.sharp)}</td></tr>`;
		const left = [1, PLAN.sharp].map(k => have - all * k).map(v => `<td>${v >= 110 ? `剩 ${near(v)}，約再點 ${Math.floor(v / 110)} 招因子` : v > -100 ? '剛好用完' : `<b>少 ${near(-v)}</b>`}</td>`).join('');
		return `<h4>技能全點完要多少 PT</h4><table class="info"><thead><tr><th scope="col">花在哪</th><th scope="col">沒有切者</th><th scope="col">有切者</th></tr></thead><tbody>${row(`卡片的 ${n} 個有用技能`, cards)}${m ? row(`自帶的 ${m} 個有用技能`, own) : ''}${row(`精髓＋${PLAN.uniq} 個繼承固有`, PLAN.fixed)}<tr><th scope="row"><b>合計</b></th><td><b>${near(all)}</b></td><td><b>${near(all * PLAN.sharp)}</b></td></tr><tr><th scope="row">${x.expect ? `以期望總 PT ${have} 來算` : `以練到 ${have} PT 來算`}</th>${left}</tr></tbody></table>`;
	}
	// 技能順序：加速度技能、速度技能、降速技、不用點
	/** 無人島五次建設：照這隻馬的六張卡排 */
	function islandHtml(x: (typeof order)[string][number]) {
		if (!x.deck.some(c => c[1] == '塔可拜茵')) return '';
		const { steps, final, alt } = island(x.deck.map(c => c[2]), x.grow);
		return `<h4>無人島建築順序</h4><table class="info"><thead><tr><th scope="col" style="width:34%">第幾次</th><th scope="col">蓋什麼</th></tr></thead><tbody>${steps.map((s, i) => `<tr><th scope="row">第 ${i + 1} 次（${SLOTS[i]} 格）</th><td>${s.map(([t, lv]) => `${t}\u00a0${lv}`).join('、')}</td></tr>`).join('')}</tbody></table><p class="sub">Lv3 起選「本能」路線，蓋完是 ${final}。</p><p class="sub"><b>想多拿提示：</b>第 5 次的「${alt[0]} 5」改「海之家 2」，蓋完是 ${alt[1]}。</p>`;
	}
	/** 溫泉鄉挖掘順序：照這隻馬的六張卡和賽程距離排 */
	function onsenHtml(x: (typeof order)[string][number]) {
		if (x.scen?.[0] != '溫泉鄉') return '';
		const types = x.deck.map(c => c[2]), kinds = new Set(types).size;
		return `<h4>溫泉鄉挖掘順序</h4><table class="info"><tbody>${onsen(types, courses[ev().course].distance).map((y, i) => `<tr><th scope="row" style="width:22%">第 ${i + 1} 年</th><td>${y.map(([n, note]) => `<b>${n}</b>（${SPRING[n]}）${note ? `<small>　${note}</small>` : ''}`).join('<br>')}</td></tr>`).join('')}</tbody></table><p class="sub"><b>第 3 年一開始就挖秘湯。</b>${kinds < 5 ? `這副卡只有 ${kinds} 種類型，秘湯的 5 種加成吃不到。` : ''}</p><p class="sub"><b>入浴券：</b>明晰、天翔挖好後，目標賽前一回合用。</p>`;
	}
	/** 推薦進化的粉技：自帶金技各選一種，劇本金技最多選兩個 */
	function evoHtml(x: (typeof order)[string][number]) {
		const list = (s: boolean) => x.evo.filter(y => y[3] == s), item = ([n, o, up, s, rest]: (typeof x.evo)[number]) => up == null ? `<li><b>${n}</b><span>${o} 進化。這個金技 CP 值不夠，PT 有剩再點</span></li>` : n == o ? `<li><b>${o}</b><span>不要進化，進化成「${rest.join('」「')}」會少 ${up.toFixed(2)} 身</span></li>` : `<li><b>${n}</b><span>${o} 進化，${up >= 0.01 ? `整套多 ${up.toFixed(2)} 身` : '整套沒有更快'}</span>${!s && rest.length ? `<small>只能選一種，不選「${rest.join('」「')}」</small>` : ''}</li>`;
		const mine = list(false), sc = list(true), left = sc[0]?.[4] ?? [];
		return `<h4>推薦進化的粉技</h4>${mine.length ? `<ul class="evo">${mine.map(item).join('')}</ul>` : ''}${x.scen ? sc.length ? `<p class="sub">${x.scen[0]}劇本（最多進化 ${x.scen[1]} 個）</p><ul class="evo">${sc.map(item).join('')}</ul>` : `<p class="sub">${x.scen[0]}劇本的粉技限${x.scen[2]}，這場沒有可推薦的，劇本金技不要進化。</p>` : ''}`;
	}

	const skillOrder = (x?: (typeof order)[string][number]) => {
		const goal = ev().plan!.accel, own = x?.accel ?? 0;
		// 固有本身有加速度時，建議量扣掉固有，寫還要補多少
		const need = goal.replace(/[\d.]+/g, v => String(Math.max(0, +(+v - own).toFixed(3)))), enough = Math.max(...goal.match(/[\d.]+/g)!.map(Number)) <= own;
		const advice = !own ? `加速度建議 ${goal}` : enough ? `固有 ${own} 已經夠，不用再補` : `扣掉固有 ${own}，建議再補 ${need}`;
		// 括號裡的來源縮小，合成一個標籤，手機上才不會超過兩行
		const small = (n: string) => n.replace(/（.*）/, m => `<small>${m.replaceAll('）（', '・')}</small>`);
		const fastBy = ev().plan!.accels[S.style], row = (t: string, a: string[]) => `<tr><th scope="row">${t}</th>${a.map(v => `<td>${v}</td>`).join('')}</tr>`, r1 = (v: number) => Math.round(v * 10) / 10;
		const accelTable = `<table class="info acs"><thead><tr><th scope="col">加速合計</th>${fastBy.map((_, i) => `<th scope="col">${((i + 1) * .2).toFixed(1)}</th>`).join('')}</tr></thead><tbody>${row('快幾馬身', fastBy.map(v => r1(v).toFixed(1)))}${row('比前一格多', fastBy.map((v, i) => i ? `+${(r1(v) - r1(fastBy[i - 1])).toFixed(1)}` : ''))}</tbody></table>${x?.best[1].length ? `<p>推薦加速 ${x.best[0]}：${x.best[1].join('＋')}</p>` : ''}`;
		const chips = (a: string[]) => a.length ? `<ul class="sk">${a.map(n => `<li>${small(n)}</li>`).join('')}</ul>` : '';
		const gains = ([n, v]: [string, number]) => `${n}${v ? `<b class="ac">${v.toFixed(2)} 身</b>` : ''}`;
		const plainList = (t: string, a: string[]) => a.length ? `<h4>${t}</h4><ul class="sk">${a.map(n => `<li>${small(n)}</li>`).join('')}</ul>` : '';
		return !x ? '' : `${deckOf(x)}${cardList(ev(), x.cards)}${goalHtml(x)}${ptHtml(x)}${startHtml(x)}${islandHtml(x)}${onsenHtml(x)}${evoHtml(x)}${x.fast.length ? `<h4>加速度技能（${advice}）</h4>${chips(x.fast.map(([n, v]) => `${n}<b class="ac">+${v}</b>`))}${accelTable}` : ''}<h4>速度技能</h4>${chips(x.speed.flat().map(gains))}${plainList('降速技（拖慢對手，算不出身距）', x.debuff)}${plainList('不用點', x.skip)}${plainList('自帶但算不出身距（回復等，看耐力需要再點）', x.plain)}`;
	};
	const useful = '<h3>好用的技能</h3>';
	/** 一般技能：攻略點名的（標「優先」）加推薦的卡給得到的全部有效技能，一起照馬身由多到少排 */
	function basics(e: Event): Item[] {
		const q = e.plan!.styles[S.style], all = decks[e.id + S.style]?.all ?? [];
		const top = picks(q.must, BASIC, true), have = new Set(top.map(x => x[0])), rest = [...new Set(all)].filter(id => !have.has(id));
		return [...top.map(([id, note, t]) => [id, plainText(note), t] as const), ...rest.map(id => [id, ''] as const)].sort((a, b) => avg(b[0]) - avg(a[0]));
	}
	const charsOf = (e: Event) => e.plan!.chars.filter(c => c.style == S.style && !!c.big == (S.tab == 'big'));
	/** 這場有哪些按鈕：沒有推薦的大逃馬不放大逃，禁止降速技的場次不放咒馬 */
	const tabs = (e: Event) => TAB.filter(([k]) => k == 'big' ? e.plan?.chars.some(c => c.big) : k == 'curse' ? curses[e.id]?.length : true);
	/** 點到的那隻：介紹、固有、進化、建議點的技能 */
	function charHtml(e: Event) {
		const c = charsOf(e)[S.char], list = order[e.id + S.style] ?? [];
		if (!c) return skillOrder(list[0]);
		const mine = list.find(x => x.name == c.name && x.look == c.look);
		return `<div class="ch"><b class="tier t${c.tier}">${c.tier}</b><strong>${c.name}</strong><span>${c.look}</span></div>${skillOrder(mine)}`;
	}
	function charList(e: Event) {
		const list = charsOf(e);
		if (!list.length) return order[e.id + S.style] ? `<h3>建議點的技能</h3><div id="char">${charHtml(e)}</div>` : '';
		return `<h3>推薦角色</h3><div class="faces" role="group" aria-label="推薦角色">${list.map((c, i) => `<button type="button" data-char="${i}" aria-pressed="${i == S.char}" aria-controls="char"><span class="face">${icons[`${c.name}|${c.look}`] ? `<img src="${icons[`${c.name}|${c.look}`]}" alt="" width="64" height="64">` : c.name[0]}<b class="tier t${c.tier}">${c.tier}</b></span>${c.name}</button>`).join('')}</div><div id="char" aria-live="polite">${charHtml(e)}</div>`;
	}
	// 適合做因子的技能：加速技不排 CP，其他照 CP 值由高到低
	function factorHtml(list: (typeof decks)[string]['factors'], who: (from: [number, boolean][]) => string) {
		const fast = (id: string) => ['accel', 'both'].includes(skills![id].eff), rest = list.filter(x => !fast(x[0]));
		return table('適合做因子的加速技', list.filter(x => fast(x[0])).map(([id, from,,, ac]) => line(id, who(from)).replace('</th>', `</th><td class="n">+${ac}</td>`)).join('')).replace('<th scope="col">平均', '<th scope="col">加速度</th><th scope="col">平均')
			+ (rest.length ? `<h4>適合做因子的速度技（CP 值高到低）</h4><table><thead><tr><th scope="col">技能</th><th scope="col">CP</th><th scope="col">疊上去</th></tr></thead><tbody>${rest.map(([id, from, up, cp]) => `<tr><th scope="row"><b class="c-${skills![id].cat}"></b><span>${esc(skills![id].name)}<small>${esc(`${skills![id].sp} PT・${who(from)}`)}</small></span></th><td class="n">${cp.toFixed(2)}</td><td>${up.toFixed(2)} 身</td></tr>`).join('')}</tbody></table>` : '');
	}
	function support(e: Event) {
		const q = e.plan!.styles[S.style], key = e.id + S.style, d = decks[key];
		if (!q.deck) return q.cards ? `<h4>支援卡（SSR）</h4><p>${q.cards}</p>` : '';
		const who = (from: [number, boolean][]) => '來源：' + from.map(([c, gold]) => d.cards[c][0] + (gold ? '（金技）' : '')).join('、');
		return `<h3>種馬支援卡</h3>${q.stud ? sixOf(key, q.stud) : ''}${factorHtml(d.factors, who)}
${d.none.length ? `<p class="sub">沒有支援卡給的因子：${d.none.join('、')}</p>` : ''}${q.stud ? studList(e, key, q.stud) : ''}`;
	}

	/** 咒馬：選角、卡組、降速技 */
	function curseChar(e: Event) {
		const x = curses[e.id][S.char], wis = e.plan!.stats.find(s => s[0] == '智力')![1], golds = [...x.own, ...x.take].map(y => y[0]).filter(n => ['獨佔力', '慧眼', '布陣'].includes(n));
		const list = (t: string, a: [string, string][]) => a.length ? `<h4>${t}</h4><ul class="sk">${a.map(([n, v]) => `<li>${n}<b class="ac">${v}</b></li>`).join('')}</ul>` : '';
		return `<div class="ch"><strong>${x.name}</strong><span>${x.look}・${NAME[x.style][0]}</span></div><h4>支援卡</h4>${cardRow(x.deck)}${x.choose.map(([n, a]) => `<p>${n}選「${a.join('」「')}」</p>`).join('')}<h4>能力值目標</h4><dl><dt>智力</dt><dd>${wis}（最優先）</dd><dt>其他</dt><dd>不用特別練</dd>${courses[e.course].surface == 2 ? '<dt>沙地適性</dt><dd>D 以上</dd>' : ''}</dl>
<h4>父母</h4><p>黃金船（RUN！亂！亂槍射手！！），繼承「Adventure of 564」。</p><h4>金技</h4><p>只點${golds.map(n => `「${n}」`).join('')}，不要進化，其他金技都不點。</p>${list(`打${NAME[e.plan!.best][0]}馬的降速技（優先拿滿）`, x.main.map(([n, v, from]) => [`${n}<small>（${from}）</small>`, v]))}${list('其他自帶的降速技', x.own)}${list('其他支援卡的降速技', x.take)}${list('其他靠因子補的降速技', x.factor)}`;
	}
	function cursePanel(e: Event) {
		const [verdict, why] = curseNote(e), list = curses[e.id];
		return `<h3>咒馬（降速）<em>${verdict}</em></h3><p>${why}</p><h3>推薦角色</h3><div class="faces" role="group" aria-label="推薦角色">${list.map((c, i) => `<button type="button" data-char="${i}" aria-pressed="${i == S.char}" aria-controls="char"><span class="face">${icons[`${c.name}|${c.look}`] ? `<img src="${icons[`${c.name}|${c.look}`]}" alt="" width="64" height="64">` : c.name[0]}</span>${c.name}</button>`).join('')}</div><div id="char" aria-live="polite">${curseChar(e)}</div>`;
	}

	function panel(e: Event) {
		if (S.tab == 'curse') return cursePanel(e);
		if (failed) return '<p class="sub">資料讀取失敗，請重新整理頁面</p>';
		if (!skills || !rows || rowsKey != e.course + S.style) return '<p class="sub">載入中…</p>';
		const more = `<p class="all"><a href="#${e.course}-${S.tab == 'big' ? 'oonige' : S.style}">看${S.tab == 'big' ? '大逃' : NAME[S.style][0]}的完整身距表 →</a></p>`, p = e.plan;
		if (!p) return auto(e) + more;
		const q = p.styles[S.style];
		return (S.tab == 'big' ? `<h3>大逃<em>${p.big!.verdict}</em></h3><p>${p.big!.why}「強勢領頭」＋走位三件套＋綠技。</p>` : `<h3>${NAME[S.style].join('（')}）<em>${q.verdict}</em></h3><p>${q.why}</p>`) + charList(e) + useful + sections('固有', picks(q.inherit, INHERIT)) + sections('一般', basics(e)) + more
			+ support(e);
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
		const trap = (S.tab == 'curse' ? [] : p?.trap ?? []).flatMap(t => typeof t == 'string' ? [t] : t[0].includes(S.style) ? [t[1]] : []);
		const title = (x: Event) => `第${x.no}屆${x.name ? ' ' + x.name : ''}`;
		root.innerHTML = `<h1>賽事攻略</h1>
<div class="pick"><span id="pick">場次（★＝有完整攻略）</span><details class="drop"><summary aria-labelledby="pick event"><span id="event"><b>${SHORT[e.kind]} ${title(e)}</b><i>${place(c)}</i></span></summary><div>${live().map(x => `<button type="button" data-event="${x.id}"${x.id == S.id ? ' aria-current="true"' : ''}><b>${x.plan ? '★ ' : ''}${SHORT[x.kind]} ${title(x)}</b><i>${place(courses[x.course])}</i></button>`).join('')}</div></details></div>
<h2>${title(e)}　${place(c)}</h2>
${dl([['台服日期', when(e)], ['環境', [['', '順', '逆', '', '直'][c.turn], ['季節隨機', '春', '夏', '秋', '冬'][e.season], ['天候隨機', '晴', '陰', '雨', '雪'][e.weather], ['場地隨機', '良', '稍差', '差', '極差'][e.ground]].join(' ')],
			...(c.courseSetStatus.length ? [['賽場加成', c.courseSetStatus.map((s: number) => ['', '速度', '耐力', '力量', '意志力', '智力'][s]).join('、')] as [string, string]] : [])])}
${c.jpOnly ? '<p class="sub">這個賽場台服還沒開放，用的是日服資料。</p>' : ''}
${e.ground > 1 ? '<p class="sub">身距以良場地試算。</p>' : ''}
${p ? `<div class="lead">${li(p.lead)}</div>` : '<p class="lead">這場還沒有人工攻略，下面是依賽道形狀和試算自動列出的結果。角色、支援卡、能力值等接近比賽再整理。</p>'}
<h2>賽道關鍵</h2>
<div class="track spurt" aria-hidden="true">${trackHtml(c, true)}</div><p class="mark">虛線＝終盤起點 ${Math.round(c.distance * 2 / 3)}m，衝刺從這裡開始</p>
${li(p ? p.keys : analyze(c, e.course))}
${p ? `<h2>隊伍怎麼組</h2>${li(p.team)}` : ''}
<h2>你要用哪種腳質？</h2>
<div class="styles" role="group" aria-label="腳質">${tabs(e).map(([k, n]) => `<button type="button" data-gstyle="${k}" aria-pressed="${S.tab == k}">${n}<small>${k == 'big' ? p!.big!.verdict : k == 'curse' ? curseNote(e)[0] : p ? p.styles[k].verdict : NAME[k][1]}</small></button>`).join('')}</div>
<section>${panel(e)}</section>
${p ? `${(p.tables ?? []).filter(t => t.title != STAMINA).map(t => `<h2>${t.title}</h2><table class="info"><thead><tr>${t.head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${t.rows.map(([a, ...r]) => `<tr><th scope="row">${a}</th>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>${li(t.notes)}`).join('')}${trap.length ? `<h2>別拿的技能（${S.tab == 'big' ? '大逃' : NAME[S.style][1]}）</h2>${li(trap)}` : ''}` : ''}
<footer><details><summary>資料來源</summary><p>${(p ? [...p.sources, ...(S.tab == 'curse' ? CURSE_SOURCES : [])] : [['GameTora 賽事資料', `https://gametora.com/zh-tw/umamusume/events/${e.kind == 'cm' ? 'champions-meeting?cm=' : 'league-of-heroes?loh='}${e.no}`]]).map(([t, u]) => `<a href="${u}">${t}</a>`).join('、')}</p></details></footer>`;
	}
	const go = () => { fetchRows(); draw(); try { history.replaceState(null, '', '#' + S.id); } catch {} };
	// 有人工攻略的場次先開最推薦的腳質；已經結束的場次（舊書籤、上次停的那場）改開下一場
	const open = (id: string) => { const e = live().find(x => x.id == id) ?? next(); if (e) { S.id = e.id; S.char = 0; if (e.plan) S.style = e.plan.best; S.tab = S.style; } };
	root.addEventListener('click', x => {
		const b = (x.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return;
		const d = b.dataset;
		if (d.event) { open(d.event); go(); root.querySelector<HTMLElement>('.drop summary')!.focus(); }
		else if (d.gstyle) { S.tab = d.gstyle as Tab; S.style = S.tab == 'big' ? 'nige' : S.tab == 'curse' ? 'sasi' : S.tab; S.char = 0; go(); }
		// 只換下面那塊，畫面不跳
		else if (d.char) { S.char = +d.char; root.querySelectorAll<HTMLElement>('[data-char]').forEach(x => x.setAttribute('aria-pressed', String(x == b))); root.querySelector('#char')!.innerHTML = S.tab == 'curse' ? curseChar(ev()) : charHtml(ev()); }
	});
	// 場次選單：點外面或按 Esc 收起來
	const shut = () => root.querySelector('.drop[open]')?.removeAttribute('open');
	document.addEventListener('click', x => { if (!(x.target as HTMLElement).closest('.drop')) shut(); });
	root.addEventListener('keydown', x => { if (x.key == 'Escape' && root.querySelector('.drop[open]')) { shut(); root.querySelector<HTMLElement>('.drop summary')!.focus(); } });
	info().then(x => { skills = x; draw(); }).catch(() => { failed = true; draw(); });
	return (id?: string) => { if (id) open(id); go(); };
}
