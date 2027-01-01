// 到台服官網找冠軍集會、群英聯賽的正式日期，寫進 data/schedule.json（GitHub 每天換日時跑，見 .github/workflows/schedule.yml）
// 用法：node tools/schedule.mjs [存好的公告.json]   給檔案時不連網，用檔案裡的公告，方便測試；NOW=2026/11/24 可以假裝是那一天
// 結果另存 node_modules/.cache/schedule.json：changed＝改了哪幾場、odd＝有正式日期但對不上場次清單的公告
import { build } from 'esbuild'; import fs from 'node:fs'; import { pathToFileURL } from 'node:url';
const API = 'https://l11-web-api.komoejoy.com/game/website/content/107075/2/list?region=3&pageSize=50&pageNum=', NEWS = 'https://uma.komoejoy.com/news/detail?id=', FILE = 'data/schedule.json', DAY = 864e5;
const wait = ms => new Promise(r => setTimeout(r, ms));

/** 公告一頁 50 則，冠軍集會常被擠到後面，讀 3 頁 */
async function news() {
  for (let i = 1; ; i++) try {
    const pages = await Promise.all([1, 2, 3].map(async p => { const r = await fetch(API + p, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw Error('HTTP ' + r.status); return (await r.json()).data ?? []; }));
    const all = pages.flat(); if (!all.length || !all.every(x => x.title && x.publish_time)) throw Error('公告格式和以前不同'); return all;
  } catch (e) { if (i == 3) throw Error('官網連續 3 次讀不到：' + e.message); await wait(20000); }
}

const plain = s => (s ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u200b/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
/** 公告只寫月日，年份照發布日推：月份比發布月小很多就是隔年 */
function stamp(text, at) {
  const m = text?.match(/^(?:(20\d\d)\/)?(\d{1,2})\/(\d{1,2}) (\d{1,2}:\d\d)$/); if (!m) return '';
  const tw = new Date(at + 8 * 36e5), y = m[1] ? +m[1] : tw.getUTCFullYear() + (+m[2] < tw.getUTCMonth() + 1 - 6 ? 1 : 0);
  return `${y}/${+m[2]}/${+m[3]} ${m[4]}`;
}
/** 一則公告 → 哪種比賽、日程、賽道；還沒有確切日期的回傳 null */
export function read(post) {
  const kind = /冠軍集會/.test(post.title) ? 'cm' : /群英聯賽/.test(post.title) ? 'loh' : ''; if (!kind) return null;
  const t = plain(post.rich_text), T = String.raw`((?:20\d\d\/)?\d{1,2}\/\d{1,2} \d{1,2}:\d\d)`, at = post.publish_time;
  const span = re => { const m = t.match(re); return m && [stamp(m[1], at), stamp(m[2], at)]; };
  const run = span(RegExp(`活動舉辦期間 ?${T} ?～ ?${T}`)) ?? span(RegExp(`(?:第1輪|主要舞台)：${T} ?～`)), pick = span(RegExp(`(?:選擇參加聯盟|編組隊伍)期間[ ：]*${T} ?～(?: ?${T})?`));
  const c = t.match(/(?:指定|對象)競賽 (\S+) (草地|沙地) (\d+)m ?（[^）]+） ?(.{0,40})/);
  if (!run?.[0] || !c) return null;
  const rest = c[4], one = (re, list) => list.indexOf(rest.match(re)?.[0]) + 1;
  return { kind, run, pick: pick?.[0] ? pick : undefined, venue: c[1], surface: c[2] == '草地' ? 1 : 2, distance: +c[3], season: one(/[春夏秋冬]/, ['春', '夏', '秋', '冬']), weather: one(/[晴陰雨雪]/, ['晴', '陰', '雨', '雪']), from: NEWS + post.code, title: post.title, at };
}

const day = s => { const [y, m, d] = s.split(' ')[0].split('/').map(Number); return Date.UTC(y, m - 1, d) - 8 * 36e5; };
/** 同一種比賽、同賽道、季節天候相同、和原本日期差 60 天內，才算同一場（同賽道隔幾個月會再出現） */
export const match = (x, events, courses, venues) => events.filter(e => { const c = courses[e.course]; return e.kind == x.kind && venues[c.raceTrackId] == x.venue && c.surface == x.surface && c.distance == x.distance && e.season == x.season && (!e.weather || e.weather == x.weather) && Math.abs(day(e.est) - day(x.run[0])) < 60 * DAY; });

export function update(posts, events, courses, venues, old, now) {
  const out = { ...old }, changed = new Set(), odd = [];
  // 舊的先處理，新公告蓋過舊公告；已經結束的不管
  for (const x of posts.map(read).filter(Boolean).sort((a, b) => a.at - b.at)) {
    if (now >= day(x.run[1] || x.run[0]) + DAY * (x.run[1] ? 1 : 14)) continue;
    const hit = match(x, events, courses, venues);
    if (hit.length != 1) { odd.push(x); continue; }
    const id = hit[0].id, was = out[id], run = [...x.run], pick = x.pick && [...x.pick];
    // 公告只有開始時間時，開始沒變就保留已知的結束時間（例如先從活動日曆填好的）
    if (was && !run[1] && was.run[0] == run[0]) continue;
    if (was && JSON.stringify([was.run, was.pick]) == JSON.stringify([run, pick])) continue;
    out[id] = { run, ...(pick && { pick }), from: x.from }; changed.add(id);
  }
  return { out, changed: [...changed], odd };
}

if (import.meta.url == pathToFileURL(process.argv[1]).href) {
  const tmp = `node_modules/.cache/schedule-${process.pid}.mjs`;
  await build({ stdin: { contents: `export { EVENTS } from './src/events'; export { VENUE } from './src/text'; export { default as courses } from './data/courses.json';`, resolveDir: '.' }, bundle: true, format: 'esm', outfile: tmp, logLevel: 'error' });
  const { EVENTS, VENUE, courses } = await import('../' + tmp).finally(() => fs.rmSync(tmp));
  const posts = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : await news(), old = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const { out, changed, odd } = update(posts, EVENTS, courses, VENUE, old, process.env.NOW ? day(process.env.NOW) : Date.now());
  const name = id => { const e = EVENTS.find(x => x.id == id); return `${e.kind == 'cm' ? '冠軍聯賽' : '群英聯賽'}第 ${e.no} 屆`; }, text = ([a, b]) => `${a} ～ ${b || '（結束時間未公布）'}`;
  fs.writeFileSync('node_modules/.cache/schedule.json', JSON.stringify({ changed: changed.map(id => ({ id, name: name(id), run: text(out[id].run), pick: out[id].pick && text(out[id].pick), from: out[id].from })), odd: odd.map(x => ({ title: x.title, run: text(x.run), from: x.from })) }));
  if (changed.length) fs.writeFileSync(FILE, `{\n${Object.entries(out).map(([k, v]) => `\t"${k}": ${JSON.stringify(v, null, 1).replace(/\n\s*/g, ' ').replace(/\[ /g, '[').replace(/ \]/g, ']')}`).join(',\n')}\n}\n`);
  console.log(`讀了 ${posts.length} 則公告`, changed.length ? '更新 ' + changed.map(id => `${id} ${text(out[id].run)}`).join('、') : '沒有新日期', odd.length ? '｜對不上場次：' + odd.map(x => x.title).join('、') : '');
}
