// 技能配置推薦：PT 有限，挑整套期望身距最高的買法。規則同 tools/order.mjs 的 solve()：一招一招選 CP 值最高的，買完再試替換。
// 這裡只決定要比較哪幾套，實際跑分交給 odds.ts（網頁上由多個 Worker 分攤）。
/** 戰馬的五圍（面板值）和適性：場地、距離、腳質，各是 'S' 或 'A' */
export type Build = { speed: number, stamina: number, power: number, guts: number, wisdom: number, apt: [string, string, string] };
export type Setup = { course: number, /** 場地：1 良、2 略差、3 差、4 極差；LoH 隨機，當成良 */ ground: number, style: string, build: Build, /** 出賽匹數 */ runners: number, /** 角色固有，免費 */ own: string[], /** 這種腳質常跑的名次 */ seat: number[], /** 要在第幾名才發動；沒列＝不限 */ rank: { [id: string]: number[] } };
export type Needs = { [id: string]: { n: number, from: string[] } };
/** 一招：t＝一階一階買（白技 → ◎或金技）；floor＝必點到第幾階 */
export type Ware = { t: { id: string, cost: number }[], floor: number };
/** live＝這場有機會發動、算得出身距的；evos＝自帶金技 [金技, 可以進化成哪些]；sevo＝劇本進化 [粉技, 金技]，最多 smax 個 */
export type Job = Setup & { list: Ware[], live: string[], evos: [string, string[]][], sevo: [string, string][], smax: number, budget: number, /** 加速度要湊到多少：of＝每招終盤加速度，own＝固有已有的，lo～hi＝建議量（hi 沒有上限就是 Infinity），mine＝自帶的是第幾招 */ accel?: { of: { [id: string]: number }, own: number, lo: number, hi: number, mine: number[] } };
/** steps＝照順序買 [第幾招, 買到第幾階, 花費, 多幾身]；turn＝金技 → 進化成什麼；rest＝沒買的 [第幾招, 再買到最高階還能多幾身, 還要多少 PT] */
export type Plan = { steps: [number, number, number, number][], turn: { [gold: string]: string }, rest: [number, number, number][], total: number, spent: number, /** 加速度湊到多少；extra＝湊滿之後 PT 有剩才點的 [第幾招, 第幾階] */ accel: number, extra: [number, number][] };
export type Score = (sets: string[][], step: number) => Promise<number[]>;

/** 比這個小就當成沒有收益（計算誤差） */
const TINY = 0.0005;
/** 算期望值時每套技能跑幾次。ROUGH、HALF＝粗選時每隔幾次才跑一次，定案和比較都跑滿 */
export const DRAWS = 100;
const ROUGH = 4, HALF = 2;

export async function solve(job: Job, score: Score, needs: Needs, wide = 8, tell: (done: number) => void = () => {}): Promise<Plan> {
	const W = job.list, live = new Set([...job.live, ...job.own]), memo = new Map<string, number>(), sum = (l: number[]) => l.reduce((a, x) => a + x, 0);
	const gains = async (sets: string[][], step = 1) => {
		const use = sets.map(s => [...new Set(s)].filter(i => live.has(i)).sort()), keys = use.map(s => step + s.join()), lack = [...new Map(keys.map((k, i) => [k, use[i]] as const)).entries()].filter(([k]) => !memo.has(k));
		if (lack.length) (await score(lack.map(x => x[1]), step)).forEach((v, i) => memo.set(lack[i][0], v));
		return keys.map(k => memo.get(k)!);
	};
	const gain = async (ids: string[], step = 1) => (await gains([ids], step))[0];
	const mine = new Map(job.evos.map(([o, opt]) => [o, opt[0]])), floor0 = W.map(w => w.floor), full0 = W.map(w => w.t.length); let floor = floor0, full = full0, turn = new Map<string, string>();
	const ev = (i: string) => turn.get(i) ?? mine.get(i) ?? i, ids = (lv: number[]) => [...job.own, ...lv.flatMap((n, i) => n ? [ev(W[i].t[n - 1].id)] : [])];
	const part = (i: number, a: number, b: number) => sum(W[i].t.slice(a, b).map(x => x.cost)), price = (lv: number[]) => sum(lv.map((n, i) => part(i, 0, n))), put = (lv: number[], i: number, n: number) => lv.map((x, j) => j == i ? n : x);
	type Step = { i: number, n: number, cost: number, up: number, v: number };
	/** 從 from 一步一步買到 cap 為止，每步選 CP 值最高的；多不到 min 身的跳過，繼續看其他的 */
	const climb = async (from: number[], cap: number[], budget: number, step = 1, min = 0.02) => {
		let lv = [...from], now = await gain(ids(lv), step), spent = price(lv); const steps: Step[] = [], old = new Map<string, number>();
		for (;;) {
			const open = W.flatMap((_, i) => Array.from({ length: Math.max(0, cap[i] - lv[i]) }, (_, a) => { const n = lv[i] + a + 1; return { i, n, cost: part(i, lv[i], n), k: `${i}-${lv[i]}-${n}` }; }))
				.filter(x => spent + x.cost <= budget && live.has(ev(W[x.i].t[x.n - 1].id))).map(x => ({ ...x, v: old.get(x.k) ?? Infinity })).sort((a, b) => b.v - a.v);
			let best: Step | null = null;
			// 買越多每招越小：照上次的值一批一批重算，已經贏過下一批的舊值就不用再算
			for (let p = 0; p < open.length && !(best && (best as Step).v >= open[p].v);) {
				const size = open[p].v == Infinity ? open.length : wide, set = open.slice(p, p + size), got = await gains(set.map(x => ids(put(lv, x.i, x.n))), step); p += size;
				set.forEach((x, j) => { const up = got[j] - now, v = up / Math.max(x.cost, 1); old.set(x.k, v); if (up >= min && (!best || v > best.v)) best = { i: x.i, n: x.n, cost: x.cost, v, up }; });
			}
			const b = best as Step | null; if (!b) return { lv, steps };
			lv = put(lv, b.i, b.n); now += b.up; spent += b.cost; steps.push(b);
		}
	};
	const coarse = (l = floor) => climb(l, full, job.budget, ROUGH);
	tell(0.03); let lv = (await coarse()).lv; tell(0.2);
	// 進化選哪一種：放進整套比；進化反而慢 0.1 身以上就維持原本的金技
	for (const [o, opt] of job.evos) if (opt.length > 1 || live.has(o)) {
		const rest = ids(lv).filter(x => x != o && !opt.includes(x)), all = live.has(o) ? [...opt, o] : opt, v = await gains(all.map(i => [...rest, i])), top = opt.map((_, i) => i).sort((a, b) => v[b] - v[a])[0];
		mine.set(o, live.has(o) && v[opt.length] > v[top] + 0.1 ? o : opt[top]);
	}
	// 劇本進化：手上有的金技裡挑 smax 個。先各自看進化多幾身，只試最好的幾個
	const has = new Set(W.flatMap(w => w.t.map(t => t.id))), can = job.sevo.filter(x => has.has(x[1]) && !mine.has(x[1]));
	if (can.length > job.smax) {
		const base = ids(lv), v = await gains(can.flatMap(x => x.map(i => [...base.filter(y => y != x[1]), i]))), top = can.map((x, i) => [x, v[2 * i] - v[2 * i + 1]] as const).sort((a, b) => b[1] - a[1]).slice(0, job.smax + 1).map(x => x[0]);
		const sets = top.map((_, i) => top.filter((_, j) => j != i)); let best = -Infinity, keep = turn;
		for (const c of sets) { turn = new Map(c.map(([a, b]) => [b, a])); const x = await gain(ids((await coarse()).lv), HALF); if (x > best) { best = x; keep = turn; } }
		turn = keep;
	} else turn = new Map(can.map(([a, b]) => [b, a]));
	tell(0.35);
	const free = await climb(floor, full, job.budget, HALF); lv = free.lv;
	// 加速度先湊到建議量，之後只點速度。規則同攻略的「推薦加速」：自帶優先，再照 CP 值；超過上限的跳過，湊不到下限才補一個
	const A = job.accel, r3 = (v: number) => Math.round(v * 1000) / 1000, acc = (i: number, n: number) => n ? A?.of[ev(W[i].t[n - 1].id)] ?? 0 : 0, mass = (l: number[]) => r3(l.reduce((a, n, i) => a + acc(i, n), A?.own ?? 0));
	if (A) {
		const cps = free.steps.map(s => s.v).sort((a, b) => a - b), mid = cps[cps.length >> 1] ?? 0, seen = new Map<number, { i: number, n: number, cost: number, up: number }>();
		for (const s of free.steps) { const g = seen.get(s.i) ?? { i: s.i, n: 0, cost: 0, up: 0 }; g.cost += s.cost; g.up += s.up; g.n = s.n; seen.set(s.i, g); }
		// PT 不夠沒買到、但再點還能多 0.2 身以上的也列入
		const miss = W.flatMap((w, i) => acc(i, lv[i]) ? [] : w.t.flatMap((_, k) => k + 1 > lv[i] && acc(i, k + 1) ? [{ i, n: k + 1 }] : []).slice(-1)), base = await gain(ids(lv), HALF), got = await gains(miss.map(x => ids(put(lv, x.i, x.n))), HALF);
		const line = [...[...seen.values()].filter(g => acc(g.i, g.n) && (g.up / g.cost >= mid / 2)), ...miss.map((x, k) => ({ ...x, cost: part(x.i, 0, x.n), up: got[k] - base })).filter(g => g.up >= 0.2)].sort((a, b) => +A.mine.includes(b.i) - +A.mine.includes(a.i) || b.up / b.cost - a.up / a.cost);
		let pick = floor; const skip: typeof line = [], fit = (g: { i: number, n: number }) => { const t = put(pick, g.i, Math.max(pick[g.i], g.n)); return price(t) <= job.budget ? t : null; };
		for (const g of line) { const t = fit(g); if (!t) continue; if (A.hi == Infinity ? mass(pick) < A.lo : mass(t) <= A.hi) pick = t; else skip.push(g); }
		if (mass(pick) < A.lo) { const t = skip.map(fit).find(Boolean); if (t) pick = t; }
		// 選中的固定要買，其他加速招只能買到還沒有加速的那一階
		full = W.map((w, i) => pick[i] > floor[i] || acc(i, pick[i]) ? Math.max(pick[i], floor[i]) : Math.max(floor[i], (k => k < 0 ? w.t.length : k)(w.t.findIndex((_, k) => acc(i, k + 1) > 0)))); floor = pick;
		lv = (await climb(floor, full, job.budget, HALF)).lv;
	}
	let total = await gain(ids(lv)); tell(0.5);
	// 「打好基礎」這類要先發動幾個技能的：單買沒用，連同最便宜的湊數技能整組放進去比
	for (const [i, w] of W.entries()) for (let n = lv[i] + 1; n <= full[i]; n++) {
		const q = needs[ev(w.t[n - 1].id)]; if (!q) continue;
		let t = floor.map((x, j) => j == i ? n : x), lack = q.n + 1 - ids(lv).filter(x => q.from.includes(x)).length; for (const [j, x] of lv.entries()) if (x && q.from.includes(ev(W[j].t[x - 1].id))) t = put(t, j, Math.max(t[j], x));
		for (const x of W.map((y, j) => ({ j, k: y.t.findIndex(z => q.from.includes(ev(z.id))) + 1 })).filter(x => x.k && !t[x.j]).filter(x => x.k <= full[x.j]).sort((a, b) => part(a.j, 0, a.k) - part(b.j, 0, b.k))) if (lack-- > 0) t = put(t, x.j, x.k);
		if (price(t) > job.budget) continue;
		const next = (await climb(t, full, job.budget, ROUGH)).lv, v = await gain(ids(next)); if (v > total + 0.03) { lv = next; total = v; }
	}
	tell(0.6);
	// 組好後再試：拿掉一招（或降一階），空出來的 PT 換別招。先各自估損失和收益，只實測最有希望的
	for (let go = 0; go < 6; go++) {
		const cut = W.flatMap((_, j) => Array.from({ length: lv[j] - floor[j] }, (_, a) => [j, floor[j] + a])), add = W.flatMap((w, i) => w.t.slice(lv[i], full[i]).map((_, a) => [i, lv[i] + a + 1])), v = await gains([...cut, ...add].map(([i, n]) => ids(put(lv, i, n))), HALF), base = await gain(ids(lv), HALF), pairs: [number, number[]][] = [];
		cut.forEach(([j, b], x) => add.forEach(([i, a], y) => { if (i == j) return; const t = put(put(lv, j, b), i, a), w = v[x] + v[cut.length + y] - 2 * base; if (w > -0.3 && price(t) <= job.budget) pairs.push([w, t]); }));
		const tries = pairs.sort((a, b) => b[0] - a[0]).slice(0, 16).map(x => x[1]), got = await gains(tries.map(ids)), k = got.indexOf(Math.max(...got)); tell(0.65 + 0.05 * go);
		if (k < 0 || got[k] <= total + 0.03) break;
		lv = (await climb(tries[k], full, job.budget, HALF)).lv; total = await gain(ids(lv));
	}
	// PT 還有剩就把有收益的全部點完，再小也算；收益是 0 的不點
	lv = (await climb(lv, full, job.budget, 1, TINY)).lv;
	// 有用的速度技都點完還有剩，才點超過建議量的加速
	const enough = lv, accel = mass(lv); if (A) lv = (await climb(lv, full0, job.budget, 1, TINY)).lv;
	floor = floor0;
	// 顯示用：必點的先放，其他照 CP 值重新排一次
	const zero = W.map(() => 0), steps: [number, number, number, number][] = []; let at = zero, now = await gain(job.own); const start = now;
	for (const [i, n] of floor.entries()) if (n) { at = put(at, i, n); const v = await gain(ids(at)); steps.push([i, n, part(i, 0, n), v - now]); now = v; }
	const done = await climb(floor, lv, Infinity, 1, TINY);
	// 湊數的技能要買齊才有用，單步看不出來的補在後面
	for (const s of done.steps) steps.push([s.i, s.n, s.cost, s.up]);
	let end = done.lv; for (const [i, n] of lv.entries()) if (n > end[i]) { const a = await gain(ids(end)), b = await gain(ids(put(end, i, n))); if (b - a >= TINY) { steps.push([i, n, part(i, end[i], n), b - a]); end = put(end, i, n); } }
	total = await gain(ids(end));
	const left = W.flatMap((w, i) => end[i] < w.t.length ? [i] : []), more = await gains(left.map(i => ids(put(end, i, W[i].t.length)))); tell(1);
	return { accel, extra: end.flatMap((n, i) => n > enough[i] && acc(i, n) ? [[i, n] as [number, number]] : []), steps, turn: Object.fromEntries(end.flatMap((n, i) => { const o = n && W[i].t[n - 1].id; return o && ev(o) != o ? [[o, ev(o)]] : []; })), rest: left.map((i, k) => [i, more[k] - total, part(i, end[i], W[i].t.length)]), total: total - start, spent: price(end) };
}
