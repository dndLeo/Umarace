// dist/           網站版：頁面、程式、技能資料、各賽道結果分開放，選到才讀（整個資料夾一起上傳）
// dist-single/    單檔版：一個 html 帶著走，全部結果都在裡面
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { jobs } from './order.mjs';
import { curseOf } from './curse.mjs';
import { load, resultSign, staminaSign, accelSign, drainPlan } from './fresh.mjs';
const read = f => fs.readFileSync(f, 'utf8'), write = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const courses = JSON.parse(read('data/courses.json')), results = Object.fromEntries(Object.keys(courses).map(c => [c, read(`data/results/${c}.json`)]));

await build({ stdin: { contents: `export { PREPARED, Bench, SKILLS } from './src/core'; export { CURSERS } from './src/events/curse'; export * from './src/skillinfo'; export * from './src/title'; export * from './src/pack'; export { EVENTS } from './src/events'; export * from './src/deck'; export { seats, passes, reachable, rankRange } from './src/fits'; export { default as cards } from './data/cards.json'; export { default as chars } from './data/chars.json'; export { default as skills } from './data/skills.json';`, resolveDir: '.' }, bundle: true, format: 'esm', outfile: 'node_modules/.cache/info.mjs', logLevel: 'error' });
const info = await import('../node_modules/.cache/info.mjs'), { PREPARED, infoOf, titleOf, altsOf, skills, pack, unpack, KEYS, EVENTS, cards, chars, pool, settleWar, settleStud, wants, gaps, sources, gainOf, isoDay, tiers, OFF, TYPE, usable, greens, scenarioOf, gives, startIds, reachable, PLAN } = info;
const ids = Object.keys(PREPARED), packed = {};
for (const [c, text] of Object.entries(results)) {
  const r = JSON.parse(text); packed[c] = pack(r, ids);
  // 壓完再解開比對，確定一個數字都沒少
  for (const st of KEYS) {
    const back = Object.fromEntries(unpack(packed[c], st, ids)), a = Object.entries(r[st]).filter(([, v]) => v.slice(0, 3).some(x => x));
    if (a.length != Object.keys(back).length || a.some(([id, v]) => !back[id] || back[id].b != v[0] || back[id].lo != (v[1] ?? v[0]) || back[id].hi != (v[2] ?? v[0]) || (back[id].x ?? 0) != (v[3] ?? 0))) throw new Error(`壓縮前後不一致：${c} ${st}`);
  }
}
const evo = JSON.parse(read('data/evo.json'));
// 固有是哪匹馬自帶的（tools/gametora.py chars 產生）
const owners = JSON.parse(fs.readFileSync('data/owners.json', 'utf8')), info0 = infoOf(skills, PREPARED); for (const i in info0) if (owners[i]) info0[i].who = owners[i];
const files = { skills: JSON.stringify(info0), details: JSON.stringify(Object.fromEntries(Object.keys(PREPARED).map(id => [id, altsOf(skills[id]).map((a, i) => i || !evo[id] ? a : { ...a, evo: evo[id] })]))), ...Object.fromEntries(Object.entries(packed).map(([k, v]) => [k, JSON.stringify(v)])) };
// 技能配置推薦頁：角色、支援卡、沒有身距的技能名稱；試算程式包成一段文字，頁面用 Worker 開
const odds = await build({ entryPoints: ['src/odds.ts'], bundle: true, minify: true, format: 'iife', target: 'es2021', charset: 'utf8', write: false, logLevel: 'error' }).then(r => r.outputFiles[0].text); files.odds = JSON.stringify(odds);
const roster = JSON.parse(read('data/roster.json')), thumbs = new Set(fs.readdirSync('data/thumbs').map(f => f.replace('.webp', '')));
{ const lack = Object.keys(chars).filter(k => !roster[k]); if (lack.length) console.warn('技能配置推薦缺角色，請跑 tools/roster.py 和 tools/thumbs.py', lack.join('、')); }
// 回復技和加耐力的技能，身距表算不出來，技能配置推薦頁會照體力算：place＝看得到的場地條件（任何一條路都成立才算數）
const tanks = Object.fromEntries(Object.entries(skills).filter(([, s]) => s.alternatives.some(a => a.effects.some(e => (e.type == 9 || e.type == 2) && e.target == 1 && e.modifier > 0))).map(([i, s]) => {
  const raw = s.raw ?? s.alternatives.map(a => [a.precondition, a.condition]), own = infoOf({ [i]: { ...s, raw } }, { [i]: PREPARED[i] ?? { rival: false, premise: false, debuff: false } })[i];
  return [i, { ...(PREPARED[i] ? {} : { info: { ...own, eff: 'heal', ...(owners[i] ? { who: owners[i] } : {}) } }), place: raw.flatMap(([, c]) => c.split('@').map(x => x.split('&').flatMap(t => { const m = /^(distance_type|running_style|ground_type|track_id|course_distance|rotation|is_basis_distance)(==|!=|>=|<=|>|<)(\d+)$/.exec(t); return m ? [[m[1], m[2], +m[3]]] : []; }))) }];
}));
const planner = pic => JSON.stringify({ tanks, unlock: Object.fromEntries(Object.entries(skills).map(([i, s]) => [i, [...new Set([...JSON.stringify(s.raw ?? '').matchAll(/is_used_skill_id==(\d+)/g)].map(m => m[1]))]]).filter(x => x[1].length)),
  roster: Object.fromEntries(Object.entries(roster).filter(([k]) => chars[k]).map(([k, v]) => [k, { ...v, kit: chars[k].own, evo: chars[k].evo }])), cards,
  names: Object.fromEntries(Object.entries(skills).filter(([, s]) => ['white', 'gold'].includes(s.cat)).map(([i, s]) => [i, { name: s.name, cat: s.cat, sp: s.sp }])), pics: Object.fromEntries([...thumbs].map(i => [i, pic(i)]))
});
// 攻略裡寫的技能名稱都要查得到，而且在那條賽道、那種跑法真的有身距
const table = infoOf(skills, PREPARED), wrong = [];
for (const e of EVENTS) for (const [st, q] of Object.entries(e.plan?.styles ?? {})) {
  const r = JSON.parse(results[e.course])[st], need = [...q.must.map(x => [x[0], ['gold', 'white']]), ...q.good.map(x => [x, ['gold', 'white']]), ...q.inherit.map(x => [x[0], ['inherit']]),
    ...e.plan.chars.filter(c => c.style == st).flatMap(c => [...(c.own ? [[c.own, ['unique']]] : []), ...(c.evo ?? []).map(n => [n, ['evo']])])];
  for (const [n, cats] of need) { const id = ids.find(i => table[i].name == n && cats.includes(table[i].cat)); if (!id || !r[id]) wrong.push(`${e.id} ${st} ${n}${id ? ' 沒有身距' : ' 查不到'}`); }
}
// 「別拿的技能」只列這種腳質用得到的：跑法條件或名次對不上，就該寫成 [腳質, 文字]
for (const e of EVENTS) for (const t of e.plan?.trap ?? []) {
  const [on, text] = typeof t == 'string' ? [KEYS, t] : t, head = text.match(/<b>(.*?)<\/b>/)?.[1] ?? '';
  // 「正面突破」裡也有「突破」，只認最長的名稱
  const hit = ids.filter(id => head.includes(table[id].name)), named = hit.filter(id => !hit.some(x => table[x].name != table[id].name && table[x].name.includes(table[id].name)));
  for (const id of named) for (const st of on) {
    const k = ['', 'nige', 'senkou', 'sasi', 'oikomi'].indexOf(st), runs = skills[id].alternatives.some(a => a.condition.split('@').some(c => { const m = c.match(/running_style==(\d)/); return !m || +m[1] == k; }));
    if (!runs || !reachable(table[id], e, st)) wrong.push(`${e.id} 別拿的技能「${table[id].name}」${st} 本來就用不到，不該顯示`);
  }
}
// 支援卡：PT、先點哪些、適合做因子的技能，打包時算好，頁面不用下載整份卡片資料
const decks = {}, greenCards = {};
// 頁面只提醒有金技、而且選的那邊在這場用得到的二選一
const pickText = (picks, c, good) => {
  const gold = i => skills[i].cat == 'gold', mine = picks.filter(p => p.card == c), two = mine.filter(p => [...p.take, ...p.drop].some(gold) && p.take.some(good)), name = a => `「${a.map(i => skills[i].name).join('」「')}」`;
  // 不用選就有的金技也要寫，不然會像整張卡只有一個金技
  const sure = cards[c].event.map(String).filter(i => skills[i] && gold(i) && good(i) && !mine.some(p => [...p.take, ...p.drop].includes(i)));
  return two.map((p, k) => `${!k && sure.length ? `${name(sure)}固定有，二選一` : ''}選${name(p.take)}`);
};
// 一隻馬的支援卡清單：她自己的六張。攻略的「替換」不列，只給 tools/order.mjs 換掉本人的卡時用
const cardsOf = (x, e, st, l) => {
  const q = e.plan.styles[st].deck, good = i => l.gain(i) > 0 || Object.values(l.W).includes(skills[i].name);
  const item = (c, use, from, picks) => [c, use, cards[c].name, TYPE[cards[c].type], cards[c].rare == 2 ? 'SR' : 'SSR', greens([c], from, skills, e, st, courses[e.course]).length, pickText(picks, c, good), cards[c].date, cards[c].est ?? 0];
  const main = x.deck.map(c => item(c, q.find(y => y[0] == c && y[1] != '替換')?.[1] ?? '換上', l.mine, l.war1.picks));
  const rank = ['必備', '優先', '換上', '自由'];
  return main.sort((a, b) => rank.indexOf(a[1]) - rank.indexOf(b[1]));
};
for (const e of EVENTS) for (const [st, q] of Object.entries(e.plan?.styles ?? {})) if (q.deck) {
  const r = JSON.parse(results[e.course])[st], row = id => r[id] && { b: r[id][0], lo: r[id][1] ?? r[id][0], hi: r[id][2] ?? r[id][0] }, gain = gainOf(table, row, e, st), id = x => x[0], stud = (q.stud ?? []).filter(x => x[1] != '替換').map(id), war = q.deck.filter(x => x[1] != '替換').map(id), all = [...q.deck, ...q.stud ?? []].map(id);
  for (const c of all) if (!cards[c]) wrong.push(`${e.id} ${st} 支援卡 ${c} 查不到`);
  if (war.length != 6 || q.stud && stud.length != 6) wrong.push(`${e.id} ${st} 卡組不是六張`);
  // 練某角色時不能帶她自己的支援卡，攻略要寫出來
  for (const [c,, why] of q.deck.filter(x => x[1] != '替換')) for (const h of e.plan.chars) if (h.style == st && h.name == cards[c]?.name && !/不能帶|本人/.test(h.why + why)) console.warn('同角色', e.id, st, h.name, '的支援卡在主推卡組裡，練她時不能帶，請在理由寫明');
  for (const [c,,, w] of [...q.deck, ...q.stud ?? []]) if (w && !cards[c]?.pick?.flat(2).some(n => skills[n].name == w)) wrong.push(`${e.id} ${st} ${c} 指定的「${w}」不是二選一的技能`);
  if (wrong.length) continue;
  // 二選一的事件先決定選哪邊，後面都用選完的卡片資料；替換卡各自單獨決定
  const W = wants(q.deck), war1 = settleWar(war, cards, table, gain, W), mine = war1.cards, solo = Object.fromEntries(all.map(c => [c, war.includes(c) ? war1 : settleWar([c], cards, table, gain, W)])), own = c => (solo[c]?.cards ?? cards)[c];
  const got = pool(war, mine, table, gain), pt = got.reduce((a, x) => a + x.pt, 0), G = gaps(got, table, gain), must = q.must.map(x => ids.find(i => table[i].name == x[0] && table[i].cat == 'white')).filter(i => i && !G.includes(i));
  const aim = [...G, ...must], WS = wants(q.stud), stud1 = settleStud(stud, cards, table, aim, gain, WS), studOf = c => stud.includes(c) ? stud1 : settleStud([c], cards, table, aim, gain, WS);
  const choose = (list, of, good) => Object.fromEntries(list.map(([c]) => [c, pickText(of(c).picks, c, good)]).filter(x => x[1].length));
  const from = i => sources(i, stud, stud1.cards, table), any = i => sources(i, Object.keys(cards).map(Number), cards, table).length;
  const green = c => greens([c], { [c]: own(c) }, skills, e, st, courses[e.course]).map(x => [x.name, x.luck]);
  greenCards[e.id + st] = { more: all.filter((c, k) => all.indexOf(c) == k), own };
  decks[e.id + st] = {
    green: { cards: Object.fromEntries(all.map(c => [c, green(c)])) },
    cards: Object.fromEntries(all.map(c => [c, [cards[c].name, TYPE[cards[c].type], cards[c].rare == 2 ? 'SR' : 'SSR', cards[c].date, cards[c].v, cards[c].est ?? 0]])), choose: choose(q.stud ?? [], studOf, i => aim.some(g => g.slice(0, 5) == i.slice(0, 5))),
    factors: [...G, ...must].filter(i => from(i).length).sort((a, b) => gain(b) - gain(a)).map(i => [i, from(i).sort((a, b) => b.gold - a.gold).map(x => [x.card, x.gold])]), none: G.filter(i => !any(i)).slice(0, 4).map(i => `${table[i].name}（${gain(i).toFixed(2)}）`)
  };
}
// 每個角色的技能順序是 tools/order.mjs 先算好的；攻略或身距改過就提醒重算
// 加速度：有幾種觸發條件取最高的
const r3 = v => Math.round(v * 1000) / 1000, accel = i => r3(Math.max(...skills[i].alternatives.map(a => a.effects.reduce((v, y) => v + (y.type == 31 && y.target == 1 ? y.modifier / 1e4 : 0), 0))));
const order = {}, saved = JSON.parse(read('data/order.json')), expect = JSON.parse(read('data/pt.json')), old = new Set(), lists = {};
if (!wrong.length) for (const j of jobs({ ...info, table }, EVENTS, e => JSON.parse(results[e.course]))) {
  const x = saved[j.key]?.find(y => y.name == j.name && y.look == j.look), n = i => (table[i] ?? skills[i]).name; // 進化前是純回復的金技不在 table
  if (!x) { wrong.push(`${j.key} ${j.name} 沒有技能順序，先跑 node tools/order.mjs ${j.key.match(/^[a-z]+\d+/)[0]}`); continue; }
  // 換過卡、或點的耗體力技和其他馬不一樣，耐力要另外算
  { const c = EVENTS.find(e => j.key.startsWith(e.id)).plan.chars.find(c => c.style == j.st && c.name == x.name && c.look == x.look); if (c && !!c.need != drainPlan(saved[j.key]).own.includes(x)) console.warn(c.need ? '耐力和其他馬一樣卻寫了 need，請跑 WRITE=1 node tools/stamina.mjs' : '耐力要另外算但沒有 need，請跑 WRITE=1 node tools/stamina.mjs', j.key, x.name); }
  if (x.sign != j.sign) old.add(j.key.match(/^[a-z]+\d+/)[0]);
  // 終盤的加速度：tools/order.mjs 照這條賽道的發動位置算好的，序盤、中盤的沒有
  const late = i => x.late?.[i] ?? 0;
  const kit = chars[`${j.name}|${j.look}`] ?? { own: [], evo: {} }, turned = Object.fromEntries(x.evo.filter(y => !y[3]).map(y => [y[1], y[0]])), pink = Object.fromEntries(x.evo.filter(y => y[3]).map(y => [y[1], y[0]]));
  const { l: fitL, list: shopL } = j.fit(x.deck); (lists[j.key] ??= []).push(fitL);
  // 全點完要多少 PT：卡片技能（和自帶重複的算在自帶）、自帶技能；精髓和繼承固有用 PLAN.fixed。卡片技能照各自的靈感等級打折（事件給的級數＋跳一次靈感就點掉），不用排順序的平均 75%；自帶技能一律照 Lv3（七折）
  const once = Object.fromEntries(fitL.got.flatMap(g => tiers(g, x.deck, fitL.mine, table).map(y => [y.id, y.cost]))), sumOf = k => { const l = shopL.filter(w => w.k == k); return [l.length, Math.round(l.reduce((v, w) => v + w.t.reduce((a, y) => a + (k ? (skills[y.id].sp || 200) * OFF[0] : once[y.id]), 0), 0))]; }, mineK = new Set(shopL.filter(w => w.k == '自帶').map(w => w.t[0].id.slice(0, 5))), cardOnly = fitL.got.filter(g => !mineK.has(g.id.slice(0, 5)));
  const pt = [...sumOf(''), ...sumOf('自帶'), cardOnly.reduce((v, g) => v + g.pt, 0)];
  // 加速技先點：CP 值不到中位數一半就不算值得
  const isAcc = i => ['accel', 'both'].includes(table[turned[i] ?? i]?.eff), cps = x.take.map(t => t[2] / t[1]).sort((a, b) => a - b), mid = cps[cps.length >> 1], isFast = t => isAcc(t[0]) && t[2] / t[1] >= mid / 2;
  const scen = scenarioOf(x.deck, cards), ex = expect[`${j.key}|${x.name}|${x.look}`]; if (scen && ex?.[1].join() != x.deck.join()) console.warn('期望 PT 過期，請跑 node tools/pt.mjs', j.key, x.name);
  // 自帶但算不出身距的（回復等）另外列
  const ser = i => String(i).slice(0, 5), known = new Set(j.list.map(w => ser(w.t[0].id))), plain = kit.own.filter(i => !known.has(ser(i)) && !(skills[i].cat == 'white' && kit.own.some(y => y != i && ser(y) == ser(i) && skills[y].cat == 'gold'))).map(i => skills[i].name);
  const fast = x.take.filter(isFast), rest = x.take.filter(t => !isFast(t));
  // 卡片給的速度金技一定要列：PT 花完沒買到的照 CP 值插進速度技，超出的 PT 一樣從最後面扣；疊上去不會變快的不列
  // 卡片、自帶、因子的速度技全部都列：PT 花完沒買到的，疊上去只要大於 0，就照 CP 值插進去（繼承固有不插）
  const more = x.drop.filter(([i,, k, up]) => k != '繼承' && !isAcc(i) && up > 0).map(([i,, k, up, cost]) => [i, cost, up, k]).sort((a, b) => b[2] / b[1] - a[2] / a[1]);
  for (const t of more) { const at = rest.findLastIndex(y => y[2] / y[1] >= t[2] / t[1]); rest.splice(at + 1, 0, t); }
  // PT 花完後沒買到、但疊上去還能多 0.2 身以上的加速技也列進「加速度技能」
  const add = x.drop.flatMap(([i,, k]) => { const w = x.weak.find(y => y[0] == i), c = x.cp?.find(y => y[0] == i); return !isAcc(i) ? [] : w ? [[i, w[3], w[2], k]] : c ? [[i, Math.round(skills[i].sp * PLAN.factor), c[1], k]] : []; }).filter(t => t[2] >= 0.2).sort((a, b) => b[2] / b[1] - a[2] / a[1]), added = new Set([...add, ...more].map(t => t[0]));
  // 「不用點」只放疊上去收益是 0 的；降速技拖慢的是對手、自己算出來一定是 0，另外列；繼承固有沒買到的不列
  const spare = x.drop.filter(([i,, k, up]) => !added.has(i) && k != '繼承' && isAcc(i) && up > 0).map(([i,, k, up, cost]) => [i, cost, up, k]), none0 = x.drop.filter(([i,, k, up]) => !added.has(i) && k != '繼承' && !(up > 0)), slows = ([i]) => skills[i].alternatives.some(a => a.effects.some(y => y.target != 1 && y.modifier < 0));
  const tag = (i, k) => { const p = turned[i] && turned[i] != i ? turned[i] : pink[i]; return k == '繼承' ? titleOf({ name: n(i), who: owners[i] }, k) : (p ? `${skills[p].name}（${n(i)}進化）` : n(i)) + (k ? `（${k}）` : ''); }, show = ([i,,, k]) => tag(i, k);
  // 速度技寫進化前的名稱，玩家在卡片上看到的就是這個
  const plainTag = (i, k) => k == '繼承' ? tag(i, k) : n(i) + (k ? `（${k}）` : ''), slow = t => { if (x.opens?.includes(t[0])) return [`${n(t[0])}（${t[3]}，固有、進化技要先發動它）`, table[t[0]] ? Math.round(solo(t) * 100) / 100 : t[2]]; if (!table[t[0]]) return [plainTag(t[0], t[3]), t[2]]; const v = ours[t[0]]?.[0] || solo(t), one = /◎$/.test(n(t[0])) ? ours[info.base(t[0], table)]?.[0] ?? 0 : 0; return [plainTag(t[0], t[3]), Math.round((v - one) * 100) / 100]; }; // ◎ 只寫比○多的部分
  const now = i => turned[i] ?? pink[i] ?? i;
  // 白技、金技分開列：試算時一步點到金技的，前面補上要先點的白技（加速那組裡，白技沒有加速就不列，只寫進化後的粉技）
  const split = l => l.flatMap(t => { const w = skills[t[0]].cat == 'gold' || /◎$/.test(n(t[0])) ? info.base(t[0], table) : t[0]; return w == t[0] || x.take.some(y => y[0] == w) ? [t] : [[w, 0, 0, t[3]], t]; });
  // 單獨帶這招平均快幾身，和身距表同一個數字；進化的用粉技
  const ours = JSON.parse(results[j.course])[j.st], solo = t => ours[now(t[0])]?.[0] ?? 0;
  // 只有加速、沒有提速的技能，就算 CP 值低、排在後面才買，也列在「加速度技能」
  const pure = t => table[turned[t[0]] ?? t[0]]?.eff == 'accel';
  // 加速度技能：自帶 → 推薦加速選中的 → 金技 → 白技（含繼承固有）；同一組裡照加速度由大到小，一樣大的照單獨快幾身
  const serOf = t => skills[t[0]].cat == 'inherit' ? t[0] : ser(t[0]), fastAll = split([...fast, ...add, ...spare, ...rest.filter(pure)]).filter(t => accel(now(t[0])));
  // 自帶的進化技列了，同系列自帶的前一階白技就不列（點到金技後會被取代，加速度不能相加）；卡片、因子給的白技照列
  const evolved = new Set(fastAll.filter(t => t[3] == '自帶' && now(t[0]) != t[0]).map(serOf)), fastList = fastAll.filter(t => t[3] != '自帶' || now(t[0]) != t[0] || !evolved.has(serOf(t)));
  const part = t => t[3] == '自帶' ? 0 : picked.includes(serOf(t)) ? 1 : skills[t[0]].cat == 'gold' ? 2 : 3;
  const sortFast = () => fastList.sort((a, b) => part(a) - part(b) || accel(now(b[0])) - accel(now(a[0])) || solo(b) - solo(a));
  // 速度技能：金技在前、白技（含繼承固有）在後，同一組裡照頁面寫的馬身由多到少，一樣多的照 CP 值（疊上去多幾身 ÷ PT）；一步點到金技的，白技沿用同一個 CP 值
  const isG = t => skills[t[0]].cat == 'gold', speed = rest.filter(t => !pure(t)).flatMap(t => split([t]).map(y => [y[0], y[1], y[2], y[3], t[2] / t[1]])).sort((a, b) => b[4] - a[4]);
  // 推薦加速：固有 > 自帶 > CP 值高的，湊到攻略的建議量（accel）。同系列只算最高階；只算終盤的加速度
  const picked = [], groups = {}; for (const t of [...fast, ...add]) { const g = groups[serOf(t)] ??= { key: serOf(t), cost: 0, up: 0, v: 0 }; g.cost += t[1]; g.up += t[2]; g.own ||= t[3] == '自帶'; if (late(now(t[0])) > g.v) { g.v = late(now(t[0])); g.name = skills[now(t[0])].name; } }
  // 開跑搶位：這隻馬換完卡的六張加自帶技能，綠技湊 3 個還差幾個（看運氣的不算）
  const ev = EVENTS.find(e => j.key.startsWith(e.id)), C = courses[j.course], P = greenCards[j.key], six = j.fit(x.deck).l.mine, greenOf = (list, from) => greens(list, from, skills, ev, j.st, C), mineG = greenOf(['me'], { me: { event: kit.own, hint: [] } }), lack = (l, has) => l.filter(y => !has.some(z => ser(z.id) == ser(y.id))), deckG = lack(greenOf(x.deck, six), mineG.filter(y => !y.luck)), ownG = lack(mineG, deckG), haveG = [...ownG, ...deckG], need = Math.max(0, 3 - haveG.filter(y => !y.luck).length);
  const pair = l => l.map(y => [y.name, y.luck]), who = c => `${cards[c].name}（${TYPE[cards[c].type]}）`, want = startIds(j.st, C.distance), hasOwn = i => kit.own.some(y => ser(y) == ser(i));
  const start = { own: pair(ownG), deck: pair(deckG), need, get: want.map(i => [skills[i].name.replace(/[○◎]$/, ''), hasOwn(i), x.deck.filter(c => gives(six[c], i)).map(who), P.more.filter(c => !x.deck.includes(c) && cards[c].name != j.name && gives(P.own(c), i)).map(who)]) };
  const goal = ev.plan.accel, nums = goal.match(/[\d.]+/g).map(Number), lo = Math.min(...nums), hi = nums.length > 1 ? Math.max(...nums) : Infinity, mine = r3(j.own.reduce((v, i) => v + late(i), 0));
  const line = Object.values(groups).filter(g => g.v).sort((a, b) => !!b.own - !!a.own || b.up / b.cost - a.up / a.cost), best = []; let got = mine;
  const take = g => { picked.push(g.key); best.push(`${g.name.replace(/（.*）/, '')}${g.own ? '（自帶）' : ''} ${g.v}`); got = r3(got + g.v); };
  for (const g of line) if (hi == Infinity ? got < lo : r3(got + g.v) <= hi) take(g); else g.skip = true;
  if (got < lo) { const g = line.find(g => g.skip); if (g) take(g); }
  sortFast();
  (order[j.key] ??= []).push({ pt, ...(ex && scen ? { expect: ex[0] } : {}), cards: cardsOf(x, ev, j.st, j.fit(x.deck).l), start, best: [got, mine ? [`固有 ${mine}`, ...best] : best], accel: mine, name: x.name, look: x.look, grow: kit.grow?.[0] ?? 0, evo: x.evo.map(([i, o, up, s, rest]) => [skills[i].name, skills[o].name, up, s, rest.map(y => skills[y].name), (s ? scen.evo.find(y => y[0] == i)[2] : evo[i]) ?? '']),
    scen: scen ? [scen.name, scen.max, scen.limit] : null, plain, fast: fastList.map(t => [show(t), accel(now(t[0]))]), speed: [speed.filter(isG), speed.filter(t => !isG(t))].map(l => l.map(slow).sort((a, b) => b[1] - a[1])), debuff: none0.filter(slows).map(([i,, k]) => plainTag(i, k)), skip: none0.filter(y => !slows(y)).map(([i, w, k]) => (isAcc(i) ? tag : plainTag)(i, k) + (w ? '（點到前一階就好）' : '')), deck: x.deck.map(c => [c, cards[c].name, TYPE[cards[c].type], x.swap.some(w => w.in == c)]), swap: x.swap.map(w => ({ out: cards[w.out].name, in: cards[w.in].name, day: cards[w.in].date, est: cards[w.in].est ?? 0, up: w.up, own: w.own, more: w.more.map(n), less: w.less.map(n) })) });
}
// 好用的技能＝三個來源的總和：每隻推薦角色實際用的六張（換過卡的照換完的）、種馬卡、攻略點名的（good、must，must 在頁面標「優先」）。替換卡不算。○和◎都列
for (const [key, l] of Object.entries(lists)) {
  const e = EVENTS.find(e => key.startsWith(e.id)), ser = i => String(i).slice(0, 5), all = new Set(l.flatMap(x => usable(x.war, x.mine, x.stud, x.stud1.cards, table, x.gain).map(y => y[0])));
  for (const n of e.plan.styles[key.slice(e.id.length)].good) { const i = ids.find(i => table[i].name == n && ['white', 'gold'].includes(table[i].cat)); all.add(i); }
  for (const i of [...all]) if (/◎$/.test(table[i].name)) for (const y of ids) if (ser(y) == ser(i) && /○$/.test(table[y].name)) all.add(y);
  decks[key].all = [...all];
}
// 因子：加速技照原本的身距順序、不排 CP；其他照 CP 值（疊上去多幾身 ÷ 因子的花費）由高到低，取這種腳質所有推薦角色的平均
// 每隻推薦角色都自帶的不用再拿因子，不列
for (const [key, d] of Object.entries(decks)) { const all = d.factors.filter(([i]) => !saved[key]?.length || saved[key].some(x => x.cp?.some(y => y[0] == i))).map(([i, f]) => {
  const v = (saved[key] ?? []).flatMap(x => (x.cp ?? []).filter(y => y[0] == i).map(y => y[1])), up = v.reduce((a, x) => a + x, 0) / (v.length || 1);
  return [i, f, Math.round(up * 100) / 100, Math.round(up / (skills[i].sp * PLAN.factor) * 1e4) / 100, accel(i)];
}), fast = x => ['accel', 'both'].includes(table[x[0]].eff); d.factors = [...all.filter(fast).slice(0, 6), ...all.filter(x => !fast(x)).sort((a, b) => b[3] - a[3]).slice(0, 10)]; }
// 攻略寫要拿、每個角色的試算卻都不用點，多半是文字沒跟著改
for (const e of EVENTS) for (const [st, q] of Object.entries(e.plan?.styles ?? {})) for (const [n, why] of q.must) if (order[e.id + st]?.every(x => x.skip.some(k => k.split('（')[0] == n)) && !/有剩 PT|不急|就不用/.test(why)) console.warn('推薦技能試算後不用點', e.id, st, n);
// 推薦角色的頭像：網站版分開放，單檔版直接塞進去
const icons = JSON.parse(read('data/icons.json'));
for (const e of EVENTS) for (const c of e.plan?.chars ?? []) if (!icons[`${c.name}|${c.look}`]) console.warn('沒有頭像，請跑 tools/icons.py', e.id, c.name, c.look);
// 咒馬：禁止降速技的場次不列
const curses = Object.fromEntries(EVENTS.filter(e => e.plan && !e.plan.noDebuff).map(e => [e.id, curseOf(info, e, JSON.parse(results[e.course]), courses[e.course])]));
for (const k of new Set(Object.values(curses).flat().map(c => `${c.name}|${c.look}`))) if (!icons[k]) console.warn('沒有頭像，請跑 tools/icons.py', k);
const used = [...new Set([...Object.values(curses).flat().flatMap(x => x.deck.map(y => y[0])), ...Object.values(decks).flatMap(d => Object.keys(d.cards).map(Number)), ...Object.values(order).flat().flatMap(x => x.deck.map(y => y[0]))])].sort(), blank = used.filter(c => !icons[c]);
write('node_modules/.cache/cards-used.json', JSON.stringify(used));
if (blank.length) console.warn('沒有卡圖，請跑 tools/icons.py 再打包', blank.join(' '));
if (old.size) console.warn('技能順序過期，請跑 node tools/order.mjs', [...old].join(' '));
// 改過程式、技能、卡組或能力值之後，還沒重算的數字
{
  const f = load(), late = (kind, list, sign) => list.filter(x => f[kind][x] != sign(x)), E = EVENTS.filter(e => e.plan), of = i => E.find(e => e.id == i), ids = E.map(e => e.id);
  const r = late('results', Object.keys(courses), resultSign), s = late('stamina', ids, i => staminaSign(of(i), saved)), a = late('accel', ids, i => accelSign(of(i)));
  if (r.length) console.warn('身距過期，請跑 npm run precompute', r.length == Object.keys(courses).length ? '（全部）' : `（ONLY=${r.join()}）`);
  if (s.length) console.warn('耐力過期，請跑 WRITE=1 node tools/stamina.mjs', s.join(' '));
  if (a.length) console.warn('加速合計表過期，請跑 WRITE=1 node tools/accel.mjs', a.join(' '));
}
// 台服攻略不該留日文；來源名稱與台服還沒有譯名的角色除外
for (const e of EVENTS) if (e.plan) {
  const kana = JSON.stringify({ ...e.plan, sources: 0, chars: e.plan.chars.map(c => ({ ...c, name: 0, look: 0 })) }).match(/[^"，。、]*[ぁ-んァ-ヶ][^"，。、]*/g);
  if (kana) console.warn('含日文', e.id, [...new Set(kana)].join('｜'));
}
if (wrong.length) throw new Error('攻略內容有誤：\n' + wrong.join('\n'));
files.planner = planner(i => `thumbs/${i}.webp`);
const version = createHash('sha1').update(Object.values(files).join('')).digest('hex').slice(0, 8);

// 頁面只需要賽道的外觀資料
const slim = Object.fromEntries(Object.entries(courses).map(([k, { courseSetStatus, ...c }]) => [k, { ...c, courseSetStatus, straights: c.straights.slice(-1) }]));
const bundle = (source, icon, define = {}) => build({
  entryPoints: ['src/main.ts'], bundle: true, minify: true, format: 'iife', target: 'es2021', charset: 'utf8', write: false, define, logLevel: 'error', alias: { '@source': `./src/source-${source}.ts` },
  plugins: [{ name: 'courses', setup(b) { b.onResolve({ filter: /^virtual:/ }, a => ({ path: a.path.slice(8), namespace: 'v' })); b.onLoad({ filter: /.*/, namespace: 'v' }, a => ({ contents: JSON.stringify({ courses: slim, decks, order, curses, icons: Object.fromEntries(Object.entries(icons).map(([k, i]) => [k, icon(i)])) }[a.path]), loader: 'json' })); } }]
}).then(r => r.outputFiles[0].text);
const page = (js, head = '') => read('src/index.html').replace('/*CSS*/', () => read('src/style.css')).replace('<!--JS-->', () => js).replace('</head>', () => head + '</head>');

const app = await bundle('files', i => `icons/${i}.webp`, { VERSION: JSON.stringify(version) }), av = createHash('sha1').update(app).digest('hex').slice(0, 8);
fs.rmSync('dist-single', { recursive: true, force: true });
fs.rmSync('dist', { recursive: true, force: true });
write('dist/index.html', page(`<script src="app.js?v=${av}"></script>`, `<link rel="preload" as="script" href="app.js?v=${av}"><link rel="preload" as="script" href="data/skills.js?v=${version}">`));
write('dist/app.js', app); fs.cpSync('data/icons', 'dist/icons', { recursive: true }); fs.cpSync('data/thumbs', 'dist/thumbs', { recursive: true });
for (const [k, v] of Object.entries(files)) write(`dist/data/${k}.js`, `UMA[${JSON.stringify(k)}]=${v}`);
files.planner = planner(i => `data:image/webp;base64,${fs.readFileSync(`data/thumbs/${i}.webp`, 'base64')}`);
const inline = Object.entries(files).map(([k, v]) => `${JSON.stringify(k)}:${v}`).join(',');
write('dist-single/賽馬娘攻略.html', page(`<script>${`var UMA={${inline}};${await bundle('single', i => `data:image/webp;base64,${fs.readFileSync(`data/icons/${i}.webp`, 'base64')}`)}`.replace(/<\/script/gi, '<\\/script')}</script>`));
console.log('版本', version, Object.entries({ 頁面: 'dist/index.html', 程式: 'dist/app.js', 技能: 'dist/data/skills.js', 細節: 'dist/data/details.js', 東京2400: 'dist/data/10606.js', 單檔版: 'dist-single/賽馬娘攻略.html' }).map(([n, f]) => `${n} ${(fs.statSync(f).size / 1024).toFixed(0)}KB`).join('，'));
