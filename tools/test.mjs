// 公式的小檢查：曾經寫錯過的地方各放一個。用法：npm test（幾秒鐘）
import { build } from 'esbuild'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const out = `node_modules/.cache/test-${process.pid}.mjs`;
await build({ stdin: { contents: `export { Bench, SKILLS, PREPARED, contestRate } from './src/core'; export { infoOf } from './src/skillinfo'; export { passes, rankRange } from './src/fits'; export { wisCoef } from './src/wis'; export { GameHpPolicy } from './engine/HpPolicy'; export { EVENTS } from './src/events';`, resolveDir: '.' }, bundle: true, format: 'esm', outfile: out, logLevel: 'error' });
const { Bench, SKILLS, infoOf, passes, rankRange, wisCoef, GameHpPolicy, EVENTS } = await import('../' + out).finally(() => fs.rmSync(out));
const near = (a, b, d, why) => assert.ok(Math.abs(a - b) <= d, `${why}：${a}，應該是 ${b}`), STAT = { speed: 1850, stamina: 1100, power: 1700, guts: 1600, wisdom: 1300 };
const test = (name, f) => { f(); console.log('OK', name); };

test('下坡加速、上坡減速', () => {
  // 同一條賽道只改坡度，其他條件相同
  const time = slope => { const b = new Bench(10807, 'nige', STAT); b.course = { ...b.course, slopes: slope ? [{ start: 800, length: 400, slope }] : [] }; return b.run([]).time; };
  const flat = time(0), down1 = time(-10000), down2 = time(-20000), up = time(10000);
  assert.ok(down1 < flat, '下坡要比平路快'); assert.ok(down2 < down1, '坡越陡要越快'); assert.ok(up > flat, '上坡要比平路慢');
});
test('腳程十足：力量超過 1200 才有，大小照公式', () => {
  const bench = power => new Bench(10807, 'nige', { ...STAT, power }), hi = bench(1700), lo = bench(1100);
  near(hi.horse.chargePower, 1450 * 1.04 + 250, 1e-6, '力量 1700、絕好調'); assert.ok(lo.horse.chargePower < 1200);
  // 把腳程十足看的力量壓到 1200，終盤就少一段加速，要變慢
  const t = hi.run([]).time; hi.horse = { ...hi.horse, chargePower: 1200 }; assert.ok(hi.run([]).time > t + 0.02, '腳程十足要讓終盤變快');
});
test('名次條件：9 匹、12 匹', () => {
  const info = cond => infoOf({ 1: { name: '', cat: 'white', raw: [['', cond]], alternatives: [{ effects: [] }] } }, { 1: {} })[1], cm = { kind: 'cm' }, loh = { kind: 'loh' };
  for (const [cond, a, b] of [['order_rate>50', [6, 9], [7, 12]], ['order_rate>=50', [5, 9], [6, 12]], ['order_rate<=50', [1, 5], [1, 6]], ['order_rate<80', [1, 6], [1, 9]], ['order_rate>40', [5, 9], [6, 12]], ['order>=2&order_rate<=40', [2, 4], [2, 5]], ['order>3', [4, 9], [4, 12]]]) {
    assert.deepEqual(rankRange(info(cond), cm), a, cond + ' 9 匹'); assert.deepEqual(rankRange(info(cond), loh), b, cond + ' 12 匹');
    for (const [e, r, n] of [[cm, a, 9], [loh, b, 12]]) for (let p = 1; p <= n; p++) assert.equal(passes(info(cond), e, p), p >= r[0] && p <= r[1], `${cond} 第 ${p} 名`);
  }
});
test('場地越差越耗體力', () => {
  const hp = g => { const c = new Bench(10807, 'nige', STAT).course, p = new GameHpPolicy(c, g, { uniform: () => 0 }); p.init({ strategy: 1, stamina: 1000, guts: 1000, wisdom: 1000 }); return p.hpPerSecond({ phase: 1 }, 20); };
  assert.equal(hp(1), hp(2)); near(hp(3) / hp(1), 1.02, 1e-9, '差'); near(hp(4) / hp(1), 1.02, 1e-9, '極差');
  const b = g => new Bench(10807, 'nige', STAT, g).horse; assert.equal(b(1).power - b(3).power, 50); assert.equal(b(1).speed - b(4).speed, 50);
});
test('智力加成', () => { assert.equal(wisCoef(1100), 0); assert.equal(wisCoef(1300), 0.16); assert.equal(wisCoef(1700), 0.89); });
test('每場攻略：耐力表、能力值目標、卡組寫的一致', () => {
  for (const e of EVENTS) if (e.plan) for (const [st, n] of [['nige', '逃'], ['senkou', '先'], ['sasi', '差'], ['oikomi', '追']]) {
    const full = e.plan.tables.find(t => t.title == '耐力要多少').rows.find(r => r[0] == n)[2], one = e.plan.styles[st].stats.match(/耐 ([^／]+)/)[1], all = e.plan.stats.find(s => s[0].startsWith('耐力'))[1].split('、').find(x => x.startsWith(n)).slice(2);
    const lead = e.plan.lead.find(x => x.includes('全程追比要的耐力')); if (lead) assert.ok(lead.includes(`${n} ${full}`), `${e.id} 開頭的耐力 ${n}`);
    assert.equal(one, full, `${e.id} ${n}`); assert.equal(all, full, `${e.id} ${n}`);
  }
});
