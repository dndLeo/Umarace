// 預先算好每條賽道 × 五種跑法，存到 data/results/{賽道ID}.json。改了 src/core.ts、engine/ 或 data/ 之後要重跑。
// 用法: node tools/precompute.mjs            （自動開多個程序平行跑）
//       ONLY=10613,10905 node tools/precompute.mjs  只重算指定賽道
//       CAT=inherit node tools/precompute.mjs     只補算某一類技能，併進現有結果
//       IDS=412011,412021 node tools/precompute.mjs  只補算指定技能，併進現有結果
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { resultSign, save } from './fresh.mjs';
const out = 'node_modules/.cache/precompute.mjs', dir = 'data/results', tmp = (c, st) => `node_modules/.cache/pre-${c}-${st}.json`;
// 一份工作＝一條賽道的一種腳質，只算一條賽道時也能分給好幾個核心
const ONLY = process.env.ONLY?.split(','), CAT = process.env.CAT, IDS = process.env.IDS?.split(','), list = Object.keys(JSON.parse(fs.readFileSync('data/courses.json', 'utf8'))).filter(c => !ONLY || ONLY.includes(c)), STYLES = ['nige', 'senkou', 'sasi', 'oikomi', 'oonige'], jobs = list.flatMap(c => STYLES.map(st => [c, st]));
if (ONLY && list.length != new Set(ONLY).size) throw new Error('沒有這條賽道：' + ONLY.filter(c => !list.includes(c)).join());
if (process.argv[2] == null) {
  fs.mkdirSync(dir, { recursive: true });
  await build({ entryPoints: ['src/core.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'error' });
  const n = Math.min(jobs.length, Math.max(1, Math.floor(os.cpus().length * 2 / 3))), t = Date.now();
  const codes = await Promise.all(Array.from({ length: n }, (_, i) => new Promise(r => spawn(process.execPath, ['tools/precompute.mjs', i, n], { stdio: 'inherit' }).on('exit', r))));
  if (codes.some(c => c)) { console.error('有程序失敗', codes); process.exit(1); }
  for (const c of list) { fs.writeFileSync(`${dir}/${c}.json`, JSON.stringify(Object.fromEntries(STYLES.map(st => [st, JSON.parse(fs.readFileSync(tmp(c, st), 'utf8'))])))); for (const st of STYLES) fs.rmSync(tmp(c, st)); }
  // 記下用哪一版程式和資料算的，打包時比對。CAT、IDS 只補部分技能，當成其他技能都沒有過期
  save('results', list.map(c => [c, resultSign(c)]));
  console.log(`完成 ${list.length} 條，${((Date.now() - t) / 1000).toFixed(0)} 秒`);
} else {
  os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);   // 不要拖慢電腦
  const [i, n] = process.argv.slice(2).map(Number);
  const { Bench, PREPARED, SKILLS } = await import('../' + out);
  const ids = Object.keys(PREPARED).filter(id => (!CAT || SKILLS[id].cat == CAT) && (!IDS || IDS.includes(id)));
  const r2 = x => Math.round(x * 100) / 100 || 0;
  for (const [c, st] of jobs.filter((_, k) => k % n == i)) {
    // CAT、IDS 只補部分技能，其他沿用現有結果
    const file = `${dir}/${c}.json`, rows = (CAT || IDS) && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8'))[st] ?? {} : {}, B = new Bench(+c, st);
    for (const id of ids) {
      delete rows[id];
      const r = B.measure(id);
      if (!r || r.hi < 0.01) continue;
      const v = [r2(r.b), r2(r.lo), r2(r.hi)];
      rows[id] = r2(r.x ?? 0) ? [...v, r2(r.x)] : v[1] == v[2] ? [v[0]] : v;   // [平均, 最差, 最好, 智力係數每多 1 多幾身]；位置不影響結果的只存一個數字
    }
    fs.writeFileSync(tmp(c, st), JSON.stringify(rows));
  }
}
