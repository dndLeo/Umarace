// 技能配置推薦分頁：選比賽、戰馬、六個繼承、六張卡 → 列出拿得到的技能（可改提示等級、取消、自己加）→ 輸入 PT → 算出期望身距最高的點法
import { courses, info, load, lazy, Row, Info } from '@source';
import { Event, Style, live, next } from './events';
import { fits, passes, reachable, runners, seats } from './fits';
import { base, scenarioOf, TYPE, Card } from './deck';
import { titleOf } from './title';
import { place } from './guide';
import { solve, Job, Needs, Plan, Ware, Build } from './solver';

type Horse = { id: number, date: string, est?: number, own: string, gene: [string, string], apt: string, kit: number[], evo: { [pink: string]: number } };
type Bag = { roster: { [key: string]: Horse }, cards: { [id: string]: Card }, /** 全部白技、金技（含算不出身距的） */ names: { [id: string]: Pick<Info, 'name' | 'cat' | 'sp'> }, pics: { [id: string]: string }, /** 有一段要先發動哪幾招才生效 */ unlock: { [id: string]: string[] }, /** 回復技、加耐力的技能；info＝身距表沒有的才附 */ tanks: { [id: string]: { info?: Info, place: [string, string, number][][] } } };
/** 清單的一列。白技的○和◎、金技各自有提示等級，所以分開列 */
type Line = { key: string, ids: string[], kind: 'own' | 'gene' | 'card' | 'extra', from: string[], lv: number, sure: boolean };
type State = { event: string, style: Style, horse: string, gene: string[], cards: string[], pick: { [k: string]: number }, off: string[], lv: { [key: string]: number }, must: string[], extra: string[], pt: string, sharp: boolean, /** 玩家改過的五圍；沒改的用預設 */ stat: { [k: string]: string }, /** 場地、距離、腳質適性 */ apt: string[] };

const STYLES: [Style, string, string][] = [['nige', '逃', '領頭'], ['senkou', '先', '前列'], ['sasi', '差', '居中'], ['oikomi', '追', '後追']];
const SLOT = ['父母 1', '祖父母', '祖父母', '父母 2', '祖父母', '祖父母'], KINDS = ['speed', 'stamina', 'power', 'guts', 'intelligence', 'friend', 'group'];
/** 卡圖上的類型標籤，寫法和賽事攻略相同 */
const BADGE = ['速度', '耐力', '力量', '意志', '智力', '友人', '團隊'];
const GROUP = { own: '自帶技能', gene: '繼承固有', card: '支援卡的技能', extra: '自己加的技能（因子、劇本）' };
/** 提示 Lv0～5 的折扣；有切者再少一成 */
const OFF = [0, 10, 20, 30, 35, 40];
/** 五圍：欄位、名稱、沒有攻略時的預設 */
const STAT = [['speed', '速度', 1850], ['stamina', '耐力', 1400], ['power', '力量', 1700], ['guts', '意志力', 1600], ['wisdom', '智力', 1300]] as const, APT = ['場地', '距離', '腳質'];
const KEY = 'bashin-plan', series = (id: string) => id.slice(0, 5), sum = (l: number[]) => l.reduce((a, x) => a + x, 0);
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), num = (n: number) => Math.round(n).toLocaleString('en-US');

export function plannerView(root: HTMLElement) {
	const S: State = { event: next().id, style: 'senkou', horse: '', gene: Array(6).fill(''), cards: Array(6).fill(''), pick: {}, off: [], lv: {}, must: [], extra: [], pt: '', sharp: false, stat: {}, apt: ['A', 'S', 'A'] };
	try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
	const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
	let B: Bag, table: { [id: string]: Info }, rows = new Map<string, Row>(), rowsKey = '', lines: Line[] = [], run = 0, busy = false;
	const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
	const ev = (): Event => live().find(e => e.id == S.event) ?? next();
	const nameOf = (id: string) => table[id] ? titleOf(table[id]) : B.names[id].name, cat = (id: string) => (B.names[id] ?? table[id]).cat, gold = (id: string) => cat(id) == 'gold';
	const who = (key: string) => key.split('|')[0], look = (key: string) => key.split('|')[1];
	const day = (e: Event) => e.est.split('/').map((x, i) => i ? x.padStart(2, '0') : x).join('-');

	root.innerHTML = '<p class="sub">載入中…</p>';
	Promise.all([lazy('planner'), info()]).then(([bag, t]) => {
		B = bag; table = { ...t }; for (const i in B.tanks) if (B.tanks[i].info) table[i] = B.tanks[i].info!;
		// 資料更新後，存下來的選擇可能已經不存在
		if (!live().some(e => e.id == S.event)) S.event = next().id;
		if (!B.roster[S.horse]) S.horse = '';
		S.gene = S.gene.map(x => B.roster[x] ? x : ''); S.cards = S.cards.map(x => B.cards[x] ? x : ''); S.extra = S.extra.filter(x => B.names[x]);
		frame(); return refresh();
	}).catch(fail);
	function fail(e: any) { console.error(e); root.innerHTML = '<p class="sub">資料讀取失敗，請重新整理頁面</p>'; }

	const step = (n: number, name: string, more = '') => `<div class="st"><i>${n}</i><h2>${name}</h2>${more}</div>`;
	// ---- 固定的骨架，之後只換各區的內容 ----
	function frame() {
		root.innerHTML = `<h1>技能配置推薦</h1>
<section class="box">${step(1, '比賽')}<select id="p-event" aria-label="比賽">${(['cm', 'loh'] as const).map(k => `<optgroup label="${k == 'cm' ? '冠軍聯賽 CM' : '群英聯賽 LoH'}">${live().filter(e => e.kind == k).map(e => `<option value="${e.id}"${e.id == S.event ? ' selected' : ''}>${k == 'cm' ? 'CM' : 'LoH'} 第${e.no}屆　${place(courses[e.course])}</option>`).join('')}</optgroup>`).join('')}</select></section>
<section id="p-team"></section><section id="p-list" class="box"></section>
<section id="p-go" class="box"><div class="go"><label>剩餘 PT<input id="p-pt" type="number" inputmode="numeric" min="1" max="30000" step="1" placeholder="例如 7000" value="${esc(S.pt)}"></label><label class="tick"><input id="p-sharp" type="checkbox"${S.sharp ? ' checked' : ''}>有切者</label><button type="button" id="p-ok" class="main">確認</button></div><p id="p-note" class="sub" role="status"></p></section>
<section id="p-out" aria-live="polite"></section>
<footer><p>推薦的是<b>期望身距</b>最高的點法：整套技能一起跑 100 次，每次照機率決定技能有沒有發動（智力發動率、常跑的名次、閘位、人氣、要先發動幾個技能），再把快幾身平均；比的是同一匹馬、體力足夠、只有固有時。被擋住、超越對手這類算不出機率的條件假設成立。</p><p>五圍預設是這場攻略的能力值目標，改成你的馬就會照你的算；一律當作絕好調。體力會照耐力和意志力扣，中盤搶位、追比也算在內，耐力不夠時回復技就會有馬身，夠了就是 0。下坡省體力沒有算，所以稍微偏保守。降速技算不出自己快幾身，要點就按「必點」，會先扣掉它的 PT。自帶金技的進化條件當作都達成。</p></footer>
<dialog id="p-box"></dialog>`;
	}

	// ---- 比賽、腳質的身距 ----
	async function refresh() {
		const e = ev(), key = e.course + S.style;
		if (key != rowsKey) { const got = new Map<string, Row>(); await load(e.course, S.style, r => r.forEach(([i, x]) => got.set(i, x))); if (ev().course + S.style != key) return; rows = got; rowsKey = key; }
		team(); draw(); stale();
	}
	const val = (id: string | number) => rows.get(String(id))?.b ?? 0;
	/** 回復技、加耐力的技能在這條賽道、這種跑法發不發動得了 */
	function tanky(id: string) {
		const t = B.tanks[id], c = courses[ev().course]; if (!t) return false;
		const now: { [k: string]: number } = { distance_type: c.distanceType, running_style: STYLES.findIndex(x => x[0] == S.style) + 1, ground_type: c.surface, track_id: c.raceTrackId, course_distance: c.distance, rotation: c.turn, is_basis_distance: +(c.distance % 400 == 0) };
		return t.place.some(l => l.every(([k, op, v]) => { const x = now[k]; return op == '==' ? x == v : op == '!=' ? x != v : op == '>=' ? x >= v : op == '<=' ? x <= v : op == '>' ? x > v : x < v; }));
	}
	/** 五圍預設：攻略的能力值目標（耐力看腳質，換過卡的馬有自己的數字） */
	function goal(k: string): number {
		const i = STAT.findIndex(x => x[0] == k), p = ev().plan, own = k == 'stamina' ? p?.chars.find(c => `${c.name}|${c.look}` == S.horse && c.style == S.style)?.need?.[1] : 0;
		const m = new RegExp(`${'速耐力根智'[i]} (\\d+)`).exec(p?.styles[S.style].stats ?? ''); return parseInt(String(own || m?.[1] || STAT[i][2]));  // 「1800＋1 個金回」只取前面的耐力
	}
	const statOf = (k: string) => Math.min(2500, Math.max(100, Math.round(+S.stat[k]) || goal(k)));
	/** 本身不會變快，但這隻馬的固有或進化技要先發動它才有完整效果（愛如往昔的「衝動」） */
	const openers = () => { const h = B.roster[S.horse]; return h ? [h.own, ...Object.keys(h.evo)].flatMap(i => B.unlock[i] ?? []) : []; }, opener = (id: string) => openers().includes(id);
	/** 這招在這場算不算得出效果；回傳空字串＝算得出 */
	function why(id: string): string {
		const s = table[id], e = ev();
		if (opener(id)) return '';
		if (!s) return '算不出身距';
		if (s.hurts && e.plan?.noDebuff) return '這場禁止降速技';
		if (s.cat == 'debuff') return '降速技，算不出自己快幾身';
		if (!fits(s, e)) return '季節、天候或場地不合';
		if (!(val(id) > 0) && !tanky(id)) return '這場用不到';
		if (!reachable(s, e, S.style)) return '名次對不上';
		return '';
	}
	const pinks = (id: string) => S.horse ? Object.entries(B.roster[S.horse].evo).filter(([, o]) => String(o) == id).map(x => x[0]).filter(i => !why(i)) : [];
	const scen = () => scenarioOf(S.cards.filter(Boolean).map(Number), B.cards);
	const useless = (l: Line) => { const all = l.ids.flatMap(i => [i, ...l.kind == 'own' ? pinks(i) : [], ...(scen()?.evo ?? []).filter(x => x[1] == i).map(x => x[0])]); return all.some(i => !why(i)) ? '' : why(l.ids[l.ids.length - 1]); };

	// ---- 戰馬、繼承、支援卡 ----
	const pic = (id: number | string, name: string) => B.pics[id] ? `<img src="${B.pics[id]}" alt="" width="64" height="64" loading="lazy">` : `<span class="nopic">${esc(name[0] ?? '＋')}</span>`;
	const slot = (kind: string, i: number, head: string, id: number | string, name: string, more: string, tag = '') => `<button type="button" class="slot${name ? '' : ' empty'}" data-open="${kind}" data-i="${i}">${head ? `<small>${head}</small>` : ''}<span class="ph">${name ? pic(id, name) : '<span class="nopic">＋</span>'}${tag}</span><b>${esc(name || '選擇')}</b>${more ? `<small>${esc(more)}</small>` : ''}</button>`;
	function team() {
		const h = B.roster[S.horse], choices = S.cards.flatMap(c => (c && B.cards[c].pick || []).map((o, k) => ({ c, o, k })));
		const kin = (i: number) => slot('gene', i, SLOT[i], B.roster[S.gene[i]]?.id ?? 0, S.gene[i] && who(S.gene[i]), S.gene[i] && look(S.gene[i])), got = (l: string[]) => `<em>${l.filter(Boolean).length}／6</em>`;
		$('#p-team').innerHTML = `<div class="box">${step(2, '戰馬')}<div class="mine">${slot('horse', 0, '', h?.id ?? 0, h ? who(S.horse) : '', h ? look(S.horse) : '')}<div class="styles" role="group" aria-label="跑法">${STYLES.map(([k, a, b]) => `<button type="button" data-run="${k}" aria-pressed="${k == S.style}">${a}<small>${b}</small></button>`).join('')}</div></div>
<div class="cap"><h3>五圍</h3>${Object.keys(S.stat).length ? '<button type="button" data-reset>還原預設</button>' : ''}</div><div class="stats">${STAT.map(([k, n]) => `<label>${n}<input type="number" inputmode="numeric" min="100" max="2500" data-stat="${k}" value="${statOf(k)}"></label>`).join('')}</div>
<h3>適性</h3><div class="apts">${APT.map((n, i) => `<div role="group" aria-label="${n}適性"><span>${n}</span>${['A', 'S'].map(v => `<button type="button" data-apt="${i}:${v}" aria-pressed="${S.apt[i] == v}">${v}</button>`).join('')}</div>`).join('')}</div></div>
<div class="box">${step(3, '繼承', got(S.gene))}<div class="kin">${[0, 3].map(i => `<div class="slots g3">${[i, i + 1, i + 2].map(kin).join('')}</div>`).join('')}</div></div>
<div class="box">${step(4, '支援卡', got(S.cards))}<div class="slots g6">${S.cards.map((c, i) => slot('card', i, '', c, c && B.cards[c].name, '', c && `<b class="ty${KINDS.indexOf(B.cards[c].type)}">${BADGE[KINDS.indexOf(B.cards[c].type)]}</b>`)).join('')}</div>
${choices.length ? `<h3>事件選了哪個技能</h3><div class="picks two">${choices.map(({ c, o, k }) => `<label>${esc(B.cards[c].name)}（${TYPE[B.cards[c].type]}）<select data-pick="${c}:${k}">${o.map((x, j) => `<option value="${j}"${j == chosen(c, k) ? ' selected' : ''}>${esc(x.map(i => nameOf(String(i))).join('、') || '不拿技能')}</option>`).join('')}</select></label>`).join('')}</div>` : ''}</div>`;
	}
	/** 二選一沒指定時，先選這場身距總和高的那邊 */
	function chosen(c: string, k: number) {
		const o = B.cards[c].pick![k], at = S.pick[`${c}:${k}`]; if (at != null && o[at]) return at;
		const v = o.map(x => sum(x.map(i => why(String(i)) ? 0 : val(i)))); return v.indexOf(Math.max(...v));
	}

	// ---- 技能清單 ----
	function collect(): Line[] {
		const by = new Map<string, Line>(), h = B.roster[S.horse];
		const add = (id: string, kind: Line['kind'], from: string, lv: number, sure: boolean) => {
			const g = gold(id), low = base(id, B.names as any), key = g ? id : low, old = by.get(key);
			if (/×$/.test(B.names[id].name)) return;
			// 有○的提示就能一路買到◎
			const twin = low.slice(0, 5) + '1', ids = g ? [id] : /○$/.test(B.names[low].name) && /◎$/.test(B.names[twin]?.name ?? '') ? [low, twin] : [low];
			if (old) { if (from && !old.from.includes(from)) old.from.push(from); old.lv = Math.max(old.lv, lv); old.sure ||= sure; } else by.set(key, { key, ids, kind, from: from ? [from] : [], lv, sure });
		};
		h?.kit.forEach(i => add(String(i), 'own', '', 0, true));
		S.gene.forEach((g, i) => { if (!g) return; const id = B.roster[g].gene[i % 3 ? 1 : 0]; if (!id) return; const old = by.get(id); if (old) old.from.push(SLOT[i]); else by.set(id, { key: id, ids: [id], kind: 'gene', from: [SLOT[i]], lv: 3, sure: false }); });
		// 提示等級先照順利的情況填：事件給的級數，加上滿凸卡提示一次（1＋卡片加成）
		const level = (id: string) => { const same = (n: number) => gold(id) ? String(n) == id : series(String(n)) == series(id) && !gold(String(n)); return Math.min(5, sum(cards.map(c => Math.max(0, ...given(c).filter(same).map(n => B.cards[c].lv?.[n] ?? 1)))) + Math.max(0, ...cards.filter(c => B.cards[c].hint.some(same)).map(c => 1 + B.cards[c].v[1]))); };
		const cards = S.cards.filter(Boolean), given = (c: string) => { const o = B.cards[c].pick ?? []; return B.cards[c].event.filter(n => o.every((x, k) => x[chosen(c, k)].includes(n) || !x.some(y => y.includes(n)))); };
		for (const c of cards) for (const [l, sure] of [[given(c), true], [B.cards[c].hint, false]] as const) for (const n of l) add(String(n), 'card', `${B.cards[c].name}${sure ? '事件' : ''}`, level(String(n)), sure);
		S.extra.forEach(i => add(i, 'extra', '因子', 3, false));
		return [...by.values()];
	}
	const lvOf = (l: Line) => S.lv[l.key] ?? l.lv, cost = (id: string, lv: number) => Math.round((B.names[id] ?? table[id]).sp! * (100 - OFF[lv]) / 100 * (S.sharp ? 0.9 : 1));
	const label = (l: Line) => nameOf(l.ids[0]) + (l.ids[1] ? '／◎' : '');
	const prices = (l: Line) => l.ids.map(i => cost(i, lvOf(l))).join('＋') + ' PT';
	function draw() {
		lines = collect(); const keys = new Set(lines.map(l => l.key));
		// 換掉卡片後，不在清單裡的設定一起清掉，之後再出現時從預設開始
		S.off = S.off.filter(k => keys.has(k)); S.must = S.must.filter(k => keys.has(k)); for (const k in S.lv) if (!keys.has(k)) delete S.lv[k]; save();
		const order = (a: Line, b: Line) => +!!useless(a) - +!!useless(b) || +b.sure - +a.sure || +gold(b.ids[0]) - +gold(a.ids[0]);
		const item = (l: Line) => { const off = S.off.includes(l.key), must = S.must.includes(l.key), bad = useless(l), n = esc(label(l)); return `<li class="${off ? 'off' : ''}" data-row="${l.key}"><label><input type="checkbox" data-on="${l.key}"${off ? '' : ' checked'} aria-label="${n}，有拿到"><span><b class="c-${cat(l.ids[0])}"></b>${n}<small>${esc([l.from.join('、'), bad].filter(Boolean).join('・'))}</small></span></label><em>${prices(l)}</em><select data-lv="${l.key}" aria-label="${n}的提示等級"${off ? ' disabled' : ''}>${OFF.map((p, i) => `<option value="${i}"${i == lvOf(l) ? ' selected' : ''}>Lv${i}</option>`).join('')}</select><button type="button" data-must="${l.key}" aria-pressed="${must && !off}"${off ? ' disabled' : ''}>必點</button></li>`; };
		const list = (l: Line[]) => l.length ? `<ul class="pl">${l.map(item).join('')}</ul>` : '', fold = (k: string, l: Line[]) => l.length ? `<details class="more" data-fold="${k}"${shut.includes(k) ? ' open' : ''}><summary>不算馬身的 ${l.length} 招（降速技、這場用不到的）</summary>${list(l)}</details>` : '';
		const part = (k: Line['kind']) => { const l = lines.filter(x => x.kind == k).sort(order), on = l.some(x => !S.off.includes(x.key)); return l.length ? `<div class="cap"><h3>${GROUP[k]}</h3>${k == 'card' ? `<button type="button" data-all="${on ? 0 : 1}">${on ? '全部取消' : '全部勾選'}</button>` : ''}</div>${list(l.filter(x => !useless(x) || S.must.includes(x.key)))}${fold(k, l.filter(x => useless(x) && !S.must.includes(x.key)))}` : ''; };
		shut = [...root.querySelectorAll<HTMLElement>('#p-list details[open]')].map(x => x.dataset.fold!);
		const any = S.horse || S.gene.some(Boolean) || S.cards.some(Boolean) || S.extra.length;
		$('#p-list').innerHTML = `${step(5, '技能清單', any ? `<em>${lines.filter(l => !S.off.includes(l.key)).length} 招</em>` : '')}${any ? '<ul class="tips"><li><b>勾選</b>沒跳靈感、沒拿到的就取消</li><li><b>Lv</b>改成遊戲裡的靈感等級</li><li><b>必點</b>不管划不划算都先買</li></ul>' : '<p class="sub">選好上面的戰馬、繼承、支援卡，拿得到的技能會列在這裡。</p>'}${(['own', 'gene', 'card', 'extra'] as const).map(part).join('')}<button type="button" class="wide" data-open="skill">＋ 新增技能（白因子、劇本）</button>`;
		note();
	}
	function note(text = '') {
		const pt = +S.pt, lack = [S.gene.filter(x => !x).length && `${S.gene.filter(x => !x).length} 個繼承`, S.cards.filter(x => !x).length && `${S.cards.filter(x => !x).length} 張支援卡`].filter(Boolean).join('、');
		$<HTMLButtonElement>('#p-ok').disabled = busy || !S.horse || !(pt > 0);
		$('#p-note').textContent = text || (!S.horse ? '先選戰馬' : !(pt > 0) ? '輸入目前剩餘的技能點數' : lack ? `還沒選 ${lack}，也可以先算` : '');
	}
	/** 條件改了，舊的結果就不算數 */
	function stale() { run++; if (busy) { halt(); busy = false; note(); } const o = $('#p-out'); if (o.innerHTML) o.innerHTML = '<p class="sub">條件改過了，再按一次確認重新計算。</p>'; }

	// ---- 試算 ----
	type Crew = { ask: (i: number, msg: any) => Promise<any>, n: number, stop: () => void };
	let crew: Crew | null = null;
	const halt = () => { crew?.stop(); crew = null; };
	async function hire(): Promise<Crew> {
		if (crew) return crew;
		const url = URL.createObjectURL(new Blob([await lazy('odds')], { type: 'text/javascript' })), n = Math.min(6, Math.max(1, (navigator.hardwareConcurrency || 4) - 1)), wait = new Map<number, [(x: any) => void, (e: any) => void]>(); let id = 0;
		const all = Array.from({ length: n }, () => { const w = new Worker(url); w.onmessage = e => { const x = wait.get(e.data.id); wait.delete(e.data.id); if (e.data.error) x?.[1](new Error(e.data.error)); else x?.[0](e.data.out); }; w.onerror = e => { wait.forEach(x => x[1](new Error(e.message))); wait.clear(); }; return w; });
		return crew = { n, stop: () => { all.forEach(w => w.terminate()); URL.revokeObjectURL(url); }, ask: (i, msg) => new Promise((ok, no) => { wait.set(++id, [ok, no]); all[i].postMessage({ ...msg, id }); }) };
	}
	/** 這場建議的加速度；沒有攻略的場次用一般值 */
	const advice = () => ev().plan?.accel ?? '0.6～0.8', want = () => { const n = advice().match(/[\d.]+/g)!.map(Number); return { lo: Math.min(...n), hi: n.length > 1 ? Math.max(...n) : Infinity }; };
	/** 清單換成試算要的格式：同系列的白技和金技合成一招，照順序買 */
	function pack() {
		const e = ev(), h = B.roster[S.horse], on = lines.filter(l => !S.off.includes(l.key)), must = (l?: Line) => !!l && S.must.includes(l.key), list: (Ware & { line: Line })[] = [], idle: Line[] = [], used = new Set<Line>();
		for (const l of on) {
			if (used.has(l)) continue;
			const g = l.kind == 'gene' ? null : on.find(x => x.kind != 'gene' && series(x.key) == series(l.key) && gold(x.ids[0])), low = g && base(g.key, B.names as any), w = g ? on.find(x => x.key == low) : l;
			[l, g, w].forEach(x => x && used.add(x));
			// 金技要先點白技；白技沒有提示就照原價
			const t = g ? [...low != g.key ? [{ id: low!, cost: cost(low!, w ? lvOf(w) : 0) }] : [], { id: g.key, cost: cost(g.key, lvOf(g)) }] : l.ids.map(id => ({ id, cost: cost(id, lvOf(l)) }));
			const floor = must(g ?? undefined) ? t.length : must(w) ? 1 : 0, show = g ?? l;
			if (!floor && useless(show) && (!w || useless(w))) idle.push(show); else list.push({ t, floor, line: show });
		}
		const sc = scen(), evos = [...new Set(Object.values(h.evo))].map(o => [String(o), pinks(String(o)).sort((a, b) => val(b) - val(a))] as [string, string[]]).filter(x => x[1].length), sevo = (sc?.evo ?? []).filter(x => !why(x[0])).map(x => [x[0], x[1]] as [string, string]);
		const own = why(h.own) ? [] : [h.own], ids = [...new Set([...own, ...list.flatMap(w => w.t.map(t => t.id)), ...evos.flatMap(x => x[1]), ...sevo.map(x => x[0])])].filter(i => !why(i)), [a, b] = seats(e, S.style), seat = Array.from({ length: b - a + 1 }, (_, i) => a + i);
		const rank = Object.fromEntries(ids.map(i => [i, table[i] ? seat.filter(p => passes(table[i], e, p)) : seat] as const).filter(x => x[1].length < seat.length));
		const build = { ...Object.fromEntries(STAT.map(([k]) => [k, statOf(k)])), apt: S.apt } as Build, job: Job = { course: e.course, style: S.style, build, runners: runners(e), own, seat, rank, list: list.map(({ t, floor }) => ({ t, floor })), live: ids, evos, sevo, accel: { of: {}, own: 0, ...want(), mine: list.flatMap((w, i) => w.line.kind == 'own' ? [i] : []) }, smax: sc?.max ?? 0, budget: +S.pt };
		return { job, list, idle };
	}
	async function go() {
		const me = ++run, { job, list, idle } = pack(), need = sum(job.list.map(w => sum(w.t.slice(0, w.floor).map(x => x.cost)))), out = $('#p-out');
		if (need > job.budget) { out.innerHTML = `<p class="lead">「必點」的技能加起來要 ${num(need)} PT，超過你的 ${num(job.budget)} PT。先取消幾個必點再算。</p>`; return; }
		busy = true; note('計算中…'); out.innerHTML = '<div class="bar"><div id="p-bar"></div></div>'; out.scrollIntoView({ block: 'nearest' });
		try {
			const c = await hire(); if (me != run) return;
			const { list: _, live: ids, evos: _e, sevo: _s, budget: _b, smax: _m, accel: _a, ...setup } = job, { needs, late }: { needs: Needs, late: { [id: string]: number } } = (await Promise.all(Array.from({ length: c.n }, (_, i) => c.ask(i, { job: setup, ids }))))[0];
			// 沒拿到要先發動的那招，那段加速就不會出現，不能算進建議量
			for (const i in late) if ((B.unlock[i] ?? []).some(u => !list.some(w => w.t.some(t => t.id == u)))) delete late[i];
			job.accel = { ...job.accel!, of: late, own: sum(job.own.map(i => late[i] ?? 0)) };
			// 一批組合平均分給每個 Worker；誰先做完誰接下一份
			// 照抽樣分組，不照技能組合分：每個 Worker 固定先算自己那幾組，跑過的比賽才重複用得到；先算完的幫忙算別人的
			const score = async (sets: string[][], step: number) => {
				const parts = c.n * 3, left = Array.from({ length: c.n }, (_, i) => [i, i + c.n, i + 2 * c.n]), res: number[] = Array(sets.length).fill(0);
				await Promise.all(left.map(async (own, i) => { for (;;) { const part = own.length ? own.shift() : left.reduce((a, b) => b.length > a.length ? b : a).pop(); if (part == null) return; (await c.ask(i, { sets, step, part, parts })).forEach((v: number, k: number) => res[k] += v); } }));
				return res;
			};
			const plan = await solve(job, score, needs, c.n * 2, d => { const b = me == run && root.querySelector<HTMLElement>('#p-bar'); if (b) b.style.width = d * 100 + '%'; });
			if (me != run) return;
			// 推薦的整套跑 100 次，看體力撐不撐得住
			const top = new Map(plan.steps.map(([i, n]) => [i, list[i].t[n - 1].id])), set = [...new Set([...job.own, ...[...top.values()].map(i => plan.turn[i] ?? i)])].filter(i => ids.includes(i)).sort(), tank = await c.ask(0, { tank: set, ids: job.own }); if (me != run) return;
			busy = false; note(); show(plan, list, idle, tank, job.accel); out.scrollIntoView({ block: 'start', behavior: 'smooth' });
		} catch (x) { if (me != run) return; console.error(x); halt(); busy = false; note(); out.innerHTML = '<p class="lead">這次沒有算完，請再按一次確認。</p>'; }
	}
	function show(p: Plan, list: (Ware & { line: Line })[], idle: Line[], tank: { spurt: number, left: number, duel: number, lack: number }, acc: NonNullable<Job['accel']>) {
		const up = (v: number) => `${v < 0.0005 ? '+0' : v < 0.01 ? '不到 0.01' : '+' + v.toFixed(2)} 身`, kind = (i: string) => { const x = p.turn[i] ?? i, f = table[x]?.eff as string; return f == 'accel' || acc.of[x] ? 'fast' : f == 'heal' || B.tanks[x] && !(val(x) > 0) ? 'heal' : 'slow'; }, part: { [k: string]: string[] } = { fast: [], more: [], slow: [], heal: [] }, over = new Set(p.extra.map(x => x.join())), lv = list.map(() => 0), fixed = { n: 0, pt: 0 };
		for (const [i, n, c, v] of p.steps) {
			// 玩家自己指定必點的不用再推薦，只算進花費和總馬身
			if (lv[i] < list[i].floor) { fixed.n++; fixed.pt += c; lv[i] = n; continue; }
			const w = list[i], top = w.t[n - 1].id, to = part[over.has(`${i},${n}`) ? 'more' : kind(top)], src = w.line.kind == 'own' ? '自帶' : w.line.kind == 'gene' ? '繼承' : w.line.kind == 'extra' ? '因子' : '';
			// 白技、金技分開列，身距寫在最後點的那一招
			w.t.slice(lv[i], n).forEach((t, k, all) => to.push(`<li class="k-${cat(t.id)}">${esc(nameOf(t.id))}${p.turn[t.id] ? `<small>（進化成 ${esc(nameOf(p.turn[t.id]))}）</small>` : ''}${src ? `<small>（${src}）</small>` : ''}${opener(t.id) ? '<small>（固有、進化技要先發動它）</small>' : ''}<span class="ac">${num(t.cost)} PT${k == all.length - 1 ? `<b>${(table[t.id] || opener(t.id)) && !why(p.turn[t.id] ?? t.id) ? up(v) : '不計身距'}</b>` : ''}</span></li>`));
			lv[i] = n;
		}
		const block = (name: string, l: string[]) => l.length ? `<h3>${name}</h3><ul class="sk">${l.join('')}</ul>` : '', left = +S.pt - p.spent;
		const rest = [...p.rest].sort((a, b) => b[1] - a[1]).map(([i, v, c]) => `<li>${esc(nameOf(list[i].t[list[i].t.length - 1].id))}<span class="ac">${num(c)} PT<b>${up(v)}</b></span></li>`), skip = idle.map(l => `<li>${esc(label(l))}<small>（${esc(useless(l))}）</small></li>`);
		$('#p-out').innerHTML = `<div class="box"><h2>推薦點法</h2><dl class="sum"><div><dt>期望</dt><dd>${(p.total - tank.lack).toFixed(2)}<small>身</small></dd></div><div><dt>花費</dt><dd>${num(p.spent)}<small>PT</small></dd></div><div><dt>剩下</dt><dd>${num(left)}<small>PT</small></dd></div></dl><p class="sub">清單裡這場有用的技能全部點完要 ${num(sum(list.flatMap(w => w.t.map(x => x.cost))))} PT。</p><p class="tank"><b>耐力 ${statOf('stamina')}：</b>跑 100 次，全力衝刺 ${tank.spurt} 次、跑完還有體力 ${tank.left} 次、追比撐到終點 ${tank.duel} 次。${tank.left < 90 ? '<b class="bad">耐力不夠，會在終點前沒體力，先補耐力或回復技。</b>' : ''}</p>${fixed.n ? `<p class="sub">花費已包含你指定必點的 ${fixed.n} 招，共 ${num(fixed.pt)} PT。</p>` : ''}<p class="tank"><b>終盤加速度 ${p.accel}：</b>建議 ${advice()}${acc.own ? `，固有已有 ${acc.own}` : ''}。${p.accel < want().lo ? '清單裡的加速還湊不到。' : '夠了，剩下的 PT 先點速度。'}</p>${block('加速度技能', part.fast)}${block('速度技能', part.slow)}${block('回復、耐力技能', part.heal)}${block('PT 有剩再點的加速', part.more)}${p.steps.length ? '' : '<p class="sub">這些 PT 不夠點任何有用的技能。</p>'}
${rest.length || skip.length ? `<details class="more"><summary>沒點的技能（${rest.length + skip.length}）</summary>${rest.length ? `<p class="sub">數字是照上面點完後，再加這一招會多幾身。</p><ul class="sk">${rest.join('')}</ul>` : ''}${skip.length ? `<h3>這場不算身距的</h3><ul class="sk">${skip.join('')}</ul>` : ''}</details>` : ''}</div>`;
	}

	// ---- 選角色、選卡、加技能的視窗 ----
	/** f＝卡片種類，或白技／金技；r＝卡片稀有度 */
	let shut: string[] = [];
	let box = { kind: '', i: 0, q: '', f: '', r: '' };
	function open(kind: string, i: number) {
		box = { kind, i, q: '', f: kind == 'skill' ? 'white' : '', r: '' }; const d = $<HTMLDialogElement>('#p-box'), full = kind == 'horse' ? S.horse : kind == 'gene' ? S.gene[i] : kind == 'card' ? S.cards[i] : '';
		d.innerHTML = `<div class="bh"><b>${kind == 'horse' ? '選戰馬' : kind == 'gene' ? `選繼承：${SLOT[i]}` : kind == 'card' ? `選支援卡 ${i + 1}` : '新增技能'}</b>${full ? '<button type="button" data-clear>清空這格</button>' : ''}<button type="button" data-close>${kind == 'skill' ? '完成' : '關閉'}</button></div><input id="p-q" type="search" placeholder="搜尋${kind == 'skill' ? '技能' : '名稱'}" aria-label="搜尋${kind == 'skill' ? '技能' : '名稱'}"><div id="p-f"></div><div id="p-grid"></div>`;
		d.showModal(); grid();
	}
	function grid() {
		const { kind, i, f, r } = box, q = box.q.trim().toLowerCase(), chips = (attr: string, label: string, now: string, l: string[][]) => `<div class="chips" role="group" aria-label="${label}">${l.map(([k, n]) => `<button type="button" data-${attr}="${k}" aria-pressed="${k == now}">${n}</button>`).join('')}</div>`;
		$('#p-f').innerHTML = kind == 'card' ? chips('r', '稀有度', r, [['', '全部'], ['3', 'SSR'], ['2', 'SR']]) + chips('f', '種類', f, [['', '全部'], ...KINDS.map(k => [k, TYPE[k]])]) : kind == 'skill' ? chips('f', '技能種類', f, [['white', '白技'], ['gold', '金技']]) : '';
		const until = day(ev()), cell = (id: string, img: number | string, name: string, more: string, no: string) => `<button type="button" class="slot" data-take="${esc(id)}"${no ? ' disabled' : ''}>${pic(img, name)}<b>${esc(name)}</b><small>${esc(no || more)}</small></button>`;
		let html = '';
		if (kind == 'horse' || kind == 'gene') {
			// 父母不能是戰馬本人、兩個父母不能同名；同一邊的祖父母不能和父母或彼此同名
			const side = i < 3 ? [0, 1, 2] : [3, 4, 5], foe = new Set(kind == 'horse' ? [] : [S.horse, ...side.filter(x => x != i).map(x => S.gene[x]), ...i % 3 ? [] : [S.gene[3 - i]]].filter(Boolean).map(who));
			html = Object.entries(B.roster).filter(([k, h]) => h.date < until && k.toLowerCase().includes(q)).sort((a, b) => b[1].date.localeCompare(a[1].date)).map(([k, h]) => cell(k, h.id, who(k), look(k), foe.has(who(k)) ? '不能重複' : '')).join('');
		} else if (kind == 'card') {
			const mine = new Set(S.cards.filter((c, j) => c && j != i).map(c => B.cards[c].name));
			html = Object.entries(B.cards).filter(([, c]) => c.date < until && (!f || c.type == f) && (!r || String(c.rare) == r) && c.name.toLowerCase().includes(q)).sort((a, b) => b[1].rare - a[1].rare || b[1].date.localeCompare(a[1].date)).map(([k, c]) => cell(k, k, c.name, `${c.rare == 2 ? 'SR' : 'SSR'}・${TYPE[c.type]}`, c.name == who(S.horse) ? '戰馬本人' : mine.has(c.name) ? '不能重複' : '')).join('');
		} else {
			const have = new Map(lines.map(l => [l.key, l])), worth = (x: string) => why(x) ? -1 : val(x);
			const l = Object.keys(B.names).filter(x => cat(x) == f && !/×$/.test(B.names[x].name) && (f == 'gold' || base(x, B.names as any) == x) && B.names[x].sp && B.names[x].name.toLowerCase().includes(q)).sort((a, b) => worth(b) - worth(a));
			html = l.map(x => { const o = have.get(x), mine = S.extra.includes(x), no = o && o.kind != 'extra' ? '已在清單' : why(x); return `<button type="button" class="sl" data-skill="${x}" aria-pressed="${mine}"${o && o.kind != 'extra' ? ' disabled' : ''}><b class="c-${f}"></b><span>${esc(B.names[x].name)}${no ? `<small>${no}</small>` : ''}</span><i>${mine ? '✓ 已加' : '＋'}</i></button>`; }).join('');
		}
		$('#p-grid').className = kind == 'skill' ? 'sls' : 'slots fill'; $('#p-grid').innerHTML = html || '<p class="sub">找不到，換個字試試</p>';
	}
	function take(v: string) {
		const { kind, i } = box;
		if (kind == 'horse') {
			if (v != S.horse) S.stat = {};
			S.horse = v;
			if (v) {
				// 本人不能當自己的父母祖父母，也不能帶本人的卡；跑法先選攻略寫的，沒有就選適性最好的
				S.gene = S.gene.map(g => g && who(g) == who(v) ? '' : g); S.cards = S.cards.map(c => c && B.cards[c].name == who(v) ? '' : c);
				const apt = B.roster[v].apt.slice(6), tip = ev().plan?.chars.find(c => `${c.name}|${c.look}` == v)?.style, best = [...apt].map((a, k) => [a == 'S' ? '@' : a, k] as const).sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1])[0][1]; S.style = tip ?? STYLES[best][0];
			}
		} else if (kind == 'gene') S.gene[i] = v; else S.cards[i] = v;
		$<HTMLDialogElement>('#p-box').close(); refresh().catch(fail);
	}

	root.addEventListener('click', e => {
		const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button'); if ((e.target as HTMLElement).id == 'p-box') $<HTMLDialogElement>('#p-box').close(); if (!b) return; const d = b.dataset;
		if (d.open) open(d.open, +(d.i ?? 0));
		else if (d.close != null) $<HTMLDialogElement>('#p-box').close();
		else if (d.clear != null) take('');
		else if (d.take) take(d.take);
		else if (d.f != null) { box.f = d.f; grid(); }
		else if (d.r != null) { box.r = d.r; grid(); }
		else if (d.run) { S.style = d.run as Style; refresh().catch(fail); }
		else if (d.apt) { const [i, v] = d.apt.split(':'); S.apt[+i] = v; save(); team(); stale(); $(`[data-apt="${d.apt}"]`).focus({ preventScroll: true }); }
		else if (d.reset != null) { S.stat = {}; save(); team(); stale(); }
		else if (d.skill) { S.extra = S.extra.includes(d.skill) ? S.extra.filter(x => x != d.skill) : [...S.extra, d.skill]; const top = $('#p-box').scrollTop; draw(); stale(); grid(); $('#p-box').scrollTop = top; root.querySelector<HTMLElement>(`[data-skill="${d.skill}"]`)?.focus({ preventScroll: true }); }
		else if (d.must) { S.must = S.must.includes(d.must) ? S.must.filter(x => x != d.must) : [...S.must, d.must]; redraw(`[data-must="${d.must}"]`); }
		else if (d.all) { const k = lines.filter(l => l.kind == 'card').map(l => l.key); S.off = S.off.filter(x => !k.includes(x)); if (d.all == '0') S.off.push(...k); redraw('[data-all]'); }
		else if (b.id == 'p-ok') go();
	});
	/** 重畫清單後把焦點放回剛才按的地方 */
	function redraw(at: string) { draw(); stale(); root.querySelector<HTMLElement>(at)?.focus({ preventScroll: true }); }
	root.addEventListener('change', e => {
		const t = e.target as HTMLInputElement & HTMLSelectElement, d = t.dataset;
		if (t.id == 'p-event') { S.event = t.value; refresh().catch(fail); }
		else if (d.pick) { S.pick[d.pick] = +t.value; redraw(`[data-pick="${d.pick}"]`); }
		else if (d.on) { const k = d.on; if (t.checked) S.off = S.off.filter(x => x != k); else if (lines.find(l => l.key == k)?.kind == 'extra') S.extra = S.extra.filter(x => base(x, B.names as any) != k && x != k); else S.off.push(k); redraw(`[data-on="${k}"]`); }
		else if (d.lv) { S.lv[d.lv] = +t.value; redraw(`[data-lv="${d.lv}"]`); }
		else if (d.stat) { const k = d.stat; if (+t.value > 0 && Math.round(+t.value) != goal(k)) S.stat[k] = t.value; else delete S.stat[k]; if (S.stat[k]) S.stat[k] = String(statOf(k)); save(); stale(); t.value = String(statOf(k)); const r = root.querySelector('[data-reset]'); if (!r != !Object.keys(S.stat).length) { const next = (document.activeElement as HTMLElement)?.dataset?.stat; team(); if (next) $(`[data-stat="${next}"]`).focus({ preventScroll: true }); } }
		else if (t.id == 'p-sharp') { S.sharp = t.checked; redraw('#p-sharp'); }
	});
	root.addEventListener('input', e => {
		const t = e.target as HTMLInputElement;
		if (t.id == 'p-pt') { S.pt = t.value; save(); stale(); note(); } else if (t.id == 'p-q') { box.q = t.value; grid(); }
	});
}
