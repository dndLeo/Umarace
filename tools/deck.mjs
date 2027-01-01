// 每張支援卡在這場、這種腳質給哪些有用的技能。用法：node tools/deck.mjs <場次> <腳質> [卡片ID,..｜張數]，不給 ID 就列分數最高的幾張（預設 25）
import { build } from 'esbuild'; import fs from 'node:fs';
const out = `node_modules/.cache/deck-${process.pid}.mjs`;
await build({ stdin: { contents: `export { PREPARED } from './src/core'; export * from './src/skillinfo'; export * from './src/deck'; export { EVENTS } from './src/events'; export { default as skills } from './data/skills.json'; export { default as cards } from './data/cards.json';`, resolveDir: '.' }, bundle: true, format: 'esm', outfile: out, logLevel: 'error' });
const { PREPARED, infoOf, pool, EVENTS, gainOf, steady, skills, cards, TYPE } = await import(`../${out}`).finally(() => fs.rmSync(out));
const [ev, st, arg = '25'] = process.argv.slice(2), e = EVENTS.find(x => x.id == ev), s = infoOf(skills, PREPARED), r = JSON.parse(fs.readFileSync(`data/results/${e.course}.json`))[st];
const row = id => r[id] && { b: r[id][0], lo: r[id][1] ?? r[id][0], hi: r[id][2] ?? r[id][0] }, gain = gainOf(s, row, e, st), day = e.est.replace(/\/(\d)(?!\d)/g, '/0$1').replaceAll('/', '-');
const ids = /,|^\d{5}$/.test(arg) ? arg.split(',').map(Number) : Object.keys(cards).map(Number).filter(c => cards[c].date < day);
const list = ids.map(c => { const p = pool([c], cards, s, gain); return { c, p, v: p.reduce((a, x) => a + steady(s, row, x.id) * (x.sure ? 0.8 : 0.5), 0) }; }).sort((a, b) => b.v - a.v).slice(0, ids.length == arg.split(',').length ? 99 : +arg);
for (const { c, p, v } of list) console.log(`${c}${cards[c].name}${TYPE[cards[c].type]}${cards[c].rare == 2 ? 'SR' : ''} ${cards[c].date}${cards[c].est ? '預估' : ''} ${v.toFixed(1)}｜${p.slice(0, 9).map(x => (s[x.id].cat == 'gold' ? '金' : '') + s[x.id].name + (x.sure ? '★' : '') + x.b).join('、')}`);
