// 每個推薦角色的技能要照什麼順序點：只有角色固有免費先放，自帶技能（初始＋覺醒，Lv3）、六個繼承固有、卡片和因子的技能一起競爭 PT，一招一招選「現在再加上去，每 PT 多最多身」的。
// 加速疊越多、每招效果越小，所以不能只看單招身距。結果存到 data/order.json，打包時直接讀。
// 名次：每次模擬抽一個這種腳質常跑的名次，名次條件不合的技能那次不發動（同一次裡所有技能看同一個名次）
// 用法：node tools/order.mjs [場次..]   不給場次就全部重算。改了攻略的 deck、stud、inherit、chars，或重算過 data/results 之後要重跑（打包會提醒）
// 順便替每個角色調整卡組：只換同類型、賽前一年內上線的 SSR，最多兩張，整套要多 0.3 身以上才換；回復金技、開跑搶位的技能、綠技、必拿技能不能變少，新卡限定別種腳質、用不到的技能不能比原本的卡多，也不能帶她本人的卡（要換掉本人的卡時，攻略寫的替換卡也列入）
// 做法參考 Umalator（疊在已選技能上、扣掉已學白技、套提示折扣）和 umax-tools（組好後再試著替換）
import { build } from 'esbuild'; import { spawn } from 'node:child_process'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os';
const FILE = 'data/order.json', bin = 'node_modules/.cache/order.mjs', N = 40, [mode, ...rest] = process.argv.slice(2);
/** 智力以外照攻略目標；和 stamina.mjs 的預設相同 */
const STAT = { speed: 1850, stamina: 1400, power: 1700, guts: 1600, wisdom: 1300 };
export const sign = (job, code) => createHash('sha1').update(JSON.stringify(job) + code).digest('hex').slice(0, 10);

/** 這招要先發動哪幾招才有完整效果，例如愛如往昔的固有加速要先有「衝動」 */
const needOf = s => [...new Set([...JSON.stringify(s.raw ?? s.alternatives).matchAll(/is_used_skill_id==(\d+)/g)].map(x => x[1]))];
/** 要算的工作：每場、每腳質、每個推薦角色一份；沒有推薦角色的腳質算一份不含固有的 */
export function jobs(m, events, rowsOf) {
  const { lineup, wares, seats, passes, PLAN, OFF, skills, cards } = m, YEAR = 365 * 864e5, code = ['src/core.ts', 'tools/order.mjs'].map(f => fs.readFileSync(f, 'utf8').replaceAll('\r', '')).join(''), out = [];
  const find = (name, cat) => Object.keys(m.table).find(i => m.table[i].name == name && m.table[i].cat == cat);
  for (const e of events) for (const [st, q] of Object.entries(e.plan?.styles ?? {})) if (q.deck) {
    const r = rowsOf(e)[st], start = Date.parse(e.est.replaceAll('/', '-').replace(/-(\d)(?!\d)/g, '-0$1')), fresh = Object.keys(cards).map(Number).filter(c => { const t = Date.parse(cards[c].date); return cards[c].rare == 3 && !['friend', 'group'].includes(cards[c].type) && t < start && t >= start - YEAR; }), row = id => r[id] && { b: r[id][0], lo: r[id][1] ?? r[id][0], hi: r[id][2] ?? r[id][0] }, base = lineup(e, st, cards, m.table, row), price = l => wares(l, m.table).map(w => ({ ...w, b: row(w.t.at(-1).id).b })), full = price(base);
    const who = e.plan.chars.filter(c => c.style == st);
    for (const c of who.length ? who : [{ name: '', look: '' }]) {
      // 繼承固有：六個（父母 2＋祖父母 4）。攻略排最前面的兩個當父母，其餘照「身距 × 常跑名次會發動的比例」取四個；自己的固有不能繼承
      const [lo, hi] = seats(e, st), spots = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), worth = i => (row(i)?.b ?? 0) * spots.filter(p => passes(m.table[i], e, p)).length / spots.length;
      const can = q.inherit.filter(([n]) => !(c.own && n.startsWith(c.own))).map(([n]) => find(n, 'inherit')).filter(Boolean), inherit = [...can.slice(0, 2), ...can.slice(2).sort((x, y) => worth(y) - worth(x))].slice(0, PLAN.uniq);
      // 自帶技能：同系列只算最高階；同一個金技只能進化成一種，先取身距高的，solve 再用整套試其他種
      const kit = m.chars[`${c.name}|${c.look}`] ?? { own: [], evo: {} }, ser = i => String(i).slice(0, 5), turned = new Map(), evos = [];
      for (const o of new Set(Object.values(kit.evo))) { const opt = Object.keys(kit.evo).filter(i => kit.evo[i] == o && row(i)?.b > 0).sort((a, b) => row(b).b - row(a).b); if (opt.length) { turned.set(ser(o), opt[0]); evos.push([String(o), opt]); } }
      const scen = m.scenarioOf(base.war, cards), sevo = (scen?.evo ?? []).filter(([i]) => row(i)?.b > 0).sort((a, b) => row(b[0]).b - row(a[0]).b).map(x => x.slice(0, 2));
      const own = [c.own && find(c.own, 'unique')].filter(Boolean), have = new Set(kit.own.map(String)), names = new Set(kit.own.map(i => skills[i].name));
      const paid = (id, rate = 1) => ({ id: String(id), cost: Math.round((skills[id].sp || 200) * rate) }), ev = id => { const k = evos.find(x => x[0] == id); return k ? row(k[1][0]).b : row(id)?.b ?? 0; };
      // 自帶、本身幾乎不會變快，但固有或進化技要先發動它的，也要能買
      const opens = new Set([...own, ...evos.flatMap(x => x[1])].flatMap(i => needOf(skills[i])).filter(i => have.has(i)));
      // 自帶技能：照 Lv3（七折），同系列合成一招（先白後金）；繼承固有照因子的折扣
      const self = [...new Set(kit.own.map(ser))].map(k => { const l = kit.own.map(String).filter(i => ser(i) == k), g = l.find(i => skills[i].cat == 'gold'), low = m.base(g ?? l[0], skills); return { k: '自帶', t: (g && low != g ? [low, g] : [g ?? l[0]]).map(i => paid(i, OFF[0])) }; }).filter(w => ev(w.t.at(-1).id) > 0 || w.t.some(x => opens.has(x.id)));
      const gift = inherit.map(i => ({ k: '繼承', t: [paid(i, PLAN.factor)], b: row(i)?.b ?? 0 }));
      // 卡片或因子也給同一招時合成一項，一律照自帶的 Lv3
      const trim = l => {
        const used = new Set(), mine = self.map(w => { const o = l.find(x => ser(x.t[0].id) == ser(w.t[0].id)); if (o) used.add(o); const long = o && !evos.some(x => x[0] == w.t.at(-1).id) && o.t.length > w.t.length ? o.t : w.t, x = long.map(y => paid(y.id, OFF[0])); return { k: '自帶', t: x, b: ev(x.at(-1).id) }; });
        return [...mine, ...gift, ...l.filter(x => !used.has(x)).map(x => ({ ...x, k: x.f ? '因子' : '' }))];
      }, list = trim(full);
      // 名次條件：[會發動的名次]，沒有條件的不列
      const [a, b] = seats(e, st), seat = Array.from({ length: b - a + 1 }, (_, i) => a + i), all = [...own, ...evos.flatMap(x => [x[0], ...x[1]]), ...sevo.map(x => x[0]), ...inherit, ...list.flatMap(w => w.t.map(t => t.id))], ranks = ids => Object.fromEntries(ids.filter(i => m.table[i]).map(i => [i, seat.filter(p => passes(m.table[i], e, p))]).filter(x => x[1].length < seat.length)), rank = ranks(all);
      const job = { key: `${e.id}${st}`, name: c.name, look: c.look, course: e.course, st, own, ...(opens.size ? { opens: [...opens] } : {}), evos, hold: evos.map(x => x[0]).filter(o => row(o)?.b > 0), sevo, smax: scen?.max ?? 0, inherit, seat, rank, budget: (scen?.have ?? PLAN.have) - PLAN.fixed + Math.round(PLAN.uniq * 200 * PLAN.factor), list, war: base.war, keep: q.deck.filter(x => x[1] == '必備').map(x => x[0]), subs: q.deck.filter(x => x[1] == '替換').map(x => x[0]) };
      out.push({
        ...job, sign: sign([job, all.map(i => skills[i].alternatives), q.must.map(x => x[0]), [...new Set([...fresh, ...base.war, ...job.subs])].map(c => [c, cards[c]])], code), fresh, base, ranks, have,
        fit: war => { const l = lineup(e, st, cards, m.table, row, war); return { l, list: trim(price(l)) }; },
        // 換卡後不能變差的東西
        safe: l => {
          const ids = l.war.flatMap(c => [...l.mine[c].event, ...l.mine[c].hint]), D = m.courses[e.course].distance;
          return {
            heal: [...new Set(ids)].reduce((a, i) => a + (skills[i]?.cat == 'gold' ? Math.max(0, ...skills[i].alternatives.flatMap(x => x.effects.filter(f => f.type == 9 && f.target == 1).map(f => f.modifier))) : 0), 0),
            green: ['nige', 'senkou'].includes(st) ? Math.min(3, m.greens(l.war, l.mine, skills, e, st, m.courses[e.course]).filter(x => !x.luck).length) : 0,
            has: [...m.startIds(st, D).filter(i => [...have].some(y => ser(y) == ser(i)) || l.war.some(c => m.gives(l.mine[c], i))).map(String), ...q.must.map(x => x[0]).filter(n => names.has(n) || ids.some(i => skills[i]?.name == n))]
          };
        }
      });
    }
  }
  return out;
}

export async function load() {
  const m = await import('../' + bin), table = m.infoOf(m.skills, m.PREPARED);
  return { ...m, table };
}
const rows = e => JSON.parse(fs.readFileSync(`data/results/${e.course}.json`, 'utf8'));

/** reuse＝沿用這份舊結果，只補終盤加速度（改了程式、但確定不影響這隻馬時用） */
export function solve(m, job, reuse) {
  const { Bench, spread, getParser, buildSkillData, conditionsWithActivateCountsAsRandom } = m, parser = getParser(conditionsWithActivateCountsAsRandom), B = new Bench(job.course, job.st, STAT), made = new Map();
  // 每招的發動位置打散成 N 種，順序固定（同一招每次都一樣），比較時只差在多帶哪一招
  const ready = id => {
    if (made.has(id)) return made.get(id);
    let h = [...id].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261); const rnd = () => (h = Math.imul(h ^ h >>> 15, 2246822519) + 0x9e3779b9 >>> 0) / 2 ** 32;
    const order = Array.from({ length: N }, (_, i) => i); for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const S = m.skills[id], all = S.alternatives, need = needOf(S), build = use => { if (!use.length) return []; S.alternatives = m.PREPARED[id] ? use : use.map(a => ({ ...a, effects: a.effects.flatMap(f => f.type == 32 ? [1, 2, 3, 4, 5].map(type => ({ ...f, type })) : [f]) })); // 「衝動」本身是全能力提升，拆成五項
       const l = buildSkillData(B.base, B.params, B.course, B.whole, parser, id, 1).filter(x => x.regions[0].start < 9999).map(x => ({ x, r: spread(x.samplePolicy, x.regions) })); S.alternatives = all; return l; };
    // plain＝該先發動的那招沒發動時剩下的效果（和遊戲一樣往下找沒有前提的那段）
    const list = build(all), plain = need.length ? build(all.filter((_, i) => !/is_used_skill_id/.test(S.raw[i].join('&')))) : list;
    made.set(id, { order, list, plain, need }); return made.get(id);
  };
  const memo = new Map(), at = k => job.seat[(k * 7 + 3) % N * job.seat.length / N | 0], rank = { ...job.rank }, on = (id, k) => !rank[id] || rank[id].includes(at(k));
  // 這一組技能裡，id 實際會有的效果
  const live = (id, has) => { const r = ready(id); return r.need.every(n => has.has(n) && ready(n).list.length) ? r.list : r.plain; };
  // 終盤（跑完 2/3 以後）的加速度：過半的發動位置、效果至少四分之一在終盤才算（和 src/odds.ts 的 late 一樣）
  const lateOf = (id, has) => Math.max(0, ...live(id, has).map(({ x, r }) => {
    const a = x.effects.filter(e => e.type == 31 && e.modifier > 0), D = B.course.distance; if (!a.length) return 0;
    const run = Math.max(...a.map(e => e.baseDuration)) * D / 1000 * 20;
    return r.filter(p => p.start + run * 0.75 >= D * 2 / 3).length * 2 >= r.length ? Math.round(a.reduce((v, e) => v + e.modifier, 0) * 1000) / 1000 : 0;
  }));
  // 每招在這條賽道的終盤加速度，打包排「推薦加速」用
  const lates = (W, has) => { const l = {}; for (const i of new Set([...job.own, ...job.evos.flatMap(x => x[1]), ...job.sevo.map(x => x[0]), ...W.flatMap(w => w.t.map(x => x.id))])) { const v = lateOf(i, has); if (v) l[i] = v; } return l; };
  // 買了會開啟別招的（沒買到的也標，方便玩家自己取捨）；只多全能力、那條賽道用不到的不算
  const opensOf = has => (job.opens ?? []).filter(o => [...has].some(i => { const r = ready(i), s = ({ x }) => JSON.stringify([x.effects, x.regions]); return r.need.includes(o) && ready(o).list.length && r.list.some(y => !r.plain.some(z => s(z) == s(y))); }));
  if (reuse) {
    const to = new Map(reuse.evo.map(([i, o]) => [o, i])), has = new Set([...job.own, ...reuse.take.map(t => to.get(t[0]) ?? t[0])]), opens = opensOf(has), { opens: _, ...x } = reuse;
    return { ...x, sign: job.sign, late: lates(job.fit(reuse.deck).list, has), ...(opens.length ? { opens } : {}) };
  }
  // step＝2 只跑一半的位置，粗選卡片時用
  const gain = (ids, step = 1) => {
    const key = step + [...ids].sort().join(); if (memo.has(key)) return memo.get(key);
    let t = 0; const has = new Set(ids);
    for (let k = 0; k < N; k += step) t += B.time0 - B.run(ids.filter(id => on(id, k)).flatMap(id => { const { order } = ready(id); return live(id, has).map(({ x, r }) => ({ skillId: id, perspective: x.perspective, rarity: x.rarity, extraCondition: x.extraCondition, effects: x.effects.slice(), trigger: r[Math.floor(order[k] * r.length / N)] })); })).time;
    const v = t / (N / step) * B.perSec; memo.set(key, v); return v;
  };
  const core = job.own, mine0 = new Map(job.evos.map(([o, opt]) => [o, opt[0]])), ev = i => turn.get(i) ?? mine0.get(i) ?? i, sk = i => i.slice(0, i.length == 9 ? 7 : 5); let turn = new Map();
  // 劇本進化：這副卡拿得到的金技裡挑 smax 個，買了金技就當成進化後的
  const owned = W => { const s = new Set(W.flatMap(w => w.t.map(t => t.id))); return job.sevo.filter(x => s.has(x[1]) && !mine0.has(x[1])); }, asTurn = l => new Map(l.map(([a, b]) => [b, a]));
  /** 一副卡的技能清單：換算成技能編號、花費、逐步購買 */
  const shop = (W, step = 1) => {
    const ids = lv => [...core, ...lv.flatMap((n, i) => n ? [ev(W[i].t[n - 1].id)] : [])], price = lv => lv.reduce((a, n, i) => a + W[i].t.slice(0, n).reduce((x, y) => x + y.cost, 0), 0), worth = lv => gain(ids(lv), step);
    /** 從 from 開始一步一步買到 cap 為止；每步選 CP 值最高的 */
    const climb = (from, cap, budget) => {
      const lv = [...from], steps = []; let now = worth(lv), spent = price(lv); const old = new Map();
      for (;;) {
        // 買越多每招越小，先用上次的值排序，重算後仍是第一名就不用算其他的
        const open = W.flatMap((w, i) => {
          const c = []; if (lv[i] < cap[i]) for (let n = lv[i] + 1; n <= cap[i]; n++) { const cost = w.t.slice(lv[i], n).reduce((a, x) => a + x.cost, 0); if (spent + cost <= budget) c.push({ i, n, cost, k: `${i}-${lv[i]}-${n}` }); } return c;
        }).map(x => ({ ...x, v: old.get(x.k) ?? Infinity }));
        let best = null;
        for (const x of open.sort((a, b) => b.v - a.v)) { if (best && best.v >= x.v) break; const up = worth(lv.map((n, j) => j == x.i ? x.n : n)) - now, v = up / x.cost; old.set(x.k, v); if (!best || v > best.v) best = { ...x, v, up }; }
        if (!best || best.up < 0.02) return { lv, steps };
        lv[best.i] = best.n; now += best.up; spent += best.cost; steps.push(best);
        if (job.opens?.some(o => W[best.i].t.some(x => x.id == o))) old.clear();   // 買了「衝動」，靠它的技能會變值錢，要重估
      }
    };
    return { ids, price, climb };
  };

  // 換卡：先用「現在這套再加（或拿掉）這招差多少」粗估每副卡，挑最有希望的幾副實際重算
  const rough = war => { const f = job.fit(war); Object.assign(rank, job.ranks(f.list.flatMap(w => w.t.map(t => t.id)))); turn = asTurn(owned(f.list).slice(0, job.smax)); const s = shop(f.list, 2), { lv } = s.climb(f.list.map(() => 0), f.list.map(w => w.t.length), job.budget), ids = s.ids(lv); return { war, ...f, ids, turn, skip: f.list.filter((w, i) => lv[i] < w.t.length).map(w => m.skills[w.t.at(-1).id].name), total: gain(ids, 2) }; };
  // 一張卡有幾招限定別種腳質，帶了也不會發動
  const leg = ['', 'nige', 'senkou', 'sasi', 'oikomi'].indexOf(job.st), waste = c => new Set([...m.cards[c].event, ...m.cards[c].hint].filter(i => m.skills[i]?.alternatives.every(a => a.condition.split('@').every(q => { const r = q.match(/running_style==(\d)/); return r && +r[1] != leg; })))).size;
  const nameOf = c => m.cards[c].name, first = job.war, swap = [];
  let now = rough(first); const base = gain(core);
  // 同一個金技有兩種進化：放進整套比，快的留下；進化反而慢 0.1 身以上，就維持原本的金技
  for (const [o, opt] of job.evos) { const rest = now.ids.filter(x => x != o && !opt.includes(x)), v = i => gain([...rest, i]), best = opt.map(i => [i, v(i)]).sort((a, b) => b[1] - a[1])[0]; mine0.set(o, job.hold.includes(o) && v(o) > best[1] + 0.1 ? o : best[0]); }
  now = rough(first); const before = now, need = job.safe(now.l), skip = new Set(now.skip);
  const ok = l => { const x = job.safe(l); return x.heal >= need.heal && x.green >= need.green && need.has.every(n => x.has.includes(n) || skip.has(n)); };
  const five = m.scenarioOf(first, m.cards)?.name == '駿大祭', kinds = w => new Set(w.map(c => m.cards[c].type)).size;
  for (let round = 0; round < 2; round++) {
    const mine = job.name && now.war.find(c => nameOf(c) == job.name), cand = [];
    for (const out of mine ? [mine] : now.war.filter(c => !job.keep.includes(c) && !swap.some(x => x.in == c))) for (const c of mine ? new Set([...job.fresh, ...job.subs]) : job.fresh) {
      if (m.cards[c].type != m.cards[out].type && !(mine && job.subs.includes(c)) || nameOf(c) == job.name || now.war.some(x => x != out && nameOf(x) == nameOf(c)) || now.war.includes(c)) continue;
      const war = now.war.map(x => x == out ? c : x), f = job.fit(war), bad = waste(c); if (!mine && bad > waste(out)) continue; cand.push({ out, in: c, war, ...f, bad, ok: ok(f.l) });
    }
    // 換掉本人的卡一定要選一張：先看不能變差的條件，再留用不到的技能不比原本多的；都超過就取最少的
    const full = mine && five && cand.some(x => kinds(x.war) >= 5) ? cand.filter(x => kinds(x.war) >= 5) : cand; // 駿大祭：5 種類型齊全才有 PT 加成，少一種期望 PT 少約 2000
    const fine = full.some(x => x.ok) ? full.filter(x => x.ok) : mine ? full : [], most = mine ? Math.max(waste(mine), Math.min(...fine.map(x => x.bad))) : Infinity, list = fine.filter(x => x.bad <= most), val = new Map();
    Object.assign(rank, job.ranks(list.flatMap(x => x.list.flatMap(w => w.t.map(t => t.id)))));
    const value = raw => { const id = now.turn.get(raw) ?? mine0.get(raw) ?? raw; if (!val.has(id)) { const k = now.ids.findIndex(x => sk(x) == sk(id) && !core.includes(x)), rest = k < 0 ? now.ids : now.ids.filter((_, i) => i != k); val.set(id, gain([...rest, id], 2) - gain(rest, 2)); } return val.get(id); };
    const guess = W => { let left = job.budget, v = 0; for (const x of W.map(w => ({ c: w.t.reduce((a, y) => a + y.cost, 0), v: value(w.t.at(-1).id) })).sort((a, b) => b.v / b.c - a.v / a.c)) if (x.c <= left) { left -= x.c; v += x.v; } return v; };
    const top = list.map(x => ({ ...x, g: guess(x.list) })).sort((a, b) => b.g - a.g).slice(0, 4).map(x => ({ ...x, ...rough(x.war) })).sort((a, b) => b.total - a.total)[0];
    if (!top || !mine && top.total < now.total + 0.3) break;
    swap.push({ out: top.out, in: top.in, up: top.total - now.total, own: !!mine }); now = top;
  }
  const W = now.list, { ids, price, climb } = shop(W), set0 = l => new Set(l.got.map(x => x.id)), A = set0(before.l), Z = set0(now.l);
  const zero = W.map(() => 0), full = W.map(w => w.t.length), can = owned(W), combos = (l, n) => !n ? [[]] : l.flatMap((x, i) => combos(l.slice(i + 1), n - 1).map(y => [x, ...y]));
  const pick = combos(can, Math.min(job.smax, can.length)), half = shop(W, 2); let best = -1;
  if (pick.length > 1) for (const c of pick) { turn = asTurn(c); const v = gain(half.ids(half.climb(zero, full, job.budget).lv), 2); if (v > best) { best = v; now.turn = turn; } }
  turn = pick.length > 1 ? now.turn : asTurn(pick[0]); let { lv } = climb(zero, full, job.budget), total = gain(ids(lv));
  // 組好後再試：拿掉一招（或降回白技），空出來的 PT 換別招。先各自估損失和收益，只實測最有希望的 15 種
  for (let go = true, n = 0; go && n < 6; n++) {
    go = false; let top = null; const set = (i, x) => lv.map((y, j) => j == i ? x : y), pairs = [];
    const cut = W.flatMap((_, j) => Array.from({ length: lv[j] }, (_, b) => [j, b, total - gain(ids(set(j, b)))])), add = W.flatMap((w, i) => w.t.slice(lv[i]).map((_, a) => [i, lv[i] + a + 1, gain(ids(set(i, lv[i] + a + 1))) - total]));
    for (const [j, b, loss] of cut) for (const [i, a, win] of add) if (i != j) { const t = lv.map((x, y) => y == j ? b : y == i ? a : x); if (price(t) <= job.budget) pairs.push([win - loss, t]); }
    for (const [, t] of pairs.sort((a, b) => b[0] - a[0]).slice(0, 15)) {
      const v = gain(ids(t)); if (v > total + 0.03 && (!top || v > top.v)) top = { t, v };
    }
    if (top) { ({ lv } = climb(top.t, full, job.budget)); total = gain(ids(lv)); go = true; }
  }
  const { steps } = climb(zero, lv, Infinity), bought = new Set(lv.flatMap((n, i) => n ? [W[i].t[n - 1].id] : [])), less = (a, b) => total - gain(ids(lv).map(x => x == a ? b : x)), last = W.map((w, i) => { const t = x => gain(ids(lv.map((n, j) => j == i ? x : n))), c = w.t.reduce((a, x) => a + x.cost, 0), up = t(w.t.length) - t(0); return { i, id: w.t.at(-1).id, up, c, v: up / c }; }), r2 = x => Math.round(x * 100) / 100 || 0;
  const has = new Set(ids(lv)), late = lates(W, has), opens = opensOf(has);
  return {
    sign: job.sign, late, ...(opens.length ? { opens } : {}), name: job.name, look: job.look, total: r2(total - base),
    evo: [...job.evos.map(([o, opt]) => { const i = mine0.get(o); return [i, o, bought.has(o) ? r2(i == o ? less(o, opt[0]) : less(i, o)) : null, false, opt.filter(x => x != i)]; }), ...can.filter(x => turn.has(x[1]) && bought.has(x[1])).map(([i, o]) => [i, o, r2(less(i, o)), true, can.filter(x => !turn.has(x[1]) && bought.has(x[1])).map(x => x[0])])],
    cp: W.flatMap((w, i) => { if (['自帶', '繼承'].includes(w.k)) return []; const t = x => gain(ids(lv.map((n, j) => j == i ? x : n))); return [[w.t[0].id, r2(t(1) - t(0))]]; }),
    take: steps.map(x => [W[x.i].t[x.n - 1].id, x.cost, r2(x.up), W[x.i].k]),
    deck: now.war, swap: swap.map(x => { const o = now.l.got.filter(g => g.from.includes(x.in) && !A.has(g.id) && !job.have.has(g.id)).sort((a, b) => b.b - a.b), g = before.l.got.filter(y => y.from.includes(x.out) && !Z.has(y.id) && !job.have.has(y.id)).sort((a, b) => b.b - a.b); return { ...x, up: r2(x.up), more: o.slice(0, 5).map(y => y.id), less: g.slice(0, 5).map(y => y.id) }; }),
    drop: last.filter(x => lv[x.i] < W[x.i].t.length).sort((a, b) => a.v - b.v).map(x => { const up = gain(ids(lv.map((n, j) => j == x.i ? W[x.i].t.length : n))) - total, step = W[x.i].t.slice(lv[x.i]).reduce((a, y) => a + y.cost, 0); return [x.id, lv[x.i] > 0, W[x.i].k, r2(up), step]; }),
    weak: last.filter(x => lv[x.i] < W[x.i].t.length && W[x.i].b >= 1 && x.up < W[x.i].b / 2).sort((a, b) => W[b.i].b - W[a.i].b).map(x => [x.id, W[x.i].b, r2(x.up), x.c])
  };
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('tools/order.mjs')) {
  if (mode == '--work') {
    os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
    const m = await load(), [i, n, ...ev] = rest, list = jobs(m, m.EVENTS.filter(e => !ev.length || ev.includes(e.id)), rows);
    fs.writeFileSync(`node_modules/.cache/order-${i}.json`, JSON.stringify(list.filter((_, k) => k % n == i).map(j => [j.key, solve(m, j)])));
  } else {
    await build({ stdin: { contents: `export { PREPARED, Bench, spread } from './src/core'; export * from './src/skillinfo'; export * from './src/deck'; export { seats, passes } from './src/fits'; export { getParser } from './engine/ConditionParser'; export { buildSkillData, conditionsWithActivateCountsAsRandom } from './engine/RaceSolverBuilder'; export { EVENTS } from './src/events'; export { default as skills } from './data/skills.json'; export { default as cards } from './data/cards.json'; export { default as chars } from './data/chars.json'; export { default as courses } from './data/courses.json';`, resolveDir: '.' }, bundle: true, format: 'esm', outfile: bin, logLevel: 'error' });
    const ev = [mode, ...rest].filter(Boolean), n = Math.max(1, Math.floor(os.cpus().length * 2 / 3)), t = Date.now();
    const codes = await Promise.all(Array.from({ length: n }, (_, i) => new Promise(r => spawn(process.execPath, ['tools/order.mjs', '--work', i, n, ...ev], { stdio: 'inherit' }).on('exit', r))));
    if (codes.some(c => c)) { console.error('有程序失敗', codes); process.exit(1); }
    const got = Array.from({ length: n }, (_, i) => { const f = `node_modules/.cache/order-${i}.json`, x = JSON.parse(fs.readFileSync(f)); fs.rmSync(f); return x; }).flat(), m = await load(), old = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE)) : {}, out = {};
    // 照攻略裡的角色順序放；沒重算的場次沿用舊的
    for (const j of jobs(m, m.EVENTS, rows)) { const x = got.find(([k, y]) => k == j.key && y.name == j.name && y.look == j.look)?.[1] ?? old[j.key]?.find(y => y.name == j.name && y.look == j.look); if (x) (out[j.key] ??= []).push(x); }
    fs.writeFileSync(FILE, '{\n' + Object.entries(out).map(([k, v]) => `"${k}":[\n` + v.map(x => JSON.stringify(x)).join(',\n') + '\n]').join(',\n') + '\n}\n');
    console.log(`算好 ${got.length} 份，${((Date.now() - t) / 1000).toFixed(0)} 秒`);
  }
}
