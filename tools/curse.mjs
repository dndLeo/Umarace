// 咒馬：每場排出降速技、六張卡、要用因子補的。tools/build.mjs 打包時呼叫。條件不放寬：只列這場、跑差或追真的會發動的
const FORCE = '201151', KEY = '910071', STYLE = { sasi: 3, oikomi: 4 }, VICTIM = ['nige', 'senkou', 'sasi', 'oikomi'];
const ser = i => String(i).slice(0, 5), r2 = v => Math.round(v * 100) / 100;
/** info＝打包用的模組；r＝這條賽道的身距；course＝賽道資料 */
export function curseOf(info, e, r, course) {
  const { skills, cards, chars, infoOf, rankRange, seats, isoDay, scenarioOf, Bench, SKILLS, CURSERS, TYPE } = info, D = course.distanceType;
  // 對手中招後平均慢幾身；打的是哪種腳質都差不多，取四種腳質的平均（只打一種腳質的，只有那種有數字）
  const slow = i => { const v = VICTIM.map(s => r[s][i]?.[0]).filter(x => x > 0); return v.length ? v.reduce((a, x) => a + x, 0) / v.length : 0; };
  // 獨佔力限中距離；其他距離由 564 在後半隨機一處發動
  const forced = () => { const a = SKILLS[FORCE].alternatives[0], old = a.condition; a.condition = 'distance_rate_after_random==50'; try { return new Bench(e.course, 'senkou').measure(FORCE)?.b ?? 0; } finally { a.condition = old; } };
  const grip = D == 3 ? slow(FORCE) : forced();
  // 這招在這場、跑這種腳質會不會發動；回傳 [慢幾身, 扣幾 %體力]，都是 0＝用不到
  const worth = (i, st) => {
    const s = skills[i]; if (i == FORCE) return [grip, 0];
    const raw = s.raw ?? s.alternatives.map(a => [a.precondition, a.condition]), bad = s.alternatives.flatMap(a => a.effects).filter(x => x.target != 1 && x.modifier < 0);
    if (!bad.length || s.cat == 'inherit' || s.cat == 'unique') return [0, 0];
    const ok = raw.some(([, c]) => c.split('@').some(t => !/temptation|blocked|bashin|phase_random==0|activate_advantage/.test(t) && t.split('&').every(x => { const m = /^(distance_type|running_style|ground_type)==(\d)$/.exec(x); return !m || +m[2] == { distance_type: D, running_style: STYLE[st], ground_type: course.surface }[m[1]]; })));
    const rank = rankRange(infoOf({ [i]: { ...s, raw } }, { [i]: {} })[i], e), [a, b] = seats(e, st);
    if (!ok || rank && (rank[0] > b || rank[1] < a)) return [0, 0];
    return [slow(i), Math.max(0, ...bad.filter(x => x.type == 9).map(x => -x.modifier / 100))];
  };
  // 排序用：扣體力只有長距離比較有感，1% 當 0.1 身，其他距離 0.03
  const score = ([v, hp]) => v + hp * (D == 4 ? 0.1 : 0.03), friend = e.plan.styles[e.plan.best].deck.find(x => x[1] == '必備' && ['friend', 'group'].includes(cards[x[0]].type))[0], day = isoDay(e.est);
  const show = (i, st) => { const [v, hp] = worth(i, st); return [skills[i].name, v ? `慢 ${v.toFixed(2)} 身` : `扣體力 ${hp}%`]; }, best = st => (a, b) => score(worth(b, st)) - score(worth(a, st));
  return CURSERS.filter(c => c.dist.includes(D)).map(c => {
    const kit = chars[`${c.name}|${c.look}`], good = i => skills[i] && ['white', 'gold'].includes(skills[i].cat) && score(worth(i, c.style)) > 0;
    // 同系列只留金技
    const top = l => l.filter(i => !(skills[i].cat == 'white' && l.some(j => j != i && ser(j) == ser(i) && skills[j].cat == 'gold'))), own = top([...new Set(kit.own.map(String))].filter(good)).sort(best(c.style)), has = new Set(own.map(ser));
    const gives = k => { const m = new Map(); for (const [l, p] of [[cards[k].event, 1], [cards[k].hint, 0.5]]) for (const n of l) { const i = String(n); if (good(i) && !has.has(ser(i))) m.set(ser(i), Math.max(m.get(ser(i)) ?? 0, p * score(worth(i, c.style)))); } return m; };
    // 友人卡固定，其他五張：每次挑多拿到最多降速技的，智力卡加分（降速馬只看智力）；至少三張智力
    const deck = [friend], got = new Map(gives(friend)), all = Object.keys(cards).filter(k => cards[k].rare == 3 && cards[k].date <= day && cards[k].name != c.name && !['friend', 'group'].includes(cards[k].type)).map(Number);
    while (deck.length < 6) {
      const wis = deck.filter(k => cards[k].type == 'intelligence').length, must = 3 - wis >= 6 - deck.length;
      const pick = all.filter(k => !deck.some(y => cards[y].name == cards[k].name) && (!must || cards[k].type == 'intelligence')).map(k => [k, [...gives(k)].reduce((v, [s, x]) => v + Math.max(0, x - (got.get(s) ?? 0)), 0) + (cards[k].type == 'intelligence' ? 0.1 : 0), cards[k].date]).sort((a, b) => b[1] - a[1] || b[2].localeCompare(a[2]))[0][0];
      deck.push(pick); for (const [s, x] of gives(pick)) got.set(s, Math.max(got.get(s) ?? 0, x));
    }
    const fromDeck = top([...new Set(deck.flatMap(k => [...cards[k].event, ...cards[k].hint]).map(String))].filter(i => good(i) && !has.has(ser(i)))).sort(best(c.style)), held = new Set([...has, ...fromDeck.map(ser)]);
    const factor = Object.keys(skills).filter(i => skills[i].cat == 'white' && good(i) && !held.has(ser(i))).sort(best(c.style));
    return { name: c.name, look: c.look, style: c.style, scen: scenarioOf(deck, cards)?.name ?? '', deck: deck.map(k => [k, cards[k].name, TYPE[cards[k].type]]), own: own.map(i => show(i, c.style)), take: fromDeck.map(i => show(i, c.style)), factor: factor.map(i => show(i, c.style)) };
  });
}
export const CURSE_KEY = KEY;
