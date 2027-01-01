// 全賽道健檢：每條賽道輪流用一種跑法把所有技能量一遍，抓錯誤與不合理的數字。用法: node tools/sweep.mjs <第幾份> <共幾份>
import { build } from 'esbuild';
import fs from 'node:fs';
const [part, of] = process.argv.slice(2).map(Number), out = `node_modules/.cache/sweep${part}.mjs`;
await build({ entryPoints: ['src/core.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'error' });
const { Bench, PREPARED, STYLES } = await import('../' + out);
const skills = JSON.parse(fs.readFileSync('data/skills.json', 'utf8')), ids = Object.keys(JSON.parse(fs.readFileSync('data/courses.json', 'utf8')));
const errs = {}, odd = {}; let n = 0, min = 1e9;
ids.forEach((c, i) => {
  if (i % of != part) return;
  const B = new Bench(+c, Object.keys(STYLES)[i % 5]); let k = 0;
  for (const id of Object.keys(PREPARED)) {
    try { const r = B.measure(id); if (!r) continue; if (!Number.isFinite(r.b)) throw Error('NaN'); if (r.b > 0.005) k++; if (r.b > 7) odd[skills[id].name] = c + ':' + r.b.toFixed(1); } catch (e) { errs[id + ' ' + e.message] = c; }
  }
  n++; min = Math.min(min, k);
});
console.log(`第 ${part} 份：${n} 條賽道，每條至少 ${min} 個技能有值，錯誤 ${Object.keys(errs).length}`, errs, '大於 7 身', odd);
