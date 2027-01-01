// dist/           網站版：頁面、程式、技能資料、各賽道結果分開放，選到才讀（整個資料夾一起上傳）
// dist-single/    單檔版：一個 html 帶著走，全部結果都在裡面
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const read = f => fs.readFileSync(f, 'utf8'), write = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const courses = JSON.parse(read('data/courses.json')), results = Object.fromEntries(Object.keys(courses).map(c => [c, read(`data/results/${c}.json`)]));

await build({ stdin: { contents: `export { PREPARED } from './src/core'; export * from './src/skillinfo'; export * from './src/pack'; export { EVENTS } from './src/events'; export * from './src/deck'; export { default as cards } from './data/cards.json'; export { default as skills } from './data/skills.json';`, resolveDir: '.' }, bundle: true, format: 'esm', outfile: 'node_modules/.cache/info.mjs', logLevel: 'error' });
const { PREPARED, infoOf, altsOf, skills, pack, unpack, KEYS, EVENTS, cards, pool, gaps, sources, gainOf, steady, budget, lowest, TYPE } = await import('../node_modules/.cache/info.mjs');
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
const files = { skills: JSON.stringify(infoOf(skills, PREPARED)), details: JSON.stringify(Object.fromEntries(Object.keys(PREPARED).map(id => [id, altsOf(skills[id]).map((a, i) => i || !evo[id] ? a : { ...a, evo: evo[id] })]))), ...Object.fromEntries(Object.entries(packed).map(([k, v]) => [k, JSON.stringify(v)])) };
// 攻略裡寫的技能名稱都要查得到，而且在那條賽道、那種跑法真的有身距
const table = infoOf(skills, PREPARED), wrong = [];
for (const e of EVENTS) for (const [st, q] of Object.entries(e.plan?.styles ?? {})) {
  const r = JSON.parse(results[e.course])[st], need = [...q.must.map(x => [x[0], ['gold', 'white']]), ...q.good.map(x => [x, ['gold', 'white']]), ...q.inherit.map(x => [x[0], ['inherit']]),
    ...e.plan.chars.filter(c => c.style == st).flatMap(c => [...(c.own ? [[c.own, ['unique']]] : []), ...(c.evo ?? []).map(n => [n, ['evo']])])];
  for (const [n, cats] of need) { const id = ids.find(i => table[i].name == n && cats.includes(table[i].cat)); if (!id || !r[id]) wrong.push(`${e.id} ${st} ${n}${id ? ' 沒有身距' : ' 查不到'}`); }
}
// 支援卡：PT、先點哪些、適合做因子的技能，打包時算好，頁面不用下載整份卡片資料
const decks = {}, how = {};
for (const e of EVENTS) for (const n of (e.plan?.chars ?? []).flatMap(c => c.evo ?? [])) { const id = ids.find(i => table[i].name == n && table[i].cat == 'evo'); if (evo[id]) how[n] = evo[id]; }
for (const e of EVENTS) for (const [st, q] of Object.entries(e.plan?.styles ?? {})) if (q.deck) {
  const r = JSON.parse(results[e.course])[st], row = id => r[id] && { b: r[id][0], lo: r[id][1] ?? r[id][0], hi: r[id][2] ?? r[id][0] }, gain = gainOf(table, row, e, st), id = x => x[0], stud = (q.stud ?? []).filter(x => x[1] != '替換').map(id), war = q.deck.filter(x => x[1] != '替換').map(id), all = [...q.deck, ...q.stud ?? []].map(id);
  for (const c of all) if (!cards[c]) wrong.push(`${e.id} ${st} 支援卡 ${c} 查不到`);
  if (war.length != 6 || q.stud && stud.length != 6) wrong.push(`${e.id} ${st} 卡組不是六張`);
  // 練某角色時不能帶她自己的支援卡，攻略要寫出來
  for (const [c,, why] of q.deck.filter(x => x[1] != '替換')) for (const h of e.plan.chars) if (h.style == st && h.name == cards[c]?.name && !/不能帶|本人/.test(h.why + why)) console.warn('同角色', e.id, st, h.name, '的支援卡在主推卡組裡，練她時不能帶，請在理由寫明');
  if (wrong.length) continue;
  const got = pool(war, cards, table, gain), pt = got.reduce((a, x) => a + x.pt, 0), G = gaps(got, table, gain), must = q.must.map(x => ids.find(i => table[i].name == x[0] && table[i].cat == 'white')).filter(i => i && !G.includes(i));
  const from = i => sources(i, stud, cards, table), any = i => sources(i, Object.keys(cards).map(Number), cards, table).length, best = c => pool([c], cards, table, gain).sort((a, b) => b.b - a.b).slice(0, 4).map(x => `${table[x.id].name} ${x.b.toFixed(2)}`);
  decks[e.id + st] = {
    gold: got.filter(x => table[x.id].cat == 'gold').map(x => [table[x.id].name, Math.max(0, ...skills[x.id].alternatives.flatMap(a => a.effects.filter(f => f.type == 9 && f.target == 1).map(f => f.modifier / 100)))]),
    pt: [got.length, pt, lowest(got, war, cards)], first: got.map(x => [x, steady(table, row, x.id) / x.pt]).sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => table[x[0].id].name),
    plan: [false, true].map(sharp => { const b = budget(got, G.filter(i => from(i).length), table, i => steady(table, row, i), sharp); return { ...b, take: b.take.length, factors: b.factors.map(i => table[i].name), drop: b.drop.map(i => table[i].name) }; }),
    cards: Object.fromEntries(all.map(c => [c, [cards[c].name, TYPE[cards[c].type], cards[c].rare == 2 ? 'SR' : 'SSR', cards[c].date, cards[c].v, cards[c].est ?? 0]])), give: Object.fromEntries(all.map(c => [c, best(c)])),
    factors: [...G, ...must].filter(i => from(i).length).sort((a, b) => gain(b) - gain(a)).slice(0, 12).map(i => [i, from(i).sort((a, b) => b.gold - a.gold).map(x => [x.card, x.gold])]), none: G.filter(i => !any(i)).slice(0, 4).map(i => `${table[i].name}（${gain(i).toFixed(2)}）`)
  };
}
// 台服攻略不該留日文；來源名稱與台服還沒有譯名的角色除外
for (const e of EVENTS) if (e.plan) {
  const kana = JSON.stringify({ ...e.plan, sources: 0, chars: e.plan.chars.map(c => ({ ...c, name: 0, look: 0 })) }).match(/[^"，。、]*[ぁ-んァ-ヶ][^"，。、]*/g);
  if (kana) console.warn('含日文', e.id, [...new Set(kana)].join('｜'));
}
if (wrong.length) throw new Error('攻略內容有誤：\n' + wrong.join('\n'));
const version = createHash('sha1').update(Object.values(files).join('')).digest('hex').slice(0, 8);

// 頁面只需要賽道的外觀資料
const slim = Object.fromEntries(Object.entries(courses).map(([k, { courseSetStatus, ...c }]) => [k, { ...c, courseSetStatus, straights: c.straights.slice(-1) }]));
const bundle = (source, define = {}) => build({
  entryPoints: ['src/main.ts'], bundle: true, minify: true, format: 'iife', target: 'es2021', charset: 'utf8', write: false, define, logLevel: 'error', alias: { '@source': `./src/source-${source}.ts` },
  plugins: [{ name: 'courses', setup(b) { b.onResolve({ filter: /^virtual:/ }, a => ({ path: a.path.slice(8), namespace: 'v' })); b.onLoad({ filter: /.*/, namespace: 'v' }, a => ({ contents: JSON.stringify({ courses: slim, decks, how }[a.path]), loader: 'json' })); } }]
}).then(r => r.outputFiles[0].text);
const page = (js, head = '') => read('src/index.html').replace('/*CSS*/', () => read('src/style.css')).replace('<!--JS-->', () => js).replace('</head>', () => head + '</head>');

const app = await bundle('files', { VERSION: JSON.stringify(version) }), av = createHash('sha1').update(app).digest('hex').slice(0, 8);
fs.rmSync('dist-single', { recursive: true, force: true });
fs.rmSync('dist', { recursive: true, force: true });
write('dist/index.html', page(`<script src="app.js?v=${av}"></script>`, `<link rel="preload" as="script" href="app.js?v=${av}"><link rel="preload" as="script" href="data/skills.js?v=${version}">`));
write('dist/app.js', app);
for (const [k, v] of Object.entries(files)) write(`dist/data/${k}.js`, `UMA[${JSON.stringify(k)}]=${v}`);
const inline = Object.entries(files).map(([k, v]) => `${JSON.stringify(k)}:${v}`).join(',');
write('dist-single/賽馬娘攻略.html', page(`<script>${`var UMA={${inline}};${await bundle('single')}`.replace(/<\/script/gi, '<\\/script')}</script>`));
console.log('版本', version, Object.entries({ 頁面: 'dist/index.html', 程式: 'dist/app.js', 技能: 'dist/data/skills.js', 細節: 'dist/data/details.js', 東京2400: 'dist/data/10606.js', 單檔版: 'dist-single/賽馬娘攻略.html' }).map(([n, f]) => `${n} ${(fs.statSync(f).size / 1024).toFixed(0)}KB`).join('，'));
