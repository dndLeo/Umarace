// 用法: node tools/check.mjs <courseId> [參考站的 {courseId}.json]  —— 印出速度、量不到的技能、與參考值的差異
import { build } from 'esbuild';
import fs from 'node:fs';
await build({ entryPoints: ['src/core.ts'], bundle: true, format: 'esm', outfile: `node_modules/.cache/core${process.pid}.mjs`, logLevel: 'error' });
const { Bench, PREPARED, STYLES } = await import(`../node_modules/.cache/core${process.pid}.mjs`);
const skills = JSON.parse(fs.readFileSync('data/skills.json', 'utf8'));
const course = +process.argv[2], ref = process.argv[3] && JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const KEY = { nige: 'runner', senkou: 'leader', sasi: 'betweener', oikomi: 'chaser', oonige: 'oonige' };
const errs = {};
for (const st of (process.env.ST || Object.keys(STYLES).join()).split(',')) {
  const t = performance.now(), B = new Bench(course, st), mine = {};
  for (const id of Object.keys(PREPARED)) {
    try { const r = B.measure(id); if (r && Math.abs(r.b) >= 0.005) mine[id] = r; } catch (e) { errs[id] = e.message; }
  }
  let line = `${st} ${Object.keys(mine).length} 技能 ${((performance.now() - t) / 1000).toFixed(1)}s 裸馬 ${B.time0.toFixed(2)}s 係數 ${B.perSec.toFixed(3)}`;
  if (ref) {
    const R = ref.styles[KEY[st]];
    line += ` | 參考 ${ref.t0[KEY[st]]}s ${ref.scale[KEY[st]]}`;
    const both = Object.keys(mine).filter(k => R[k] && (!process.env.CAT || process.env.CAT.includes(skills[k].cat)) && !mine[k].debuff);
    const d = both.map(k => [k, mine[k].b, R[k][0], mine[k].b - R[k][0]]);
    const clean = d.filter(([k]) => !mine[k].rival && !mine[k].premise);
    const mae = a => (a.reduce((s, x) => s + Math.abs(x[3]), 0) / a.length).toFixed(3);
    const rank = a => { const o = i => { const s = [...a].sort((x, y) => x[i] - y[i]); return new Map(s.map((x, j) => [x[0], j])); }; const p = o(1), q = o(2), n = a.length; return (1 - 6 * a.reduce((s, x) => s + (p.get(x[0]) - q.get(x[0])) ** 2, 0) / (n * (n * n - 1))).toFixed(3); };
    line += ` | 共同 ${both.length} 平均差 ${mae(d)} 排名相關 ${rank(d)} | 無對手條件 ${clean.length} 平均差 ${mae(clean)} 排名相關 ${rank(clean)}`;
    if (process.argv[4] === st) {
      const f = x => `${x[0]} ${skills[x[0]].name} 我${x[1].toFixed(2)} 參${x[2]} [${mine[x[0]].lo.toFixed(2)},${mine[x[0]].hi.toFixed(2)}]/${R[x[0]]} ${skills[x[0]].alternatives.map(a => a.condition).join(' || ').slice(0, 110)}`;
      console.log(clean.sort((a, b) => Math.abs(b[3]) - Math.abs(a[3])).slice(0, 25).map(f).join('\n'));
      console.log('--- 對手/前提條件'); console.log(d.filter(([k]) => mine[k].rival || mine[k].premise).sort((a, b) => Math.abs(b[3]) - Math.abs(a[3])).filter((x, i, a) => a.findIndex(y => skills[y[0]].alternatives[0].condition === skills[x[0]].alternatives[0].condition) === i).slice(0, 45).map(f).join('\n'));
      console.log('--- 參考有我沒有', Object.keys(R).filter(k => skills[k] && !mine[k]).length, Object.keys(R).filter(k => skills[k] && !mine[k] && PREPARED[k] && !PREPARED[k].debuff).slice(0, 12).map(k => skills[k].name + R[k][0] + ' ' + skills[k].alternatives[0].condition.slice(0, 70)).join('\n'));
      console.log('--- 我有參考沒有', Object.keys(mine).filter(k => !R[k] && !mine[k].debuff).slice(0, 12).map(k => skills[k].name + mine[k].b.toFixed(2) + ' ' + skills[k].alternatives[0].condition.slice(0, 70)).join('\n'));
    }
  }
  console.log(line);
}
console.log('錯誤', Object.keys(errs).length, Object.entries(errs).slice(0, 15).map(([k, m]) => `${k} ${skills[k].name}: ${m} ${skills[k].alternatives[0].condition}`).join('\n'));
