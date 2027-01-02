// 照 tools/schedule.mjs 的結果開分支和 issue，只在 GitHub Actions 裡用。DRY=1 只印出要做的事
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const { changed, odd } = JSON.parse(fs.readFileSync('node_modules/.cache/schedule.json', 'utf8')), dry = process.env.DRY, repo = process.env.GH_REPO;
const run = (c, ...a) => dry ? (console.log('＞', c, ...a), '') : execFileSync(c, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const execStamina = id => dry ? console.log('＞ stamina', id) : execFileSync('node', ['tools/stamina.mjs', id], { stdio: 'inherit', env: { ...process.env, WRITE: '1', BRIEF: '1' } });
const told = dry ? [] : JSON.parse(run('gh', 'issue', 'list', '--state', 'all', '--limit', '200', '--json', 'title')).map(x => x.title);
const tell = (title, body) => run('gh', 'issue', 'create', '--title', title, '--body', body);
const title = changed.map(x => `${x.name}正式日期 ${x.run}`).join('、');
if (changed.length && !told.includes(title)) {
  // 開始日會影響推薦卡片的範圍，技能順序跟著重算
  run('node', 'tools/order.mjs', ...changed.map(x => x.id));
  // 卡組可能跟著變，耐力和期望總 PT 也要更新
  for (const x of changed) execStamina(x.id);
  run('node', 'tools/pt.mjs'); run('npm', 'run', 'build');
  const branch = 'date-' + changed.map(x => x.id).join('-');
  run('git', 'config', 'user.name', 'github-actions[bot]'); run('git', 'config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com');
  run('git', 'checkout', '-b', branch); run('git', 'add', 'data/schedule.json', 'data/order.json', 'data/pt.json', 'data/fresh.json', 'src/events'); run('git', 'commit', '-m', title); run('git', 'push', '--force', 'origin', branch);
  tell(title, `官網公布了正式日期，修改已經準備好，還沒上線。\n\n${changed.map(x => `- **${x.name}**：${x.run}${x.pick ? `（選擇聯盟或編組隊伍 ${x.pick}）` : ''}，[官網公告](${x.from})`).join('\n')}\n\n**要上線**：[打開這個連結](https://github.com/${repo}/compare/main...${branch}?expand=1)，按「Create pull request」，再按「Merge pull request」。\n**不要上線**：直接關閉這個 issue，同一組日期不會再通知。`);
}
for (const x of odd) {
  const t = `對不上場次：${x.title} ${x.run}`;
  if (!told.includes(t)) tell(t, `官網有正式日期，但賽道、季節、天候或日期和網站的場次清單對不上，網站沒有改。請看[官網公告](${x.from})後手動處理。`);
}
