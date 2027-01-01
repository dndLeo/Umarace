import { titleOf } from './title';
import { courses, info, alts, load, near, Row, Info, Alt } from '@source';
import { VENUE, condText, effText } from './text';
import { guideView, trackHtml, place } from './guide';
import { plannerView } from './planner';
import { EVENTS, next } from './events';
import { WIS, atWis } from './wis';

if (typeof document != 'undefined') app();

function app() {
	const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
	const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
	const KEYS = ['nige', 'senkou', 'sasi', 'oikomi', 'oonige'];
	const LABEL: {[k: string]: [string, string]} = { nige: ['逃', '領頭'], senkou: ['先', '前列'], sasi: ['差', '居中'], oikomi: ['追', '後追'], oonige: ['大逃', '拉開'] };
	const CAT: {[k: string]: string} = { white: '白技', gold: '金技', inherit: '繼承固有', unique: '固有', evo: '進化', debuff: '降速', event: '活動' };
	const COLS = [['b', '平均'], ['lo', '最差'], ['hi', '最好']];
	const DIST = ['', '短距離', '一哩', '中距離', '長距離'];
	const S: any = { venue: 10006, course: 10606, view: 'guide', event: next().id, style: 'senkou', wis: WIS, by: 'b', cats: ['white', 'gold'], q: '', eff: '', per: 0, norival: false, limit: 60, open: '' };
	try { Object.assign(S, JSON.parse(localStorage.getItem('bashin') || '{}'), { view: 'guide', q: '', open: '', limit: 60 }); } catch {}
	// 進站一律先到賽事攻略，不記上次停在哪個分頁；網址有指定才照網址
	// 網址：#10807-sasi 開賽道，#cm40 開賽事攻略，#plan 開技能配置推薦
	function fromHash() {
		const [hc, hs] = location.hash.slice(1).split('-'), at = courses[hc];
		if (at) Object.assign(S, { course: +hc, venue: at.raceTrackId, view: 'tool' });
		if (at && KEYS.includes(hs)) S.style = hs;
		const e = EVENTS.find(x => x.id == hc);
		if (e) Object.assign(S, { view: 'guide', event: e.id });
		if (hc == 'plan') S.view = 'plan';
		return !!(at || e || hc == 'plan');
	}
	fromHash();
	if (!KEYS.includes(S.style)) S.style = 'senkou';
	const WISDOM = [1200, 1300, 1400, 1500, 1600, 1800, 2000];
	if (!WISDOM.includes(S.wis)) S.wis = WIS;
	$('#wis').innerHTML = WISDOM.map(w => `<option value="${w}" ${S.wis == w ? 'selected' : ''}>${w}</option>`).join('');
	const save = () => { try { localStorage.setItem('bashin', JSON.stringify(S)); } catch {} };

	// ---- 資料 ----
	type Res = { rows: Map<string, Row>, done: number };
	const cache = new Map<string, Res>(), detailCache = new Map<string, Alt[]>();
	let skills: {[id: string]: Info} = {}, IDS: string[] = [], failed = false;
	const res = () => cache.get(S.course + S.style);
	function compute() {
		const course = S.course, style = S.style, key = course + style;
		failed = false;
		// 沒讀完就切走的丟掉重來
		for (const [k, r] of cache) if (r.done < 1) cache.delete(k);
		if (res()) return;
		const r: Res = { rows: new Map(), done: 0 };
		cache.set(key, r);
		let now = true;   // 同步拿到結果時，呼叫 compute 的人接著就會畫
		Promise.resolve(load(course, style, (rows, done) => {
			if (cache.get(key) != r) return;
			rows.forEach(([id, x]) => r.rows.set(id, x));
			r.done = done;
			if (!now && res() == r) table();
		})).catch(fail);
		now = false;
	}
	function fail(e: any) { console.error(e); failed = true; table(); }
	let slow: any;

	// ---- 場地 ----
	const list = Object.keys(courses).map(Number);
	const inout = (c: any) => ['', '', '・內', '・外', '・外→內'][c.course];
	const chip = (attr: string, v: any, text: string, on: boolean) => `<button type="button" data-${attr}="${v}" aria-pressed="${on}">${text}</button>`;
	const option = (v: number, text: string, on: boolean) => `<option value="${v}" ${on ? 'selected' : ''}>${text}</option>`;
	function places() {
		const mine = list.filter(id => courses[id].raceTrackId == S.venue);
		if (!mine.includes(S.course)) {
			// 換賽場時盡量留在同場地、距離最接近的賽道
			const o = courses[S.course] || courses[10606], far = (id: number) => (courses[id].surface == o.surface ? 0 : 1e5) + Math.abs(courses[id].distance - o.distance);
			S.course = mine.slice().sort((a, b) => far(a) - far(b))[0];
		}
		$('#venue').innerHTML = Object.keys(VENUE).map(Number).map(v => option(v, VENUE[v], S.venue == v)).join('');
		$('#course').innerHTML = [1, 2].map(sf => {
			const g = mine.filter(id => courses[id].surface == sf).sort((a, b) => courses[a].distance - courses[b].distance);
			const name = sf == 1 ? '草地' : '沙地';
			return g.length ? `<optgroup label="${name}">${g.map(id => option(id, `${name} ${courses[id].distance}m${inout(courses[id])}`, S.course == id)).join('')}</optgroup>` : '';
		}).join('');
		near(mine);
		track();
	}
	function track() {
		const c = courses[S.course], D = c.distance;
		$('#title').textContent = place(c) + (c.jpOnly ? '（台服未開放）' : '');
		$('#meta').textContent = [DIST[c.distanceType], ['', '順時針', '逆時針', '', '直線'][c.turn], `最終直線 ${Math.round(D - c.straights[c.straights.length - 1].start)}m`,
			c.courseSetStatus.length ? '賽場加成：' + c.courseSetStatus.map((s: number) => ['', '速度', '耐力', '力量', '意志力', '智力'][s]).join('、') : ''].filter(Boolean).join('　');
		$('#track').innerHTML = trackHtml(c);
	}

	// ---- 表格 ----
	const kind = (id: string) => skills[id].cat;
	const per = (id: string) => S.per && skills[id].sp ? 100 / skills[id].sp : 1;
	function table(force = false) {
		const R = res(), done = IDS.length && R ? R.done : 0, rows = new Map<string, Row>(R && IDS.length ? [...R.rows].map(([id, r]) => [id, atWis(r, S.wis)]) : []);
		clearTimeout(slow);
		// 很快就會好的話先留著舊畫面，不要閃一下空白
		if (!failed && done < 1 && !force && $('#body').children.length) { slow = setTimeout(() => table(true), 250); return; }
		$('#prog').style.width = done * 100 + '%';
		$('#prog').parentElement!.classList.toggle('ok', done >= 1);
		const q = S.q.trim().toLowerCase(), by = S.by as 'b' | 'lo' | 'hi';
		const ids = IDS.filter(id => S.cats.includes(kind(id)) && (!q || (skills[id].name + titleOf(skills[id])).toLowerCase().includes(q)) && (!S.eff || skills[id].eff == S.eff)
			&& !(S.norival && skills[id].rival) && !(S.per && !skills[id].sp) && rows.has(id) && rows.get(id)!.b >= 0.005);
		const val = (id: string, k: 'b' | 'lo' | 'hi') => rows.get(id)![k] * per(id);
		ids.sort((a, b) => val(b, by) - val(a, by) || val(b, 'b') - val(a, 'b'));
		const top = Math.max(0.5, ...ids.map(id => val(id, 'b')));
		const who = LABEL[S.style][0];
		$('#count').textContent = failed ? '資料讀取失敗，請重新整理頁面' : done < 1 ? (ids.length ? `${who}：${ids.length} 個技能，載入中 ${Math.round(done * 100)}%` : '載入中…') : `${who}：${ids.length} 個技能`;
		$('#head').innerHTML = `<th scope="col">技能</th>` + COLS.map(([k, n]) => `<th scope="col" aria-sort="${by == k ? 'descending' : 'none'}"><button type="button" data-by="${k}">${n}</button></th>`).join('');
		$('#body').innerHTML = ids.slice(0, S.limit).map(id => {
			const s = skills[id], open = S.open == id, r = rows.get(id)!, fixed = r.hi - r.lo < 0.02;
			const mark = (s.rival ? '<i title="需對手或名次條件，假設成立">*</i>' : '') + (s.premise ? '<i title="需特定前提，假設成立">†</i>' : '');
			return `<tr class="${open ? 'open' : ''}"><th scope="row"><button type="button" data-open="${id}" aria-expanded="${open}"><b class="c-${kind(id)}"></b><span>${esc(titleOf(s))}${mark}</span></button></th>`
				+ `<td class="on" style="--h:${Math.min(val(id, 'b') / top, 1).toFixed(2)}">${val(id, 'b').toFixed(2)}</td>`
				+ (fixed ? '<td colspan="2" class="na">固定</td>' : `<td>${val(id, 'lo').toFixed(2)}</td><td>${val(id, 'hi').toFixed(2)}</td>`) + '</tr>' + (open ? detail(id, r) : '');
		}).join('') || `<tr><td colspan="4" class="empty">${failed ? '讀不到資料' : done < 1 ? '載入中…' : '沒有符合的技能，放寬上面的篩選試試'}</td></tr>`;
		$('#more').hidden = ids.length <= S.limit;
		$('#more').textContent = `再顯示 ${Math.min(100, ids.length - S.limit)} 個（還有 ${ids.length - S.limit}）`;
	}
	function detail(id: string, r: Row) {
		const s = skills[id], p = s, D = courses[S.course].distance, al = detailCache.get(id);
		if (!al) { alts(id).then(a => { detailCache.set(id, a); if (S.open == id) table(); }).catch(fail); return `<tr class="detail"><td colspan="4"><div>載入中…</div></td></tr>`; }
		const text = (al[0].evo ? `<p>進化條件：${esc(al[0].evo)}</p>` : '') + al.map((a, i) => `<p>${al.length > 1 ? `<em>${i + 1}.</em> ` : ''}${a.pre ? `先滿足：${esc(condText(a.pre))}<br>` : ''}條件：${esc(condText(a.cond))}<br>效果：${esc(effText(a, D))}</p>`).join('');
		const base = res()?.rows.get(id), notes = [r.x && base && `智力越高提速越多：智力 1300 是 ${base.b.toFixed(2)} 身，1600 是 ${atWis(base, 1600).b.toFixed(2)} 身。`, p.debuff && '數字是「這個跑法的對手被打到時掉幾身」。', p.rival && '* 需要對手或名次條件，這裡假設成立，位置為估計。', p.premise && '† 需要季節、天候、閘位、機率或其他技能等前提，這裡假設成立。'].filter(Boolean).join(' ');
		return `<tr class="detail"><td colspan="4"><div>${text}<p class="sub">${CAT[kind(id)]}${s.sp ? `・${s.sp} PT` : ''}${notes ? '<br>' + notes : ''}</p></div></td></tr>`;
	}
	function filters() {
		$('#styles').innerHTML = KEYS.map(k => `<button type="button" data-style="${k}" aria-pressed="${S.style == k}">${LABEL[k][0]}<small>${LABEL[k][1]}</small></button>`).join('');
		$('#cats').innerHTML = Object.keys(CAT).map(k => `<button type="button" data-cat="${k}" aria-pressed="${S.cats.includes(k)}"><b class="c-${k}"></b>${CAT[k]}</button>`).join('');
		$('#effs').innerHTML = [['', '全部效果'], ['speed', '速度'], ['accel', '加速度'], ['both', '速度＋加速'], ['stat', '能力值／起跑']].map(([v, t]) => chip('eff', v, t, S.eff == v)).join('');
		$('#opts').innerHTML = chip('per', 1, '換算每 100 PT', !!S.per) + chip('norival', 1, '隱藏需對手（*）', S.norival);
	}
	document.addEventListener('click', e => {
		const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return;
		const d = b.dataset;
		if (d.view) { S.view = d.view; view(); if (d.view != 'guide') try { history.replaceState(null, '', location.pathname + location.search); } catch {} }
		else if (b.closest('#guide, #plan')) return;
		else if (d.style) { S.style = d.style; S.open = ''; S.limit = 60; filters(); compute(); table(); }
		else if (d.by) { S.by = d.by; table(); }
		else if (d.open) { S.open = S.open == d.open ? '' : d.open; table(); }
		else if (d.cat) { S.cats = S.cats.includes(d.cat) ? S.cats.filter((x: string) => x != d.cat) : [...S.cats, d.cat]; filters(); table(); }
		else if (d.eff != null) { S.eff = d.eff; filters(); table(); }
		else if (d.per) { S.per = S.per ? 0 : 1; filters(); table(); }
		else if (d.norival) { S.norival = !S.norival; filters(); table(); }
		else if (b.id == 'more') { S.limit += 100; table(); }
		save();
	});
	$<HTMLSelectElement>('#wis').onchange = e => { S.wis = +(e.target as HTMLSelectElement).value; table(); save(); };
	for (const k of ['venue', 'course']) $<HTMLSelectElement>('#' + k).onchange = e => {
		S[k] = +(e.target as HTMLSelectElement).value;
		places(); S.open = ''; S.limit = 60; compute(); table(); save();
	};
	$<HTMLInputElement>('#q').oninput = e => { S.q = (e.target as HTMLInputElement).value; table(); };
	info().then(x => { skills = x; IDS = Object.keys(x); table(); }).catch(fail);
	let guide: ((id?: string) => void) | null = null, planned = false;
	function view(id?: string) {
		const g = S.view == 'guide';
		$('#guide').hidden = !g; $('#tool').hidden = S.view != 'tool'; $('#plan').hidden = S.view != 'plan';
		if (S.view == 'plan' && !planned) { planned = true; plannerView($('#plan')); }
		document.querySelectorAll<HTMLElement>('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view == S.view)));
		if (g) { const first = !guide; guide ||= guideView($('#guide')); guide(id || (first ? S.event : undefined)); }
	}
	window.addEventListener('hashchange', () => { if (!fromHash()) return; S.open = ''; view(S.event); if (S.view == 'tool') { places(); filters(); compute(); table(); } scrollTo(0, 0); save(); });
	places(); filters(); compute(); table(); view(S.event);
}
