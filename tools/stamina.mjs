// 算一場要多少耐力、追比和全速衝刺差幾身。能力值、場地讀攻略的
// 用法：node tools/stamina.mjs <場次> 只印；WRITE=1 直接把耐力目標、耐力表、換過卡的馬的 need 寫進攻略；BRIEF=1 只算要寫進攻略的；後面可接 [速 力 根 智] 試別組能力值
// 技能用攻略裡的戰馬卡組（styles[腳質].deck，不含「替換」），假設全部發動；卡組給的回復技也照實際回復量算
// 會扣自己體力的技能只算推薦順序（data/order.json）裡有點的，不管從卡片、自帶還是因子拿，所以要在 tools/order.mjs 之後跑
import { build } from 'esbuild'; import fs from 'node:fs'; import { statsOf, staminaSign, save, editEvent, swapOnce, drainsOf, drainPlan, bigOf } from './fresh.mjs';
await build({ stdin: { contents: `export { Bench, STYLES, PREPARED, spread, contestRate } from './src/core'; export { GameHpPolicy, NoopHpPolicy } from './engine/HpPolicy'; export { RaceSolver } from './engine/RaceSolver'; export { Region } from './engine/Region'; export { getParser } from './engine/ConditionParser'; export { buildBaseStats, buildAdjustedStats, buildSkillData, conditionsWithActivateCountsAsRandom, Perspective } from './engine/RaceSolverBuilder'; export * from './src/skillinfo'; export { wisCoef } from './src/wis'; export { pool, gainOf, settleWar, wants, scenarioOf } from './src/deck'; export { EVENTS } from './src/events'; export { default as skills } from './data/skills.json'; export { default as cards } from './data/cards.json';`, resolveDir: '.' }, bundle: true, format: 'esm', outfile: `node_modules/.cache/stamina-${process.pid}.mjs`, logLevel: 'error' });
const { scenarioOf, contestRate, Bench, STYLES, PREPARED, spread, GameHpPolicy, NoopHpPolicy, RaceSolver, getParser, buildBaseStats, buildAdjustedStats, buildSkillData, conditionsWithActivateCountsAsRandom, infoOf, pool, gainOf, settleWar, wants, EVENTS, skills, cards, wisCoef } = await import(`../node_modules/.cache/stamina-${process.pid}.mjs`).finally(() => fs.rmSync(`node_modules/.cache/stamina-${process.pid}.mjs`));
const [ev, ...rest] = process.argv.slice(2), e = EVENTS.find(x => x.id == ev), GROUND = e.ground || 1, statOf = st => { const s = statsOf(e, st); return rest.length == 4 ? Object.fromEntries(['speed', 'power', 'guts', 'wisdom'].map((k, i) => [k, +rest[i]])) : s; };
// 「可疑的作戰」扣多少看運氣：六成不扣、三成扣 2%、一成扣 4%（資料寫的 100% 只是底數），照 2% 算
skills['202032'].alternatives[0].effects.find(x => x.type == 9).modifier = -200;
const DT = 1 / 15, MID = { int32: () => 0x80000000, random: () => 0.5, uniform: n => Math.floor(n / 2) }, NAME = { nige: '逃', senkou: '先', sasi: '差', oikomi: '追' };
const parser = getParser(conditionsWithActivateCountsAsRandom), info = infoOf(skills, PREPARED), res = JSON.parse(fs.readFileSync(`data/results/${e.course}.json`)), benches = {}, pools = {}, settled = {};
const order = JSON.parse(fs.readFileSync('data/order.json')); let swapped = null, drains = null; // 算另外算的馬時，改用牠的六張和牠點的耗體力技
const costs = id => skills[id].alternatives.some(a => a.effects.some(x => x.type == 9 && x.target == 1 && x.modifier < 0)), got = st => [...pool(main(st), mine(st), info, gains(st)).map(x => x.id).filter(id => !costs(id)), ...(drains ?? drainPlan(order[e.id + st]).base)];
const main = st => swapped ?? (e.plan?.styles[st].deck ?? []).filter(x => x[1] != '替換').map(x => x[0]);
// 二選一的事件只算選的那邊
const gains = st => gainOf(info, id => res[st][id] && { b: res[st][id][0], lo: 0, hi: 0 }, e, st), mine = st => settled[st] ??= settleWar(main(st), cards, info, gains(st), wants(e.plan?.styles[st].deck)).cards;
const healOf = id => Math.max(0, ...skills[id].alternatives.flatMap(a => a.effects.filter(x => x.type == 9 && x.target == 1).map(x => x.modifier / 100)));
// 卡組給的白色回復技（被包圍、換位這類看運氣的不算；同系列已有金技的不重複）
const heals = st => [...new Set(main(st).flatMap(c => [...mine(st)[c].event, ...mine(st)[c].hint]).map(String))].filter(id => skills[id] && skills[id].cat == 'white' && healOf(id) >= 1 && skills[id].alternatives.every(a => !/is_surrounded|change_order|running_style==(?!K)/.test(a.condition.replace(new RegExp('running_style==' + STYLES[st] + '\\b', 'g'), ''))));
const clone = o => Object.assign(Object.create(Object.getPrototypeOf(o)), o);

/** 跑一趟。o：stamina/guts/power/speed 覆寫、deck 帶卡組技能、contest 中盤搶位、rush 暴衝秒數、debuff 被扣幾 %、heal 回復幾 %、duel 追比、zenkai 全速衝刺、big 大逃、solo 沒有別匹同類一起搶先頭 */
function race(st, o) {
  const b = benches[st + !!o.big] ??= new Bench(e.course, o.big ? 'oonige' : st), D = b.course.distance, k = o.big ? STYLES.oonige : STYLES[st], mood = o.mood ?? 2, aim = statOf(st), wisdom = aim.wisdom, G = o.guts ?? aim.guts, P = o.power ?? aim.power;
  const base = buildBaseStats({ speed: o.speed ?? aim.speed, stamina: o.stamina, power: P, guts: G, wisdom, strategy: k, distanceAptitude: 'S', surfaceAptitude: 'A', strategyAptitude: 'A' }, mood), horse = buildAdjustedStats(base, b.course, GROUND);
  const own = o.deck === false ? [] : pools[st] ??= got(st);
  const ids = o.white ? [...new Set([...own, ...heals(st)])] : own;
  const pending = ids.flatMap(id => buildSkillData(base, b.params, b.course, b.whole, parser, id, 1).filter(x => x.regions[0].start < 9999).map(x => { const r = spread(x.samplePolicy, x.regions); return { skillId: id, perspective: x.perspective, rarity: x.rarity, extraCondition: x.extraCondition, effects: x.effects.map(clone), trigger: r[Math.floor(r.length / 2)] }; }));
  const hp = new GameHpPolicy(b.course, GROUND, MID), pick = hp.getLastSpurtPair.bind(hp); let full = null, share = 1;
  hp.getLastSpurtPair = (s, max, t2) => { const r = pick(s, max, t2); if (full === null) full = r[0] == -1; return [-1, max]; };
  // 下坡省體力看運氣，估需求時不算
  hp.tick = (s, dt) => { hp.hp -= hp.hpPerSecond({ phase: s.phase, isPaceDown: s.isPaceDown, isDownhillMode: false, isKakari: false }, s.currentSpeed) * share * dt; };
  const pacer = b.pacer && new RaceSolver({ horse: { ...horse, strategy: STYLES.nige }, course: b.course, hp: NoopHpPolicy, skills: [], rng: MID });
  const s = new RaceSolver({ pacer, horse, course: b.course, hp, skills: pending, rng: MID, wisCoef: wisCoef(wisdom, 1 + 0.02 * mood) }), last = b.course.straights.at(-1).start;
  let extra = 0, prev = 0, t = 0, v = 0, hit = null, tLast = null, cyc = 0, onC = false, onS = false, onD = false, duelHp = null, hurt = false, low = 1;
  const cost = d => d * contestRate(D), dC = (Math.sqrt(P / 1500) * 2 + (G / 3000) ** 0.2) * 0.1 * (o.big ? 0.2 : st == 'nige' ? 0.8 : 1), dS = (500 * G) ** 0.6 * 1e-4, dD = (200 * horse.guts) ** 0.708 * 1e-4, aD = (160 * horse.guts) ** 0.59 * 1e-4;
  while (s.pos + extra < D) {
    prev = s.pos + extra; s.step(DT); t += DT; const pos = s.pos + extra, sec = pos / D * 24;
    share = 1;
    if (o.contest !== false) {
      if (sec >= 10 && sec < 15) { if (cyc % 3 < DT) { hp.hp -= 20 * (cost(o.big ? 1.5 : st == 'nige' ? 1.2 : 1) + 0.5); if (!onC) { s.modifiers.targetSpeed.add(dC); onC = true; } } cyc += DT; }
      if (onC && (cyc % 3 >= 2 || sec >= 15)) { s.modifiers.targetSpeed.add(-dC); onC = false; }
      if (st == 'nige' && !o.solo) { const on = pos > 150 && sec < 8 && t < 150 / 18 + Math.sqrt(700 * G) * 0.012; if (on != onS) { s.modifiers.targetSpeed.add(on ? dS : -dS); onS = on; } if (on) share = o.big ? 3.5 : 1.4; }
    }
    if (o.rush && sec >= 4 && pos < D / 6 + o.rush * 20) share *= 1.6;
    if (!hurt && pos > D / 2) { hurt = true; hp.hp = Math.min(hp.maxHp, hp.hp + hp.maxHp * ((o.heal ?? 0) - (o.debuff ?? 0)) / 100); }
    if (pos >= last) {
      tLast ??= t; const r = hp.hpRatioRemaining();
      if (duelHp === null && t - tLast >= 2) { duelHp = r; if (o.duel && r >= 0.15) { s.modifiers.targetSpeed.add(dD); s.modifiers.accel.add(aD); onD = true; } }
      if (onD && r < 0.05) { s.modifiers.targetSpeed.add(-dD); s.modifiers.accel.add(-aD); onD = false; low = r; }
    }
    if (o.zenkai && pos >= D * 2 / 3 && (hit !== null || s.currentSpeed >= s.lastSpurtSpeed - 0.01)) {
      hit ??= pos; v += 0.068 * 0.0006 * Math.sqrt(500 * horse.power) * [0, 0.996, 0.985, 0.975, 1, 0.956][k] / (D / 1000) ** 1.5 * DT;
      extra += v * DT; hp.hp -= (hp.hpPerSecond({ phase: 2 }, s.currentSpeed + v) - hp.hpPerSecond({ phase: 2 }, s.currentSpeed)) * DT;
    }
  }
  return { t: t - DT * (s.pos + extra - D) / (s.pos + extra - prev), full, left: hp.hp / hp.maxHp, spurt: s.lastSpurtSpeed, hit, duelHp, kept: low == 1, n: pending.length };
}
const gap = (a, b) => (a.t - b.t) * a.spurt / 2.5, rich = 4000;
// 超過 2100m 時，耐力從持久力對決會發動的 1160（絕好調算起來超過 1200）找起，所以列出的都是含持久力對決的需求
const FLOOR = JSON.parse(fs.readFileSync('data/courses.json'))[e.course].distance > 2100 ? 1160 : 200, TOP = 4000;
const seek = (st, o, ok, step, from = FLOOR) => { let lo = Math.ceil(from / step) - 1, hi = TOP / step + 1; while (hi - lo > 1) { const m = lo + hi >> 1; ok(race(st, { ...o, stamina: m * step })) ? hi = m : lo = m; } return hi * step; };
const need = (st, o, ok) => { const x = seek(st, o, ok, 20); return x > TOP ? '>' + TOP : x; };
const run = r => r.full && r.left > 0, duel = r => run(r) && r.duelHp >= 0.15 && r.left >= 0.05;
console.log(`${e.id} 賽道 ${e.course}　${['', '良', '略差', '差', '極差'][GROUND]}　${JSON.stringify(statOf('senkou')).replace(/[{}"]/g, '')}　距離 S、絕好調、下坡省體力不算`);
if (!process.env.BRIEF) for (const st of Object.keys(NAME)) {
  race(st, { stamina: rich });
  console.log(`${NAME[st]} 金技：${pools[st].filter(id => skills[id].cat == 'gold').map(id => skills[id].name + (healOf(id) ? `（回 ${healOf(id)}%）` : '')).join('、')}｜白色回復：${heals(st).map(id => `${skills[id].name} ${healOf(id)}%`).join('、') || '無'}`);
  const A = {}, B = { rush: 5, debuff: 6 }, row = (o, ok) => [{}, { white: true }, { heal: 5.5 }].map(x => need(st, { ...o, ...x }, ok)).join('/');
  console.log(`${NAME[st]}（${race(st, { stamina: rich }).n} 招）需要耐力，只靠卡組/再加白色回復/再加一個純回復金技：跑得完 ${row(A, run)}｜追比全程 ${row({ ...A, duel: true }, duel)}｜暴衝5秒＋中兩個金降體力，跑得完 ${row(B, run)}｜同前追比全程 ${row({ ...B, duel: true }, duel)}`);
  console.log(`  不進溫存 ${row(A, r => r.full && r.left > 0.04)}｜全速衝刺跑得完 ${row({ ...A, zenkai: true }, run)}、加追比 ${row({ ...A, zenkai: true, duel: true }, duel)}`);
  const R = o => race(st, { stamina: rich, ...o }), n = R({}), d = g => R({ duel: true, guts: g });
  console.log(`  追比幾身 ${[600, 900, 1200, 1400, 1600].map(g => `根${g} ${gap(R({ guts: g }), d(g)).toFixed(2)}`).join('、')}｜追比中 根1200→1400 ${gap(d(1200), d(1400)).toFixed(2)}、沒追比 ${gap(R({ guts: 1200 }), R({ guts: 1400 })).toFixed(2)}｜力1500→1700 ${gap(R({ power: 1500, duel: true }), R({ power: 1700, duel: true })).toFixed(2)}｜速1650→1850 ${gap(R({ speed: 1650, duel: true }), R({ speed: 1850, duel: true })).toFixed(2)}｜全速衝刺 ${gap(n, R({ zenkai: true })).toFixed(2)}（${R({ zenkai: true }).hit?.toFixed(0)}m 起）`);
}
// 追比時一個回復技抵多少耐力：白回 1.5%、金回 5.5%，都在中途發動
// 劇本的耐力上限（src/deck.ts 的 SCENARIO）：練到上限還不夠時，改寫「上限＋還要幾個金回」（最多找到 8 個），白回、金回抵的耐力從那裡起算
const trade = (st, who, as = {}) => {
  race(st, { stamina: rich });
  const cap = scenarioOf(main(st), cards)?.stamina ?? Infinity, keep = r => r.full && r.left > 0.04, GOLDS = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const more = (o, ok) => GOLDS.find(n => ok(race(st, { ...as, ...o, stamina: cap, heal: 5.5 * n }))), text = (v, o, ok) => { if (v <= cap) return v; const n = more(o, ok); return n === 0 ? cap : `${cap}＋${n ?? '8 個以上的'}${n === undefined ? '' : ' 個'}金回`; };
  const fine = (o, low) => seek(st, { ...as, duel: true, ...o }, duel, 5, low), a = fine({}), H = 5.5 * (a > cap ? more({ duel: true }, duel) ?? 0 : 0), from = fine({ heal: H }, 200);   // 抵多少耐力：帶了回復後可能低到不發動持久力對決，所以從 200 找起
  const out = [text(seek(st, as, keep, 20), {}, keep), text(a, { duel: true }, duel), from - fine({ heal: H + 1.5 }, 200), from - fine({ heal: H + 5.5 }, 200)];
  console.log(`${NAME[st]}${who} 不進溫存 ${out[0]}｜追比全程 ${out[1]}｜一個白回抵 ${out[2]}、一個金回抵 ${out[3]}`); return out;
};
const need4 = Object.fromEntries(Object.keys(NAME).map(st => [st, trade(st, '')]));
// 換過卡（data/order.json 的 swap）或點的耗體力技不一樣的馬各算一次，寫在攻略 chars 的 need
const swaps = [], same = {};
for (const st of Object.keys(NAME)) for (const x of drainPlan(order[e.id + st]).own) {
  swapped = x.deck; drains = drainsOf(x); delete pools[st]; delete settled[st]; swaps.push([st, x.name, x.look, same[st + [...x.deck].sort() + '|' + drains] ??= trade(st, ` ${x.name}`)]);   // 同一副卡、同一組技能只算一次
}
// 建議跑大逃的馬：技能、卡組都一樣，只有耐力另外算。[場上只有她一隻大逃, 還有別隻大逃一起搶先頭]
const bigs = bigOf(e.id, order[e.id + 'nige']).map(x => { swapped = x.deck; drains = drainsOf(x); delete pools.nige; delete settled.nige; return [x.name, x.look, same['big' + [...x.deck].sort() + '|' + drains] ??= [trade('nige', ` ${x.name} 大逃獨跑`, { big: true, solo: true }), trade('nige', ` ${x.name} 大逃有人搶`, { big: true })]]; });
if (process.env.WRITE) {
  if (rest.length) throw new Error('試別組能力值時不能寫進攻略');
  const q = v => typeof v == 'number' ? v : `'${v}'`, esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  editEvent(e.id, t => {
    for (const st of Object.keys(NAME)) t = swapOnce(t, new RegExp(`(\\n\\t\\t${st}: \\{\\n(?:(?!\\n\\t\\t\\},?\\n)[^])*?stats: '速 \\d+／耐 )[^／]+`), (_, a) => a + need4[st][1]);
    t = swapOnce(t, /(\['耐力（[^']*', ')[^']*/, (_, a) => a + Object.keys(NAME).map(st => `${NAME[st]} ${need4[st][1]}`).join('、'));
    // 有些場次開頭的重點也寫了同一組數字
    t = t.replace(/(<b>全程追比要的耐力：<\/b>)[^'。]*/, (_, a) => a + Object.keys(NAME).map(st => `${NAME[st]} ${need4[st][1]}`).join('、'));
    t = swapOnce(t, /(title: '耐力要多少', head: \[[^\]]*\], rows: )\[\[.*?\]\]/, (_, a) => `${a}[${Object.keys(NAME).map(st => `['${NAME[st]}', ${need4[st].map(v => `'${v}'`).join(', ')}]`).join(', ')}]`);
    t = t.replace(/(\n\t\t\{ name: [^\n]*?), need: \[[^\]]*\]/g, '$1').replace(/(\n\t\t\{ name: [^\n]*?), big: \[\[[^\]]*\], \[[^\]]*\]\]/g, '$1');
    const put = (st, name, look, s) => t = swapOnce(t, new RegExp(`(\\n\\t\\t\\{ name: '${esc(name)}', look: (?:'${esc(look).replaceAll("'", "\\\\'")}'|"${esc(look)}"), style: '${st}', tier: '[^']*')`), (_, a) => a + s), row = v => `[${v.map(q).join(', ')}]`;
    for (const [name, look, v] of bigs) put('nige', name, look, `, big: [${v.map(row).join(', ')}]`);
    for (const [st, name, look, v] of swaps) put(st, name, look, `, need: ${row(v)}`);
    return t;
  });
  save('stamina', [[e.id, staminaSign(e, order)]]); console.log('已寫進', e.id);
}
