// 各工具共用：讀攻略的能力值目標，以及判斷算好的數字有沒有過期（簽章存 data/fresh.json，打包時比對）
import { buildSync, transformSync } from 'esbuild'; import { createHash } from 'node:crypto'; import fs from 'node:fs';
const FILE = 'data/fresh.json', read = f => JSON.parse(fs.readFileSync(f, 'utf8')), hash = x => createHash('sha1').update(typeof x == 'string' ? x : JSON.stringify(x)).digest('hex').slice(0, 10);

/** 攻略寫的能力值目標（styles 的 stats）。耐力目標是 stamina.mjs 用其他四項算出來的，所以這裡不給 */
export function statsOf(e, st) {
  const t = e.plan.styles[st].stats, v = k => { const m = t.match(new RegExp(k + ' (\\d+)')); if (!m) throw new Error(`${e.id} ${st} 的 stats 沒有寫「${k}」：${t}`); return +m[1]; };
  return { speed: v('速'), power: v('力'), guts: v('根'), wisdom: v('智') };
}
const memo = {};
/** 身距核心（src/core.ts、engine/、src/wis.ts）加上這個工具的程式；只改註解、空白不算改 */
export const codeOf = (...tools) => memo[tools] ??= hash([buildSync({ entryPoints: ['src/core.ts'], bundle: true, minify: true, format: 'esm', write: false, external: ['*.json'] }).outputFiles[0].text, ...tools.map(f => transformSync(fs.readFileSync(f, 'utf8'), { minify: true }).code)].join(''));
let data; const source = () => data ??= { courses: read('data/courses.json'), skills: hash(Object.entries(read('data/skills.json')).map(([i, s]) => [i, s.cat, s.rarity, s.alternatives])) };
/** data/results 的一條賽道 */
export const resultSign = c => hash([codeOf(), source().skills, source().courses[c]]);
const main = q => q.deck.filter(x => x[1] != '替換').map(x => x[0]), styles = e => Object.entries(e.plan.styles).filter(x => x[1].deck);
let costly; const drainIds = () => costly ??= new Set(Object.entries(read('data/skills.json')).filter(([, s]) => s.alternatives.some(a => a.effects.some(x => x.type == 9 && x.target == 1 && x.modifier < 0))).map(x => x[0]));
/** 這隻馬的推薦順序裡會扣自己體力的技能；同系列只會發動最高階，金技（尾數小的）優先。x＝data/order.json 的一筆 */
export const drainsOf = x => { const ids = x.take.map(t => t[0]).filter(i => drainIds().has(i)).sort(); return ids.filter((i, n) => i.length != 6 || !ids.slice(0, n).some(j => j.length == 6 && j.slice(0, 5) == i.slice(0, 5))); };
/** 一種腳質的耗體力技：base＝耐力表那一列用的（最多馬點的那組，沒換卡的優先）；own＝換過卡或點的不一樣、要另外算耐力的馬 */
export function drainPlan(list = []) {
  const tally = new Map(), fix = list.filter(x => !x.swap.length); for (const x of fix.length ? fix : list) { const k = drainsOf(x).join(); tally.set(k, (tally.get(k) ?? 0) + 1); }
  const key = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''; return { base: key ? key.split(',') : [], own: list.filter(x => x.swap.length || drainsOf(x).join() != key) };
}
/** 各場建議跑大逃的馬：只列在「大逃」，不列在「逃」。照 kamigame 評級表的標籤：「大逃げ」放這裡，「逃げ」不放，兩種都能跑的看編成例把她當哪種用。只有有「強勢領頭」事件的角色能放（無聲鈴鹿、目白善信、大德太陽、雙渦輪、葛城榮主、踢踏城市、神業） */
export const BIG = { cm40: ['無聲鈴鹿'], cm43: ['目白善信'], cm44: ['雙渦輪'], cm45: ['雙渦輪'], cm46: ['葛城榮主', '雙渦輪', '踢踏城市'], cm47: ['目白善信'], cm48: ['無聲鈴鹿'], cm49: ['雙渦輪'], cm50: ['雙渦輪'], cm51: ['雙渦輪'], cm52: ['目白善信'], loh16: ['神業'] };
export const bigOf = (id, list = []) => list.filter(x => BIG[id]?.includes(x.name));
/** 耐力表：能力值、場地、卡組、耗體力技（含另外算的馬）；order＝data/order.json */
export const staminaSign = (e, order) => hash([codeOf('tools/stamina.mjs'), source().courses[e.course], e.ground, styles(e).map(([st, q]) => [st, statsOf(e, st), main(q), drainPlan(order[e.id + st]).base, drainPlan(order[e.id + st]).own.map(x => [x.name, x.look, x.deck, drainsOf(x)])]), bigOf(e.id, order[e.id + 'nige']).map(x => [x.name, x.look, x.deck, drainsOf(x)])]);
/** 加速合計表 */
export const accelSign = e => hash([codeOf('tools/accel.mjs'), source().courses[e.course], e.ground, styles(e).map(([st]) => statsOf(e, st))]);
export const load = () => fs.existsSync(FILE) ? read(FILE) : { results: {}, stamina: {}, accel: {} };
/** 記下剛算好的簽章；list＝[[代號, 簽章]]。可能同時有好幾個程序在跑，所以用檔案鎖 */
export function save(kind, list) {
  const lock = FILE + '.lock'; for (let n = 0; ; n++) try { fs.writeFileSync(lock, '', { flag: 'wx' }); break; } catch (x) { if (x.code != 'EEXIST' && x.code != 'EPERM' || n > 100) throw x; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); }
  try { const all = load(); for (const [k, v] of list) all[kind][k] = v; for (const k in all) all[k] = Object.fromEntries(Object.entries(all[k]).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))); fs.writeFileSync(FILE, JSON.stringify(all, null, '\t') + '\n'); } finally { fs.rmSync(lock); }
}
/** 改攻略檔的文字。edit 收到 LF 換行的全文，回傳改好的；原本的換行方式不變 */
export function editEvent(id, edit) {
  const f = `src/events/${id}.ts`, raw = fs.readFileSync(f, 'utf8'), crlf = raw.includes('\r\n'), out = edit(raw.replaceAll('\r\n', '\n')); fs.writeFileSync(f, crlf ? out.replaceAll('\n', '\r\n') : out);
}
/** 換掉唯一一處；找不到或不只一處就停下來，不要默默改錯 */
export function swapOnce(text, re, to) { const n = [...text.matchAll(new RegExp(re.source, re.flags.replace('g', '') + 'g'))].length; if (n != 1) throw new Error(`要換的地方有 ${n} 處：${re}`); return text.replace(re, to); }
