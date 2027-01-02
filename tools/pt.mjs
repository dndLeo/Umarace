// 各劇本練完的期望總 PT → data/pt.json，每隻推薦角色照自己的卡組（滿凸）、成長率、目標賽程各跑 150～1000 場取平均（誤差約 ±25）
// 用法：node tools/pt.mjs（全部重算，約 2 分鐘）；ONLY=無人島 node tools/pt.mjs 只重算一個劇本。賽程檔放 .cache/umasim，沒有會自動抓
// 公式與數值參照 mee1080/umasim 和 BWIKI，程式自行重寫。前提：每次評價會都大好評、每回合選 PT 最多的行動
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
const KIND = { 無人島: 'island', 溫泉鄉: 'onsen', Dreams: 'dreams', 特雷森軒: 'ramen', 駿大祭: 'festival' }, N = { island: 1000, onsen: 150, dreams: 150, ramen: 150, festival: 250 };
if (isMainThread) { const SRC = 'https://raw.githubusercontent.com/mee1080/umasim/main/data/'; fs.mkdirSync('.cache/umasim', { recursive: true }); for (const f of ['race.txt', 'goal_race.txt']) if (!fs.existsSync('.cache/umasim/' + f)) { const r = await fetch(SRC + f); if (!r.ok) throw new Error(`抓不到 ${f}`); fs.writeFileSync('.cache/umasim/' + f, await r.text()); } }
const { card, goals } = await import('./pt/card.mjs');
if (!isMainThread) {
  const island = await import('./pt/island.mjs'), rest = await import('./pt/scenario.mjs');
  parentPort.on('message', j => {
    const cs = j.deck.map(i => card(i)), goal = goals[j.chara] ?? goals[1044], n = +(process.env.N || N[j.kind]); let a = 0; // 沒有指定角色的用東商變革的賽程
    for (let i = 0; i < n; i++) a += (j.kind == 'island' ? island.run(cs, j.plan, goal) : rest.run(j.kind, cs, goal, j.o)).total;
    parentPort.postMessage([j.id, Math.round(a / n)]);
  });
} else {
  await build({ stdin: { contents: `export { island } from './src/island'; export { onsen } from './src/onsen'; export { scenarioOf } from './src/deck'; export { EVENTS } from './src/events';`, resolveDir: '.' }, bundle: true, format: 'esm', outfile: 'node_modules/.cache/pt.mjs', logLevel: 'error', loader: { '.json': 'json' } });
  const m = await import('../node_modules/.cache/pt.mjs'), json = f => JSON.parse(fs.readFileSync(f, 'utf8')), cards = json('data/cards.json'), chars = json('data/chars.json'), courses = json('data/courses.json'), ids = {}, AT = ['速', '耐', '力', '根', '智', '海之家'];
  for (const c of json('.cache/gametora/character-cards.json')) ids[c.name_tw || c.name_jp] = Math.trunc(c.card_id / 100);
  const old = fs.existsSync('data/pt.json') ? json('data/pt.json') : {}, out = {}, jobs = new Map(), rows = [], no = new Set();
  for (const [k, l] of Object.entries(json('data/order.json'))) for (const x of l) {
    const name = m.scenarioOf(x.deck, cards)?.name, kind = KIND[name], key = `${k}|${x.name}|${x.look}`; if (!kind) { console.warn('沒有這個劇本的模擬：', key, name); continue; }
    if (process.env.ONLY && process.env.ONLY != name) { if (old[key]) { rows.push({ key, name, deck: x.deck }); out[key] = old[key][0]; } continue; }
    const grow = chars[`${x.name}|${x.look}`]?.grow ?? [0, 0, 0, 0, 0], c = courses[m.EVENTS.find(e => e.id == /^[a-z]+\d+/.exec(k)[0]).course], types = x.deck.map(i => AT[card(i).type]), chara = ids[x.name];
    if (!goals[chara]) no.add(x.name);
    const j = kind == 'island' ? { plan: m.island(types, grow[0]).steps.map(s => s.map(([t, l]) => [AT.indexOf(t), l])) } : { o: { grow, ...(kind == 'onsen' ? { order: m.onsen(types, c.distance).map(y => y.map(z => z[0])) } : kind == 'dreams' ? { route: (c.surface == 2 ? 'd' : '') + c.distanceType } : {}) } };
    const id = JSON.stringify([kind, x.deck, chara, j]); rows.push({ key, name, deck: x.deck, id }); jobs.set(id, { id, kind, deck: x.deck, chara, ...j }); // 同角色、同卡組只算一次
  }
  if (no.size) console.warn('沒有賽程，用暫代的：', [...no].join('、'));
  const todo = [...jobs.values()].sort((a, b) => (a.kind == 'ramen') - (b.kind == 'ramen')).reverse(), got = {};
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, os.cpus().length - 2)) }, () => new Promise((ok, fail) => {
    const w = new Worker(new URL(import.meta.url)), next = () => { const j = todo.shift(); if (j) w.postMessage(j); else { w.terminate(); ok(); } };
    w.on('message', ([k, v]) => { got[k] = v; next(); }); w.on('error', fail); next();
  })));
  for (const r of rows) out[r.key] ??= got[r.id];
  fs.writeFileSync('data/pt.json', '{\n' + rows.map(r => `${JSON.stringify(r.key)}:${JSON.stringify([out[r.key], r.deck])}`).join(',\n') + '\n}\n');
  for (const name of Object.keys(KIND)) { const v = rows.filter(r => r.name == name).map(r => out[r.key]).sort((a, b) => a - b); if (v.length) console.log(name, v.length + ' 隻', `${v[0]}～${v.at(-1)}`, '平均', Math.round(v.reduce((a, b) => a + b) / v.length)); }
}
