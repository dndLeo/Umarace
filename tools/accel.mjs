// 加速疊多少就夠：在衝刺起點同時發動 n×0.2 的加速，看各多快幾身。用法：node tools/accel.mjs <賽道ID> [速 力]；SEC=技能持續秒數（預設 4，2000m 的加速技多在 2.4～6 秒）
import { build } from 'esbuild'; import fs from 'node:fs';
const out = `node_modules/.cache/accel-${process.pid}.mjs`;
await build({ stdin: { contents: `export { Bench } from './src/core'; export { Region } from './engine/Region'; export { default as skills } from './data/skills.json';`, resolveDir: '.' }, bundle: true, format: 'esm', outfile: out, logLevel: 'error' });
const { Bench, Region, skills } = await import('../' + out).finally(() => fs.rmSync(out));
const [course, speed = 1850, power = 1700] = process.argv.slice(2).map(Number), NAME = { nige: '逃', senkou: '先', sasi: '差', oikomi: '追' };
for (const st of Object.keys(NAME)) {
  const b = new Bench(course, st, { speed, stamina: 1400, power, guts: 1200, wisdom: 1300 }), D = b.course.distance;
  const sec = +process.env.SEC || 4, gain = (total, late = 0) => { if (!total) return 0; const r = b.run([{ skillId: 'x', perspective: 1, rarity: 1, trigger: new Region(D * 2 / 3 + late, D * 2 / 3 + late + 10), extraCondition: () => true, effects: [{ type: 31, baseDuration: sec * 1000 / D, modifier: total }] }]); return (b.time0 - r.time) * b.perSec; };
  console.log(NAME[st], '最速', [0.2, 0.4, 0.6, 0.8, 1, 1.2].map(a => `${a}→${gain(a).toFixed(2)}`).join(' '), '｜慢 100m', [0.2, 0.4].map(a => `${a}→${gain(a, 100).toFixed(2)}`).join(' '));
}
if (process.env.LIST) for (const n of process.env.LIST.split(',')) for (const [id, s] of Object.entries(skills)) if (s.name == n) for (const a of s.alternatives) { const e = a.effects.filter(x => x.type == 31); if (e.length) console.log(n, s.cat, e.map(x => x.modifier / 1e4), a.baseDuration / 1e4 + 's', a.condition.slice(0, 110)); }
