"""查 GameTora 的台服名稱與上線時間。資料放 .cache/gametora/，第一次用先跑 fetch。
  python tools/gametora.py fetch                     只下載有更新的檔
  python tools/gametora.py event                     列出 CM、LoH 的條件與台服預估日期
  python tools/gametora.py event cm44                只看一場
  python tools/gametora.py skill <日文或台服名> ...    技能的台服名、類別、能不能用在攻略
  python tools/gametora.py char  <場次> <日文名> ...   角色各衣裝在那場開始前有沒有上線、固有與進化
  python tools/gametora.py card  <場次> <日文名> ...   SSR 支援卡在那場開始前有沒有上線
  python tools/gametora.py cards                     重產 data/cards.json（台服支援卡給哪些技能、滿凸數值）
  python tools/gametora.py who 轉折點 短途檔位        查哪些支援卡給這個技能（★＝事件必給），台服名稱要寫完整
  python tools/gametora.py guess cm42 スティルインラブ 神速 千里の道 ...   從別人點的技能回推卡組和大約 PT（固有不用打，◎○照打）
  python tools/gametora.py evo                       重產 data/evo.json（進化技能的條件）
  python tools/gametora.py chars                     重產 data/chars.json（角色自帶的技能、進化自哪個金技）
"""
import datetime as D, json, pathlib, re, sys, urllib.request
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent; C = ROOT / '.cache/gametora'; URL = 'https://gametora.com/data/'
FILES = ['racetracks', 'history/pre_santa_anita/racetracks', 'static/evo_strings', 'skills', 'character-cards', 'support-cards', 'dict/evrew', 'training_events/ssr', 'training_events/sr', 'gacha/char_banners', 'gacha/support_banners', 'events/champions-meeting', 'events/league-of-heroes', 'zh_tw/events/champions-meeting', 'zh_tw/events/league-of-heroes']
def get(u): return urllib.request.urlopen(urllib.request.Request(URL + u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
def path(k): return C / (k.replace('/', '_') + '.json')
def load(k): return json.loads(path(k).read_text('utf-8'))
def day(t): return D.datetime.fromtimestamp(t, D.timezone(D.timedelta(hours=8))).strftime('%Y-%m-%d')

def fetch():
    C.mkdir(parents=True, exist_ok=True)
    old = json.loads((C / 'have.json').read_text('utf-8')) if (C / 'have.json').exists() else {}
    man = json.loads(get('manifests/umamusume.json')); n = []
    for k in FILES:
        if k not in man: print('清單裡沒有', k, '（GameTora 可能改版）'); continue
        if old.get(k) == man[k] and path(k).exists(): continue
        raw = get(f'umamusume/{k}.{man[k]}.json'); json.loads(raw); path(k).write_bytes(raw); old[k] = man[k]; n.append(k)
    (C / 'have.json').write_text(json.dumps(old), 'utf-8'); print('更新', '、'.join(n) or '沒有新資料')

def ours():
    """src/events/index.ts 裡的場次：{id: 台服開始日}，data/schedule.json 有正式日期就用正式的"""
    t = (ROOT / 'src/events/index.ts').read_text('utf-8'); out = {}
    for k, no, args in re.findall(r"^\t(cm|loh)\((\d+), (.*)\)", t, re.M):
        y, m, d = re.search(r"'(20\d\d)/(\d+)/(\d+)'", args).groups(); out[k + no] = f'{y}-{int(m):02}-{int(d):02}'
    for k, v in json.loads((ROOT / 'data/schedule.json').read_text('utf-8')).items():
        y, m, d = v['run'][0].split()[0].split('/'); out[k] = f'{y}-{int(m):02}-{int(d):02}'
    return out

def event(only=None):
    est = ours()
    for k, f in (('cm', 'champions-meeting'), ('loh', 'league-of-heroes')):
        tw = {e['id']: e for e in load('zh_tw/events/' + f)}
        for e in load('events/' + f):
            i = f"{k}{e['id']}"
            if only and i != only or not only and i not in est and e['id'] <= max(tw): continue
            r = e['race']; t = tw.get(e['id'])
            print(i, e.get('name', ''), '賽道', r['course_set'], f"季{r['season']} 天候{r['weather']} 場地{r['condition']}", '日服', day(e['start']), '～', day(e['end']), '台服', '已公布 ' + day(t['start']) if t else '預估 ' + est.get(i, '未收錄'))

def when(x, banners, key, ev):
    b = next((b for b in banners if b[key] == x[key]), None); tw = (b or {}).get('banners', {}).get('zh_tw') or []
    d = x.get('release_zh_tw') or (day(min(t['start'] for t in tw)) if tw else None); real = bool(x.get('release_zh_tw')) or any(not t.get('is_estimated') for t in tw)
    if not d: return '台服日期不明'
    return f"{'已上線' if d <= D.date.today().isoformat() else '已公布'} {d}" if real else f"未上線，預估 {d}（{'賽前' if d < ev else '★賽後才有'}）"

def usable():
    return json.loads((ROOT / 'data/skills.json').read_text('utf-8'))

def skill(names):
    s = usable(); g = load('skills')
    for q in names:
        hit = [x for x in g if q in (x.get('jpname') or '', x.get('name_tw') or '')] or [x for x in g if q in (x.get('jpname') or '') or q in (x.get('name_tw') or '')]
        if not hit: print(q, '→ 查不到，換短一點的字')
        for x in hit[:6]:
            for i, kind in ((str(x['id']), ''), (str((x.get('gene_version') or {}).get('id')), '繼承')):
                if i in s: print(f"{q} → {s[i]['name']}｜{s[i]['cat']}｜{i}{'｜繼承' if kind else ''}")
                elif i != 'None' and not kind: print(f"{q} → {x['jpname']}｜{i}｜台服未實裝，不能寫進 must／good／inherit／own／evo")

def char(ev, names):
    cards = load('character-cards'); g = load('skills'); s = usable(); b = load('gacha/char_banners')
    for q in names:
        hit = [x for x in cards if q in (x['name_jp'], x.get('name_tw'))] or [x for x in cards if q in x['name_jp']]
        if not hit: print(q, '→ 查不到')
        for x in hit:
            sk = []
            for k in g:
                z = (k.get('loc') or {}).get('zh_tw') or {}
                if k['id'] > 100000 and x['card_id'] in (k.get('char') or []) + (z.get('char') or []) + (z.get('char_e') or []):
                    o = s.get(str(k['id'])); sk.append(f"{'固有' if o and o['cat'] == 'unique' else '進化'}「{o['name']}」" if o and o['cat'] in ('unique', 'evo') else '' if o else f"未實裝「{k.get('jpname')}」")
            print(f"{x['name_jp']} → {x.get('name_tw') or '無台服名'} {x.get('title_tw') or x.get('title_jp') or x.get('title') or ''}｜{x['card_id']}｜{when(x, b, 'card_id', ev)}｜{'、'.join(filter(None, sk))}")

def card(ev, names):
    T = {'speed': '速', 'stamina': '耐', 'power': '力', 'guts': '根', 'intelligence': '智', 'friend': '友人', 'group': '團隊'}; b = load('gacha/support_banners')
    for q in names:
        hit = [x for x in load('support-cards') if x['rarity'] == 3 and q in (x['name_jp'], x.get('name_tw'))]
        if not hit: print(q, '→ 沒有 SSR 或查不到')
        for x in hit: print(f"{q} → {x.get('name_tw') or '無台服名'}（{T.get(x['type'], x['type'])}）｜{x['support_id']}｜日服 {x['release']}｜{when(x, b, 'support_id', ev)}")

def stats(x):
    """滿凸時的 [得意率, 提示等級加成, 提示發生率 %, 技能 PT 加成]。固有效果的「情誼滿多少後」也算進去；要看其他條件的固有效果不算"""
    def top(t): return next(([v for v in e[1:] if v != -1][-1] for e in x['effects'] if e[0] == t), 0)
    v = {t: top(t) for t in (19, 17, 18, 30)}
    for e in (x.get('unique') or {}).get('effects', []):
        if e['type'] in v: v[e['type']] += e['value']
        elif e['type'] == 101:
            for a, b in (('value_1', 'value_2'), ('value_3', 'value_4')):
                if e.get(a) in v: v[e[a]] += e[b]
    return list(v.values())

def who(names):
    """哪些支援卡給這個技能，新的在前"""
    s = usable(); c = json.loads((ROOT / 'data/cards.json').read_text('utf-8'))
    for n in names:
        ids = {k for k in s if s[k]['name'].replace('◎', '○') == n.replace('◎', '○') and s[k]['cat'] in ('white', 'gold')}  # 卡片給的是○，可以買到◎
        hit = sorted(((x['date'], k, x, any(str(i) in ids for i in x['event'])) for k, x in c.items() if any(str(i) in ids for i in x['event'] + x['hint'])), key=lambda z: z[0], reverse=True)
        print(n, '→', '、'.join(f"{k}{x['name']}{x['type']}{'SR' if x['rare'] == 2 else ''}{'★' if sure else ''} {d}" for d, k, x, sure in hit[:12]) or ('沒有卡片給' if ids else '查不到，名稱要寫完整'))

def evo():
    """進化技能的台服條件：{技能ID: 條件}，只收台服已有譯文的"""
    s = usable(); out = {}
    fix = lambda t: t.strip().replace('持久力', '耐力').replace('基礎能力[', '').replace(']達到', ' ').replace('以上', '+') if t.startswith('基礎能力') else t.strip().replace('持久力', '耐力')
    for c in load('static/evo_strings'):
        for k, v in c['skills'].items():
            if k in s and v.get('zh_tw'): out[k] = '；'.join(' 或 '.join(map(fix, g)) for g in v['zh_tw'])
    (ROOT / 'data/evo.json').write_text('{\n' + ',\n'.join(f'"{k}":' + json.dumps(v, ensure_ascii=False) for k, v in out.items()) + '\n}\n', 'utf-8')
    print('進化條件', len(out), '個')

def chars():
    """角色衣裝自帶的技能：{「名字|衣裝」: {own: [初始＋覺醒技能], evo: {進化技能: 原本的金技}, grow: 速耐力根智的成長率%}}，只收台服有譯名的"""
    s = usable(); g = load('skills'); out = {}
    for x in load('character-cards'):
        i = x['card_id']; look = x.get('title_tw') or SOON_LOOKS.get(i) or x['title']; name = x.get('name_tw') or x['name_jp']  # 台服沒名稱的用日文名、英文衣裝名
        own = [k for k in dict.fromkeys((x.get('skills_innate') or []) + (x.get('skills_awakening') or [])) if str(k) in s]
        out[f"{name}|{look.strip('[]')}"] = {'own': own, 'evo': {k['id']: k['pre_evo']['old'] for k in g if (k.get('pre_evo') or {}).get('card_id') == i and str(k['id']) in s}, 'grow': x['stat_bonus']}
    (ROOT / 'data/chars.json').write_text('{\n' + ',\n'.join(f'{json.dumps(k, ensure_ascii=False)}:' + json.dumps(v, separators=(',', ':')) for k, v in out.items()) + '\n}\n', 'utf-8')
    print('角色衣裝', len(out), '個')
    # 固有（含繼承版、繼承進化）是哪匹馬自帶的：{技能: 馬名}
    who = {k: x.get('name_tw') or x['name_jp'] for x in load('character-cards') for k in x.get('skills_unique') or []}
    for k in g:
        if k['id'] in who and k.get('gene_version'): who[k['gene_version']['id']] = who[k['id']]
    who = {str(k): v for k, v in who.items() if str(k) in s}
    # 繼承未進化那種沒有對應，用同名的固有找
    base = {s[k]['name'].split('（')[0]: v for k, v in who.items()}
    who.update({k: base[n] for k, v in s.items() if v['cat'] in ('unique', 'inherit') and k not in who and (n := v['name'].split('（')[0]) in base})
    lack = [v['name'] for k, v in s.items() if v['cat'] in ('unique', 'inherit') and k not in who]
    (ROOT / 'data/owners.json').write_text('{\n' + ',\n'.join(f'"{k}":{json.dumps(v, ensure_ascii=False)}' for k, v in sorted(who.items())) + '\n}\n', 'utf-8')
    print('固有對馬名', len(who), '個；對不到：', '、'.join(lack) or '無')

def choices():
    """回傳兩份：養成事件裡要選一邊的技能 {卡片ID: [[選項一的技能, 選項二的技能, ..], ..]}（各選項都給的不列），和事件給幾級提示 {卡片ID: {技能: 級數}}。友人、團隊卡最多一個金技，不用查
    事件檔的編號比字典大一個固定數，改版可能會變，所以用「解出來的技能都在卡片清單裡」自動找；找不到完全吻合的就停下來"""
    d = load('dict/evrew'); ev = dict(load('training_events/ssr') + load('training_events/sr')); own = {x['support_id']: set(x.get('event_skills') or []) for x in load('support-cards')}
    def skills(r, n): return [d[k - n][2] for k in r if 0 <= k - n < len(d) and d[k - n] and d[k - n][0] == 'sk']
    def fit(n):
        z = [i in own[c] for c, es in ev.items() if c in own for e in es for o in e[1] for i in skills(o[1], n)]
        return sum(z) / len(z) if len(z) > 500 else 0
    n = max(range(200), key=fit)
    if fit(n) < 1: sys.exit(f'事件選項對不上卡片技能（最高 {fit(n):.0%}），GameTora 可能改了格式，要先修 choices()')
    out = {}; lv = {}
    for c, es in ev.items():
        for e in es:
            for x in e[1]:
                for k in x[1]:
                    if 0 <= k - n < len(d) and d[k - n] and d[k - n][0] == 'sk': z = lv.setdefault(c, {}); z[d[k - n][2]] = max(int(d[k - n][1].split('/')[0]), z.get(d[k - n][2], 0))
            o = [list(dict.fromkeys(skills(x[1], n))) for x in e[1]]; both = set(o[0]).intersection(*o[1:])
            o = [[i for i in x if i not in both] for x in o]
            if sum(map(bool, o)) > 1: out.setdefault(c, []).append(o)
    return out, lv

# 台服還沒有衣裝名、但攻略要先用到的角色：{衣裝ID: 顯示的衣裝名}
SOON_LOOKS = {111401: 'Heroína Inocente', 100603: 'Cinderella Gray'}

# 台服還沒有名稱、但攻略要先用到的卡：{卡片ID: 顯示名稱}
SOON_CARDS = {30276: '保科健子'}
# 日服到台服大約差幾天，沒有卡池預估的卡用這個推
LAG = 485

def cards():
    """台服已上線或已有預估日期的 SSR、SR：名稱、種類、上線日、滿凸數值、事件技能、提示技能（只留台服已實裝的）。pick＝事件技能裡只能選一邊的；lv＝事件給的提示級數（1 級不列）"""
    s = usable(); two, lv = choices(); ban = {b['support_id']: b for b in load('gacha/support_banners')}; out = {}; g = {str(x['id']): x for x in load('skills')}
    for x in load('support-cards'):
        tw = (ban.get(x['support_id']) or {}).get('banners', {}).get('zh_tw') or []
        d = x.get('release_zh_tw') or (day(min(b['start'] for b in tw)) if tw else (D.date.fromisoformat(x['release']) + D.timedelta(LAG)).isoformat() if x['release'] > '2025-10-29' else None)
        name = x.get('name_tw') or SOON_CARDS.get(x['support_id']) or x['name_jp']  # 台服還沒名稱的用日文名
        if x['rarity'] < 2 or not d or not name: continue
        ok = lambda ids: [i for i in ids or [] if str(i) in s]
        c = out[x['support_id']] = {'name': name, 'type': x['type'], 'rare': x['rarity'], 'date': d, 'v': stats(x), 'event': ok(x.get('event_skills')), 'hint': ok((x.get('hints') or {}).get('hint_skills'))}
        pick = [p for p in ([ok(o) for o in e] for e in two.get(x['support_id'], [])) if sum(map(bool, p)) > 1]
        if pick: c['pick'] = pick
        up = {i: v for i, v in lv.get(x['support_id'], {}).items() if v > 1 and str(i) in s}
        if up: c['lv'] = up
        if not x.get('release_zh_tw') and all(b.get('is_estimated') for b in tw): c['est'] = 1  # 已公布的卡池不算預估
    (ROOT / 'data/cards.json').write_text('{\n' + ',\n'.join(f'"{k}":' + json.dumps(v, ensure_ascii=False, separators=(',', ':')) for k, v in out.items()) + '\n}\n', 'utf-8')
    print('支援卡', len(out), '張，未上線', sum('est' in c for c in out.values()), '，事件要二選一', sum('pick' in c for c in out.values()))

# 劇本送的金技，不是支援卡給的（溫泉鄉：全心全力、洞察機先的對決、絕佳良機。用三隻實戰馬都有、卡片又對不上推得）
GIFT = {'全心全力', '洞察機先的對決', '絕佳良機'}

def guess(ev, who, names):
    """貪心找五張最能解釋這些金技的 SSR（友人卡另外帶）。金技扣掉角色自帶的；進化粉技換回原本的金技。同分看白技"""
    g = {x['id']: x for x in load('skills')}; by = {}; s = usable(); cards_ = json.loads((ROOT / 'data/cards.json').read_text('utf-8'))
    for i, x in g.items():
        if x.get('rarity', 9) in (1, 2, 6) and i < 10**9: by.setdefault(x.get('jpname'), i); by.setdefault(x.get('name_tw'), i)
    uniq = {x.get('jpname') for x in g.values() if x.get('gene_version')}
    old = {int(a): int(b) for a, b in re.findall(r"\['(41\d{4})', '(\d{6})'", (ROOT / 'src/deck.ts').read_text('utf-8'))}
    hit = [x for x in load('character-cards') if who in (x['name_jp'], x.get('name_tw'), str(x['card_id']))]
    own = {i for x in hit for i in (x.get('skills_innate') or []) + (x.get('skills_awakening') or []) + (x.get('skills_event') or [])}
    ids, lost, gene = [], [], 0
    for n in names:
        if n in uniq: gene += 1; continue
        i = by.get(n)
        if not i: lost.append(n); continue
        ids.append((g[i].get('pre_evo') or {}).get('old') or old.get(i, i))
    ids = list(dict.fromkeys(ids)); gold = [i for i in ids if g[i].get('rarity') == 2]; left = {i for i in gold if i not in own and (s.get(str(i)) or {}).get('name') not in GIFT}; white = {i for i in ids if g[i].get('rarity') == 1}; nm = lambda i: s.get(str(i), {}).get('name') or g[i]['jpname']
    pool_ = {c: x for c, x in cards_.items() if x['rare'] == 3 and x['date'] < ev}; give = lambda c: set(pool_[c]['event']) | set(pool_[c]['hint']); pick = []
    friends = [c for c in pool_ if pool_[c]['type'] in ('friend', 'group')]
    for c in [max(friends, key=lambda c: (len(left & give(c)), pool_[c]['date']))] if friends else []:
        print('友人　', pool_[c]['name'], c, '：', '、'.join(map(nm, left & give(c))) or '（沒有對到）'); left -= give(c)
    while left and len(pick) < 5:
        rest = [c for c in pool_ if c not in pick and pool_[c]['type'] not in ('friend', 'group')]; score = lambda c: (len(left & give(c)), len(white & give(c)), pool_[c]['date']); c = max(rest, key=score); got = left & give(c)
        if not got: break
        same = [f"{pool_[o]['name']}（{pool_[o]['type']}）" for o in rest if o != c and got <= give(o)]
        print('可能是' if same else '推定　', pool_[c]['name'], f"（{pool_[c]['type']}）", c, '：', '、'.join(map(nm, got)), f'；白技對到 {len(white & give(c))} 招', ('；也可能是 ' + '、'.join(same[:4])) if same else ''); pick.append(c); left -= give(c)
    # 金技對完還沒滿五張：只能看白技猜
    if len(pick) < 5:
        for c in sorted((c for c in pool_ if c not in pick and pool_[c]['type'] not in ('friend', 'group')), key=lambda c: -len(white & give(c) - set().union(*map(give, pick))))[:3]: print('只看白技', pool_[c]['name'], f"（{pool_[c]['type']}）", c, f'；補到 {len(white & give(c) - set().union(*map(give, pick)))} 招')
    if left: print('沒有卡對得上（因子、活動或劇本給的）：', '、'.join(map(nm, left)))
    if lost: print('認不出的名稱：', '、'.join(lost))
    # 金技要先點白技；◎要先點○
    need = set(ids)
    for i in ids:
        if i // 10 * 10 + 2 in g and i % 10 == 1 and g[i // 10 * 10 + 2].get('jpname'): need.add(i // 10 * 10 + 2)
    raw = sum((s.get(str(i)) or {}).get('sp') or g[i].get('cost') or 0 for i in need)
    print(f'技能 {len(ids) + gene} 招（繼承固有 {gene}），原價 {raw}；照平均 75% 估約 {round(raw * .75 + gene * 140, -2):.0f} PT，有切者約 {round((raw * .75 + gene * 140) * .9, -2):.0f} PT')

a = sys.argv[1:]
if not a: print(__doc__)
elif a[0] == 'fetch': fetch()
elif a[0] == 'cards': cards()
elif a[0] == 'evo': evo()
elif a[0] == 'chars': chars()
elif a[0] == 'who': who(a[1:])
elif a[0] == 'event': event(*a[1:2])
elif a[0] == 'skill': skill(a[1:])
elif a[0] in ('char', 'card', 'guess'):
    est = ours()
    if a[1] not in est: sys.exit(f'沒有這一場：{a[1]}。可用：' + ' '.join(est))
    guess(est[a[1]], a[2], a[3:]) if a[0] == 'guess' else globals()[a[0]](est[a[1]], a[2:])
else: print(__doc__)
