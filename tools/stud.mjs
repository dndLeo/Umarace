// 算某一場的戰馬卡 PT、技能缺口，並建議種馬支援卡。用法：node tools/stud.mjs <場次> <腳質> <戰馬卡ID,..> [固定種馬卡ID,..]
import { build } from 'esbuild'; import fs from 'node:fs';
await build({ stdin: { contents: `export { PREPARED } from './src/core'; export * from './src/skillinfo'; export * from './src/deck'; export { EVENTS } from './src/events'; export { default as skills } from './data/skills.json'; export { default as cards } from './data/cards.json';`, resolveDir: '.' }, bundle: true, format: 'esm', outfile: `node_modules/.cache/stud-${process.pid}.mjs`, logLevel: 'error' });
const { PREPARED, infoOf, pool, settleWar, settleStud, wants, gaps, sources, EVENTS, gainOf, steady, budget, skills, cards, OFF, TYPE } = await import(`../node_modules/.cache/stud-${process.pid}.mjs`).finally(() => fs.rmSync(`node_modules/.cache/stud-${process.pid}.mjs`));
const [ev, st, war, fix = ''] = process.argv.slice(2), e = EVENTS.find(x => x.id == ev), s = infoOf(skills, PREPARED), r = JSON.parse(fs.readFileSync(`data/results/${e.course}.json`))[st], row = id => r[id] && { b: r[id][0], lo: r[id][1] ?? r[id][0], hi: r[id][2] ?? r[id][0] }, gain = gainOf(s, row, e, st);
const num = x => x.split(',').filter(Boolean).map(Number), W = num(war), F = num(fix), P = pool(W, settleWar(W, cards, s, gain, wants(e.plan?.styles[st].deck)).cards, s, gain), sum = a => a.reduce((x, y) => x + y, 0), pt = sum(P.map(x => x.pt)), label = c => `${c}${cards[c].name}${TYPE[cards[c].type]}${cards[c].rare == 2 ? 'SR' : ''}`;
console.log(`戰馬 ${P.length} 招，原價 ${pt}，Lv3 ${Math.round(pt * OFF[0])}，Lv5 ${Math.round(pt * OFF[1])}`);
console.log(P.map(x => `${s[x.id].name} ${x.b}/${x.pt}`).join('、'));
const G = gaps(P, s, gain), day = e.est.replace(/\/(\d)(?!\d)/g, '/0$1').replaceAll('/', '-'), all = Object.keys(cards).map(Number).filter(c => cards[c].date < day);
console.log('缺口', G.map(id => `${s[id].name} ${gain(id)}（${sources(id, all, cards, s).length} 張）`).join('、'));
for (const sharp of [false, true]) { const b = budget(P, G.filter(id => all.some(c => sources(id, [c], cards, s).length)), s, id => steady(s, row, id), sharp); console.log(`預算 7000${sharp ? '（切者）' : ''}：卡片全點 ${b.cards}＋精髓與繼承固有 → ${b.total}，餘 ${b.spare}；最划算的點法 卡片 ${b.take.length} 招＋因子 ${b.factors.length} 招，放掉 ${b.drop.map(id => s[id].name).join('、')}`); }
// 一張卡給得到的機會：事件 0.8、提示 0.5；成因子：金 0.4、白 0.2
const must = (e.plan?.styles[st].must ?? []).map(x => Object.keys(s).find(i => s[i].name == x[0] && s[i].cat == 'white')).filter(Boolean), want = [...G.map(id => [id, 1]), ...must.filter(i => !G.includes(i)).map(id => [id, 0.5])];
const aim = want.map(x => x[0]), src = new Map(all.map(c => { const m = settleStud([c], cards, s, aim, gain).cards; return [c, want.map(([id, w]) => { const o = sources(id, [c], m, s)[0]; return o ? w * steady(s, row, id) * (o.sure ? 0.8 : 0.5) * (o.gold ? 2 : 1) : 0; })]; }));
const score = d => sum(want.map(([id, w], i) => { const v = d.map(c => src.get(c)[i]); return Math.max(...v, 0) + 0.25 * (sum(v) - Math.max(...v, 0)); }));
const valid = d => new Set(d.map(c => cards[c].name)).size == d.length && ['speed', 'stamina', 'power', 'guts', 'intelligence'].every(t => d.filter(c => cards[c].type == t).length <= 2) && (d.length < 6 || d.some(c => cards[c].type == 'speed'));
let best = [...F];
while (best.length < 6) best.push(all.filter(c => !best.includes(c) && valid([...best, c])).sort((a, b) => score([...best, b]) - score([...best, a]))[0]);
for (let go = true; go;) { go = false; for (let i = F.length; i < 6; i++) for (const c of all) { const d = best.map((x, j) => j == i ? c : x); if (valid(d) && score(d) > score(best) + 1e-9) { best = d; go = true; } } }
const show = d => { const m = settleStud(d, cards, s, aim, gain).cards; console.log(d.map(label).join('、'), '分數', score(d).toFixed(2)); console.log('  補到', want.map(([id, w]) => [id, w, sources(id, d, m, s)]).filter(x => x[2].length).map(([id, w, o]) => `${w < 1 ? '(保險)' : ''}${s[id].name}${gain(id)}←${o.map(x => cards[x.card].name + (x.gold ? '金' : '') + (x.sure ? '' : '?')).join('/')}`).join('、')); };
show(best);
// 現在攻略用的六張：分數，以及換成哪張 SR 會更好（SR 好入手，要一起比）
const now = (e.plan?.styles[st].stud ?? []).filter(x => x[1] != '替換').map(x => x[0]);
if (now.length == 6) {
  console.log('【現在】'); show(now); const keep = e.plan.styles[st].stud.filter(x => x[1] == '必備').map(x => x[0]);
  const sr = now.flatMap((o, i) => keep.includes(o) ? [] : all.filter(c => cards[c].rare == 2 && !now.includes(c)).map(c => now.map((x, j) => j == i ? c : x)).filter(valid).map(d => [score(d) - score(now), o, d[i], d])).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
  console.log('換成 SR 會更好：', sr.slice(0, 5).map(([v, o, c]) => `${label(o)}→${label(c)} +${v.toFixed(2)}`).join('、') || '沒有'); if (sr[0]) show(sr[0][3]);
}
console.log('SR 前 8', all.filter(c => cards[c].rare == 2).map(c => [c, sum(src.get(c))]).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c, v]) => label(c) + v.toFixed(2)).join('、'));
console.log('單卡前 14', all.map(c => [c, sum(src.get(c))]).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([c, v]) => label(c) + v.toFixed(2)).join('、'));
