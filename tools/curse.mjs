// 咒馬：每場排出降速技、六張卡、要用因子補的。tools/build.mjs 打包時呼叫。條件不放寬：只列這場、跑差或追真的會發動的
/** 獨佔力（中距離）、慧眼（一哩）、布陣（一哩） */
const GRIP = '201151', EYE = '200691', FORM = '201091';
/** 攻略都列為優先的紅技：遲疑、牽制、焦躁各四種，束縛、凝視，加上慧眼 */
const FIRST = /遲疑$|^牽制|焦躁$|^束縛$|^凝視$|^慧眼$/;
/** 專打某個腳質的紅技：這場最推薦的腳質最多人用，她們的遲疑、牽制、焦躁要先拿滿 */
const AT = { nige: '領頭', senkou: '前列', sasi: '居中', oikomi: '後追' };
const STYLE = { sasi: 3, oikomi: 4 }, VICTIM = ['nige', 'senkou', 'sasi', 'oikomi'];
const ser = i => String(i).slice(0, 5), r2 = v => Math.round(v * 100) / 100;
/** info＝打包用的模組；r＝這條賽道的身距；course＝賽道資料 */
export function curseOf(info, e, r, course) {
  const { skills, cards, chars, infoOf, rankRange, seats, isoDay, scenarioOf, Bench, SKILLS, CURSERS, TYPE } = info, D = course.distanceType;
  // 對手中招後平均慢幾身；打的是哪種腳質都差不多，取四種腳質的平均（只打一種腳質的，只有那種有數字）
  const slow = i => { const v = VICTIM.map(s => r[s][i]?.[0]).filter(x => x > 0); return v.length ? v.reduce((a, x) => a + x, 0) / v.length : 0; };
  // 金技不在限定的距離時，靠繼承的 564 在後半隨機一處發動。564 只會挑一招，所以短距離、長距離不拿慧眼，免得搶走獨佔力
  const forced = i => { const a = SKILLS[i].alternatives[0], old = a.condition; a.condition = 'distance_rate_after_random==50'; try { return new Bench(e.course, 'senkou').measure(i)?.b ?? 0; } finally { a.condition = old; } };
  const golds = { [GRIP]: D == 3 ? slow(GRIP) : forced(GRIP), ...(D == 2 ? { [EYE]: slow(EYE) } : D == 3 ? { [EYE]: forced(EYE) } : D == 1 ? { [FORM]: forced(FORM) } : {}) };
  // 這招在這場、跑這種腳質會不會發動；回傳 [慢幾身, 扣幾 %體力]，都是 0＝用不到
  const worth = (i, st) => {
    const s = skills[i]; if (s.cat == 'gold') return [golds[i] ?? 0, 0];
    const raw = s.raw ?? s.alternatives.map(a => [a.precondition, a.condition]), bad = s.alternatives.flatMap(a => a.effects).filter(x => x.target != 1 && x.modifier < 0);
    if (!bad.length || s.cat == 'inherit' || s.cat == 'unique') return [0, 0];
    const ok = raw.some(([, c]) => c.split('@').some(t => !/temptation|blocked|bashin|activate_advantage/.test(t) && t.split('&').every(x => { const m = /^(distance_type|running_style|ground_type)==(\d)$/.exec(x); return !m || +m[2] == { distance_type: D, running_style: STYLE[st], ground_type: course.surface }[m[1]]; })));
    const rank = rankRange(infoOf({ [i]: { ...s, raw } }, { [i]: {} })[i], e), [a, b] = seats(e, st);
    if (!ok || rank && (rank[0] > b || rank[1] < a)) return [0, 0];
    return [slow(i), Math.max(0, ...bad.filter(x => x.type == 9).map(x => -x.modifier / 100))];
  };
  const aim = i => [`使${AT[e.plan.best]}遲疑`, `牽制${AT[e.plan.best]}`, `使${AT[e.plan.best]}焦躁`].includes(skills[i].name);
  // 排序用：扣體力只有長距離比較有感，1% 當 0.1 身，其他距離 0.03
  const score = ([v, hp]) => v + hp * (D == 4 ? 0.1 : 0.03), friend = e.plan.styles[e.plan.best].deck.find(x => x[1] == '必備' && ['friend', 'group'].includes(cards[x[0]].type))[0], day = isoDay(e.est);
  const show = (i, st) => { const [v, hp] = worth(i, st); return [skills[i].name, v ? `慢 ${v.toFixed(2)} 身` : `扣體力 ${hp}%`]; }, best = st => (a, b) => score(worth(b, st)) - score(worth(a, st));
  return CURSERS.filter(c => c.dist.includes(D)).map(c => {
    const kit = chars[`${c.name}|${c.look}`], good = i => skills[i] && ['white', 'gold'].includes(skills[i].cat) && score(worth(i, c.style)) > 0.014;
    // 同系列只留金技
    const top = l => l.filter(i => !(skills[i].cat == 'white' && l.some(j => j != i && ser(j) == ser(i) && skills[j].cat == 'gold'))), own = top([...new Set(kit.own.map(String))].filter(good)).sort(best(c.style)), has = new Set(own.map(ser));
    // 卡片以降速技（紅技）齊全為主：最推薦腳質的紅技和慧眼每種 10 分，一定先湊滿；其他優先的紅技每多一種算 1 分、其他 0.3 分，效果大的再加一點；靈感不一定跳，算八成。二選一的卡只算選的那邊。SR 也排（攻略的配卡都有 SR）
    const real = i => good(i) && !has.has(ser(i)), forms = k => {
      let out = [{ event: cards[k].event.map(String), choose: [] }];
      for (const o of cards[k].pick ?? []) out = out.flatMap(v => o.map(side => { const drop = o.filter(x => x != side).flat().map(String).filter(i => !side.map(String).includes(i)); return { event: v.event.filter(i => !drop.includes(i)), choose: [...v.choose, ...side.map(String).filter(real)] }; }));
      return out.map(v => { const m = new Map(); for (const [l, p] of [[v.event, 1], [cards[k].hint.map(String), 0.8]]) for (const i of l) if (real(i)) m.set(ser(i), Math.max(m.get(ser(i)) ?? 0, p * ((aim(i) || i == EYE ? 10 : FIRST.test(skills[i].name) ? 1 : 0.3) + score(worth(i, c.style)) / 2))); return { k, ...v, m: [...m], name: cards[k].name, wis: cards[k].type == 'intelligence' ? 0.02 : 0, date: cards[k].date }; });
    };
    const value = l => { const g = new Map(); let v = 0; for (const x of l) { v += x.wis; for (const [s, p] of x.m) if (p > (g.get(s) ?? 0)) { v += p - (g.get(s) ?? 0); g.set(s, p); } } return v; };
    const first = forms(friend).sort((x, y) => value([y]) - value([x]))[0], all = Object.keys(cards).filter(k => cards[k].rare > 1 && cards[k].date <= day && cards[k].name != c.name && !['friend', 'group'].includes(cards[k].type)).map(Number).flatMap(forms).filter(x => x.m.length || x.wis).sort((x, y) => y.date.localeCompare(x.date));
    // 先一張一張挑，再試著一次換一張、兩張，換到不會更好為止
    let team = [first], now = value(team); const free = (l, x) => !l.some(y => y.name == x.name);
    const grow = (base, n) => { let l = base, v = 0; for (let i = 0; i < n; i++) { let hit; v = -1; for (const x of all) if (free(l, x)) { const t = value([...l, x]); if (t > v + 1e-9) { v = t; hit = x; } } l = [...l, hit]; } return [l, v]; };
    [team, now] = grow(team, 5);
    for (let moved = true; moved;) {
      moved = false;
      for (let i = 1; i < 6 && !moved; i++) for (let j = i; j < 6 && !moved; j++) { const base = team.filter((_, n) => n != i && n != j); for (const x of i == j ? [null] : all) { if (x && !free(base, x)) continue; const [l, v] = grow(x ? [...base, x] : base, 1); if (v > now + 1e-9) { team = l; now = v; moved = true; break; } } }
    }
    const deck = team.map(x => x.k), choose = team.flatMap(x => x.choose.length ? [[x.name, x.choose.map(i => skills[i].name)]] : []);
    const fromDeck = top([...new Set(team.flatMap(x => [...x.event, ...cards[x.k].hint.map(String)]))].filter(i => good(i) && !has.has(ser(i)))).sort(best(c.style)), held = new Set([...has, ...fromDeck.map(ser)]);
    const factor = Object.keys(skills).filter(i => skills[i].cat == 'white' && good(i) && !held.has(ser(i))).sort(best(c.style));
    const main = [[own, '自帶'], [fromDeck, '支援卡'], [factor, '因子']].flatMap(([l, t]) => l.filter(aim).map(i => [...show(i, c.style), t == '支援卡' && !team.some(x => x.event.some(n => ser(n) == ser(i))) ? '支援卡靈感' : t])), rest = l => l.filter(i => !aim(i));
    return { main, name: c.name, look: c.look, style: c.style, scen: scenarioOf(deck, cards)?.name ?? '', deck: deck.map(k => [k, cards[k].name, TYPE[cards[k].type]]), choose, own: rest(own).map(i => show(i, c.style)), take: rest(fromDeck).map(i => show(i, c.style)), factor: rest(factor).map(i => show(i, c.style)) };
  });
}
