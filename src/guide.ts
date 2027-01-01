// 賽事攻略分頁：有人工攻略的照寫好的內容排，沒有的用試算結果自動列
import { courses, info, load, Row, Info } from '@source';
import { VENUE } from './text';
import { EVENTS, Event, Style, Pick } from './events';
import decks from 'virtual:decks';
import how from 'virtual:how';
import type { CardPick } from './events';
import { fits, rankRange, runners } from './fits';

const NAME: {[k: string]: [string, string]} = { nige: ['逃', '領頭'], senkou: ['先', '前列'], sasi: ['差', '居中'], oikomi: ['追', '後追'] };
const KIND = { cm: '冠軍聯賽 CM', loh: 'LoH 群英聯賽' };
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
	if (duel) out.push(`<b>追比</b>（並排加速）：意志力 1200、全程追比約快 ${duel.toFixed(1)} 身。${L > 450 ? '直線長，意志力值得練高，耐力也要留到終點。' : L < 340 ? '直線短，意志力 1200 就夠，其他能力值優先。' : '意志力有基本量就好。'}`);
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
	const S = { kind: 'cm' as 'cm' | 'loh', id: 'cm40', style: 'sasi' as Style };
	let skills: {[id: string]: Info} | null = null, rows: Map<string, Row> | null = null, rowsKey = '', failed = false;
	const ev = () => EVENTS.find(e => e.id == S.id)!;

	const line = (id: string, note: string) => {
		const s = skills![id], r = rows!.get(id) || { b: 0, lo: 0, hi: 0 };
		const sub = [s.cat != 'inherit' && s.sp ? s.sp + ' PT' : '', note].filter(Boolean).join('・');
		return `<tr><th scope="row"><b class="c-${s.cat}"></b><span>${esc(s.name)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></th><td class="n">${r.b.toFixed(2)}</td><td>${r.hi - r.lo < 0.02 ? '固定' : `${r.lo.toFixed(1)}～${r.hi.toFixed(1)}`}</td></tr>`;
	};
	const table = (title: string, body: string) => body && `<h4>${title}</h4><table><thead><tr><th scope="col">技能</th><th scope="col">平均</th><th scope="col">最差～最好</th></tr></thead><tbody>${body}</tbody></table>`;
	const avg = (id: string) => rows!.get(id)?.b ?? 0;
	const picks = (list: Pick[], cats: string[], sort = false) => {
		const x = list.map(([n, note]) => [find(skills!, n, cats), note || ''] as const);
		if (sort) x.sort((a, b) => avg(b[0]) - avg(a[0]));
		return x.map(([id, note]) => line(id, note)).join('');
	};

	// 沒有人工攻略：依試算自動挑。同一系列的金技／白技只列一筆，白技寫在說明
	function auto(e: Event) {
		const ids = [...rows!.keys()].filter(id => avg(id) > 0.05 && fits(skills![id], e)).sort((a, b) => avg(b) - avg(a));
		const group = (ok: (s: Info) => boolean, n: number) => {
			const seen = new Set<string>(), out: string[] = [];
			for (const id of ids) {
				const s = skills![id], key = id.slice(0, 5);
				if (!BASIC.includes(s.cat) || !ok(s) || seen.has(key)) continue;
				seen.add(key);
				const w = s.cat == 'gold' && ids.find(x => x != id && x.startsWith(key) && skills![x].cat == 'white');
				out.push(line(id, [rankText(s, e), w ? `白技「${skills![w].name}」${avg(w).toFixed(2)} 身` : ''].filter(Boolean).join('・')));
				if (out.length == n) break;
			}
			return out.join('');
		};
		return table('加速技能', group(s => s.eff == 'accel' || s.eff == 'both', 8)) + table('提速技能', group(s => s.eff == 'speed', 8)) + table('綠色技能', group(s => s.eff == 'stat', 5))
			+ table('繼承固有', ids.filter(id => skills![id].cat == 'inherit').slice(0, 10).map(id => line(id, rankText(skills![id], e))).join(''));
	}

	// 支援卡清單：分級、理由、給的好技能、上線狀態
	const cardList = (id: string, list: CardPick[], start: string) => `<ul class="chars">${list.map(([c, use, why]) => {
		const d = decks[id], [name, type, rare, date, [like, lv, rate, pt], est] = d.cards[c];
		return `<li><div class="ch"><b class="use u${['必備', '優先', '自由', '替換'].indexOf(use)}">${use}</b><strong>${name}</strong><span>${type}・${rare}</span></div><p>${why}</p>${like || lv || pt ? `<p class="sub">滿凸：得意率 ${like}、提示 Lv+${lv}、提示率 +${rate}%、技能 PT +${pt}</p>` : ''}<p class="sub">${[d.give[c].length ? d.give[c].join('、') : '', date > start ? `<b class="soon">台服${est ? '預估' : ''} ${date} 才上線</b>` : `台服${est ? '預估' : ''} ${date} 上線`].filter(Boolean).join('；')}</p></li>`;
	}).join('')}</ul>`;
	function support(e: Event) {
		const q = e.plan!.styles[S.style], key = e.id + S.style, d = decks[key], start = e.est.replace(/\/(\d)(?!\d)/g, '/0$1').replace(/\//g, '-');
		if (!q.deck) return q.cards ? `<h4>支援卡（SSR）</h4><p>${q.cards}</p>` : '';
		const [n, raw, low] = d.pt, near = (x: number) => Math.round(x / 50) * 50, [plain, sharp] = d.plan, who = (from: [number, boolean][]) => '來源：' + from.map(([c, gold]) => d.cards[c][0] + (gold ? '（金技）' : '')).join('、');
		return `<h3>戰馬支援卡</h3><p class="sub">「替換」是手上沒有時的備案，其餘六張是推薦組合。</p>${cardList(key, q.deck, start)}
<h4>這副卡拿得到的金技</h4><p>${d.gold.map(([n, heal]) => heal ? `<b>${n}（回體力 ${heal}%）</b>` : n).join('、')}</p>
<h4>技能全點完要多少 PT</h4><table class="info"><thead><tr><th scope="col">花在哪</th><th scope="col">沒有切者</th><th scope="col">有切者</th></tr></thead><tbody>
<tr><th scope="row">卡片的 ${n} 個有用技能</th><td>${near(plain.cards)}</td><td>${near(sharp.cards)}</td></tr><tr><th scope="row">精髓＋4 個繼承固有</th><td>600</td><td>550</td></tr><tr><th scope="row"><b>合計</b></th><td><b>${near(plain.total)}</b></td><td><b>${near(sharp.total)}</b></td></tr><tr><th scope="row">以練到 7000 PT 來算</th>${[plain, sharp].map(x => `<td>${x.spare >= 110 ? `剩 ${near(x.spare)}，約再點 ${Math.floor(x.spare / 110)} 招因子` : x.spare > -100 ? '剛好用完' : `<b>少 ${near(-x.spare)}</b>`}</td>`).join('')}</tr></tbody></table>
<p>先點：${d.first.join('、')}。</p>${plain.drop.length ? `<p>沒有切者時，想再塞因子（${plain.factors.slice(0, 5).join('、')}）就先放掉：${plain.drop.slice(-6).reverse().join('、')}。</p>` : ''}
<p class="sub">卡片技能以原價 ${raw} PT 的 75% 估（提示平均約 Lv3），切者以九折估，角色自帶技能要另外加。手上都是滿凸卡、每招都拿到提示時，卡片技能最低約 ${near(low)} PT。練得到多少 PT 因人而異，日服有玩家回報約 6000～6500，低於 7000 就照「先放掉」的順序少點。</p>
<h3>種馬支援卡</h3><p>目標是把戰馬卡練不到的好技能做成白因子，再繼承給戰馬。</p>${table('適合做因子的技能', d.factors.map(([id, from]) => line(id, who(from))).join(''))}
${d.none.length ? `<p class="sub">也有用，但沒有支援卡給：${d.none.join('、')}。借因子時順便看。</p>` : ''}${q.stud ? cardList(key, q.stud, start) : ''}
<p class="sub">練種馬時只點要做成因子的技能。來源標「金技」的比較好：學金技時，底下的白技約四成會成因子；只學白技約兩成。繼承固有不會變因子，不用點。</p>`;
	}

	function panel(e: Event) {
		if (failed) return '<p class="sub">資料讀取失敗，請重新整理頁面</p>';
		if (!skills || !rows || rowsKey != e.course + S.style) return '<p class="sub">載入中…</p>';
		const more = `<p class="all"><a href="#${e.course}-${S.style}">看${NAME[S.style][0]}的完整身距表 →</a></p>`, p = e.plan;
		if (!p) return auto(e) + more;
		const q = p.styles[S.style];
		const chars = p.chars.filter(c => c.style == S.style).map(c => `<li><div class="ch"><b class="tier t${c.tier}">${c.tier}</b><strong>${c.name}</strong><span>${c.look}</span></div><p>${c.why}</p><p class="sub">${[c.own && `固有「${c.own}」${avg(find(skills!, c.own, ['unique'])).toFixed(2)} 身`, `台服 ${c.date}`].filter(Boolean).join('；')}</p>${(c.evo ?? []).map(n => `<p class="sub">進化「${n}」${avg(find(skills!, n, ['evo'])).toFixed(2)} 身${how[n] ? `<br>條件：${esc(how[n])}` : ''}</p>`).join('')}</li>`).join('');
		return `<h3>${NAME[S.style].join('（')}）<em>${q.verdict}</em></h3><p>${q.why}</p>` + table('優先拿', picks(q.must, BASIC)) + table('行有餘力', picks(q.good.map(n => [n] as Pick), BASIC, true)) + table('繼承固有', picks(q.inherit, INHERIT, true)) + more
			+ (chars && `<h4>角色</h4><p class="sub">進化條件用「；」分開的都要達成，「或」只要其中一個。</p><ul class="chars">${chars}</ul>`) + `<h4>能力值目標</h4><p>${q.stats}</p>` + support(e);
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
${p ? `<h2>能力值目標</h2>${dl(p.stats)}${(p.tables ?? []).map(t => `<h2>${t.title}</h2><table class="info"><thead><tr>${t.head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${t.rows.map(([a, ...r]) => `<tr><th scope="row">${a}</th>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>${li(t.notes)}`).join('')}<h2>隊伍怎麼組</h2>${li(p.team)}<h2>別拿的技能</h2>${li(p.trap)}${p.dates ? `<h2>近期要注意</h2>${dl(p.dates)}` : ''}` : ''}
<footer><details><summary>資料來源</summary><p>${(p ? p.sources : [['GameTora 賽事資料', `https://gametora.com/zh-tw/umamusume/events/${e.kind == 'cm' ? 'champions-meeting?cm=' : 'league-of-heroes?loh='}${e.no}`]]).map(([t, u]) => `<a href="${u}">${t}</a>`).join('、')}</p></details></footer>`;
	}
	const go = () => { fetchRows(); draw(); try { history.replaceState(null, '', '#' + S.id); } catch {} };
	// 有人工攻略的場次先開最推薦的腳質
	const open = (id: string) => { const e = EVENTS.find(x => x.id == id); if (e) { S.kind = e.kind; S.id = id; if (e.plan) S.style = e.plan.best; } };
	root.addEventListener('click', x => {
		const b = (x.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return;
		const d = b.dataset;
		if (d.kind && d.kind != S.kind) { open(EVENTS.find(e => e.kind == d.kind)!.id); go(); }
		else if (d.gstyle) { S.style = d.gstyle as Style; go(); }
	});
	root.addEventListener('change', x => { const t = x.target as HTMLSelectElement; if (t.id == 'event') { open(t.value); go(); } });
	info().then(x => { skills = x; draw(); }).catch(() => { failed = true; draw(); });
	return (id?: string) => { if (id) open(id); go(); };
}
