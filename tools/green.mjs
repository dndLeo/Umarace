// 每場綠技最多的支援卡。用法：node tools/green.mjs <場次> <腳質> [張數]
import { build } from 'esbuild'; import fs from 'node:fs';
const out = `node_modules/.cache/green-${process.pid}.mjs`;
await build({ stdin: { contents: `export { PREPARED } from './src/core'; export * from './src/deck'; export { EVENTS } from './src/events'; export { default as skills } from './data/skills.json'; export { default as cards } from './data/cards.json'; export { default as courses } from './data/courses.json';`, resolveDir: '.' }, bundle: true, format: 'esm', outfile: out, logLevel: 'error' });
const { greens, greenScore, gives, startIds, EVENTS, skills, cards, courses, TYPE } = await import(`../${out}`).finally(() => fs.rmSync(out));
const [ev, st, n = 12] = process.argv.slice(2), e = EVENTS.find(x => x.id == ev), day = e.est.replace(/\/(\d)(?!\d)/g, '/0$1').replaceAll('/', '-');
const list = Object.keys(cards).map(Number).filter(c => cards[c].date < day).map(c => ({ c, g: greens([c], cards, skills, e, st, courses[e.course]), base: startIds(st, courses[e.course].distance).filter(i => gives(cards[c], i)).map(i => skills[i].name) }));
const r = JSON.parse(fs.readFileSync(`data/results/${e.course}.json`))[st], score = x => greenScore(x.g, i => r[i]?.[0] ?? 0);
for (const { c, g, base } of list.sort((a, b) => score(b) - score(a) || b.c - a.c).slice(0, +n)) console.log(`${c}${cards[c].name}${TYPE[cards[c].type]}${cards[c].rare == 2 ? 'SR' : ''}${base.length ? `【${base.join('、')}】` : ''}｜${g.map(x => x.name + (x.luck ? `(${x.luck})` : '')).join('、')}`);
