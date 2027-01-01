"""「技能配置推薦」頁選角色要用的資料：每個衣裝的編號、上線日、固有、繼承固有、適性，存成 data/roster.json。
  python -X utf8 tools/roster.py      先跑過 gametora.py fetch 和 chars；角色清單以 data/chars.json 為準
"""
import datetime as D, json, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent; C = ROOT / '.cache/gametora'
read = lambda p: json.loads(p.read_text('utf-8'))
skills = read(ROOT / 'data/skills.json'); chars = read(ROOT / 'data/chars.json'); ban = {b['card_id']: b for b in read(C / 'gacha_char_banners.json')}
card = {x['card_id']: x for x in read(C / 'character-cards.json')}
day = lambda t: D.datetime.fromtimestamp(t, D.timezone(D.timedelta(hours=8))).strftime('%Y-%m-%d')
gene = {}
for i, s in skills.items():
    if s['cat'] == 'inherit': gene.setdefault(s['name'].split('（')[0], []).append(i)
out = {}; lack = []
for key, c in chars.items():
    # 進化技能編號的前六碼就是衣裝編號
    i = int(next(iter(c['evo']))[:6]); x = card[i]; own = str(max(x['skills_unique']));  # 低星角色有兩個版本，編號大的是 3★ 以後的
    tw = (ban.get(i) or {}).get('banners', {}).get('zh_tw') or []
    date = x.get('release_zh_tw') or (day(min(b['start'] for b in tw)) if tw else None)
    low = '9' + own[1:]; hit = [low] if low in skills else gene.get(skills[own]['name'], []) if own in skills else []
    # 有「繼承進化」的：當父母拿到進化版，當祖父母拿到未進化版
    up = [k for k in gene.get(skills[own]['name'], []) if skills[k]['name'].endswith('（繼承進化）')] if own in skills else []
    if not hit or own not in skills: lack.append(key)
    out[key] = {'id': i, 'date': date, 'own': own if own in skills else None, 'gene': [(up or hit or [None])[0], (hit or [None])[0]], 'apt': ''.join(x['aptitude'])}
    if not x.get('release_zh_tw') and all(b.get('is_estimated') for b in tw): out[key]['est'] = 1
(ROOT / 'data/roster.json').write_text('{\n' + ',\n'.join(f'{json.dumps(k, ensure_ascii=False)}:' + json.dumps(v, separators=(',', ':')) for k, v in out.items()) + '\n}\n', 'utf-8')
print('角色', len(out), '個；沒有固有或繼承：', '、'.join(lack) or '無', '；沒有台服日期', sum(not v['date'] for v in out.values()), '個')
