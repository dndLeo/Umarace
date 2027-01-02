// 加速合計表：在衝刺起點同時發動 n×0.2 的加速，看各多快幾身。能力值、場地讀攻略的
// 用法：node tools/accel.mjs <場次> 只印；WRITE=1 直接寫進攻略的 accels。還沒有攻略時：node tools/accel.mjs <賽道ID> [速 力]
// 加速技持續秒數：1600m 以下 2 秒、以上 4 秒（2000m 的加速技多在 2.4～6 秒），SEC= 可改
import { build } from 'esbuild'; import fs from 'node:fs'; import { statsOf, accelSign, save, editEvent, swapOnce } from './fresh.mjs';
const out = `node_modules/.cache/accel-${process.pid}.mjs`;
await build({ stdin: { contents: `export { Bench } from './src/core'; export { Region } from './engine/Region'; export { EVENTS } from './src/events'; export { default as skills } from './data/skills.json';`, resolveDir: '.' }, bundle: true, format: 'esm', outfile: out, logLevel: 'error' });
const { Bench, Region, EVENTS, skills } = await import('../' + out).finally(() => fs.rmSync(out));
const [who, speed = 1850, power = 1700] = process.argv.slice(2), e = EVENTS.find(x => x.id == who), NAME = { nige: '逃', senkou: '先', sasi: '差', oikomi: '追' }, STEPS = [0.2, 0.4, 0.6, 0.8, 1, 1.2], table = {};
for (const st of Object.keys(NAME)) {
  const b = new Bench(e?.course ?? +who, st, { ...(e ? statsOf(e, st) : { speed: +speed, power: +power, guts: 1200, wisdom: 1300 }), stamina: 1400 }, e?.ground || 1), D = b.course.distance;
  const sec = +process.env.SEC || (D <= 1600 ? 2 : 4), gain = (total, late = 0) => { const r = b.run([{ skillId: 'x', perspective: 1, rarity: 1, trigger: new Region(D * 2 / 3 + late, D * 2 / 3 + late + 10), extraCondition: () => true, effects: [{ type: 31, baseDuration: sec * 1000 / D, modifier: total }] }]); return Math.round((b.time0 - r.time) * b.perSec * 100) / 100; };
  const v = STEPS.map(a => gain(a)); table[st] = v.slice(0, 5);
  console.log(NAME[st], '最速', STEPS.map((a, i) => `${a}→${v[i].toFixed(2)}`).join(' '), '｜慢 100m', [0.2, 0.4].map(a => `${a}→${gain(a, 100).toFixed(2)}`).join(' '));
}
if (process.env.WRITE && e) {
  editEvent(e.id, t => swapOnce(t, /\taccels: \{[^}]*\}/, `\taccels: {\n${Object.entries(table).map(([st, v]) => `\t\t${st}: [${v.join(', ')}]`).join(',\n')}\n\t}`));
  save('accel', [[e.id, accelSign(e)]]); console.log('已寫進', e.id);
}
if (process.env.LIST) for (const n of process.env.LIST.split(',')) for (const [id, s] of Object.entries(skills)) if (s.name == n) for (const a of s.alternatives) { const e = a.effects.filter(x => x.type == 31); if (e.length) console.log(n, s.cat, e.map(x => x.modifier / 1e4), a.baseDuration / 1e4 + 's', a.condition.slice(0, 110)); }
