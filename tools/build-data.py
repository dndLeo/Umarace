"""產生 data/skills.json、data/courses.json。
用法: python tools/build-data.py <uma-skill-tools 資料夾> <uma-tools 資料夾>
先跑 python tools/gametora.py fetch，GameTora 的檔案從 .cache/gametora/ 讀。
條件/數值以 uma-skill-tools(日服) 為底；台服版本不同的技能改用台服數值。
GameTora 只取：繁中名稱、台服是否實裝、與底稿不同的條件/數值。"""
import json, sys, os
oss, tools = sys.argv[1:3]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data'); C = os.path.join(out, '..', '.cache', 'gametora')
gt, tw, now = (os.path.join(C, f + '.json') for f in ('skills', 'history_pre_santa_anita_racetracks', 'racetracks'))
load = lambda p: json.load(open(p, encoding='utf-8'))
eng = load(f'{oss}/data/skill_data.json')
meta = load(f'{tools}/skill_meta.json')
RAR = {1: 'white', 2: 'gold', 3: 'unique', 4: 'unique', 5: 'unique', 6: 'evo'}

def from_gt(groups, base):
    res = []
    for i, c in enumerate(groups):
        # target 只有少數技能有標，缺的沿用底稿同位置的對象，再缺就是自己
        b = base[i]['effects'] if i < len(base) else []
        effs = []
        for j, e in enumerate(c['effects']):
            t = e.get('target') or (b[j]['target'] if j < len(b) and b[j]['type'] == e['type'] else 1)
            effs.append({'type': e['type'], 'target': t, 'modifier': e.get('value', 0)})
        res.append({'precondition': c.get('precondition') or '', 'condition': c['condition'],
                    'baseDuration': c.get('base_time', 0), 'effects': effs})
    return res

skills, changed = {}, 0
def add(k, s, name, groups, event=False):
    global changed
    base = eng[k]['alternatives'] if k in eng else []
    alts = from_gt(groups, base)
    if alts != base: changed += 1
    rarity = eng[k]['rarity'] if k in eng else s['rarity']
    cat = 'event' if event else 'inherit' if k[0] == '9' else RAR.get(rarity, 'white')
    sp = (meta.get(k) or {}).get('baseCost') or s.get('cost')
    skills[k] = {'name': name, 'cat': cat, 'rarity': 1 if cat == 'inherit' else rarity, 'sp': sp if cat in ('white', 'gold', 'inherit') else None,
                 'icon': (meta.get(k) or {}).get('iconId'), 'alternatives': alts}
for s in load(gt):
    k = str(s['id'])
    if not s.get('name_tw') or 'zh_tw' in (s.get('unreleased') or []):
        continue
    loc = s.get('loc', {}).get('zh_tw') or {}
    # 7 碼與 300 開頭是活動／劇本限定的特殊技能
    add(k, s, s['name_tw'], loc.get('condition_groups') or s['condition_groups'], len(k) == 7 or k[:3] == '300')
    # 繼承版的固有技能掛在本體底下；92 開頭 8 碼是「繼承進化」
    v = s.get('gene_version')
    if v:
        g = str(v['id'])
        add(g, v, s['name_tw'] + ('（繼承進化）' if len(g) == 8 else ''), (loc.get('gene_version') or {}).get('condition_groups') or v['condition_groups'])
        b = '9' + k[1:]
        if len(g) == 8 and b in eng:   # 沒達成進化條件（例如放在祖父母）時的弱化版，GameTora 沒列，用底稿
            skills[b] = {'name': s['name_tw'] + '（繼承未進化）', 'cat': 'inherit', 'rarity': 1, 'sp': (meta.get(b) or {}).get('baseCost') or s.get('cost'),
                         'icon': (meta.get(b) or {}).get('iconId'), 'alternatives': eng[b]['alternatives']}
courses = load(f'{oss}/data/course_data.json')
keep = ('raceTrackId', 'distance', 'distanceType', 'surface', 'turn', 'course', 'courseSetStatus', 'corners', 'straights', 'slopes')
courses = {k: {f: v[f] for f in keep} for k, v in courses.items()}
# 台服 2026/12/27 平衡性公告已改、但 GameTora 台服資料還沒跟上的部分（公告：forum.gamer.com.tw/C.php?bsn=34421&snA=15116）
TW_COURSES = ('11102', '11203')   # 大井 1800、隆尚 2400 改成實際距離
TW_TIGHT = '10302 10303 10306 10308 10309 10310 10311 10503 10504 10506 10507 10508 10509'.split()   # 新潟、中山新增可發動急彎
TW_MID_CORNER = '200351 200352 200353 101502111 102402211 104501211 105802211'.split()   # 改成中盤的彎道才發動
for k in TW_MID_CORNER:
    for a in skills[k]['alternatives']: a['condition'] = a['condition'].replace('corner_random==1@corner_random==2@corner_random==3@corner_random==4', 'phase==1&corner!=0')
for k in ('202241', '202242', '202243'):
    for a in skills[k]['alternatives']: a['condition'] = 'is_tight_track==1'
# 台服還是舊版賽場資料：彎道、直線、坡道以台服版為準；台服沒有的賽場保留日服版並標 jpOnly
seg = lambda x: {'length': round(x['end'] - x['start'], 2), 'start': x['start']}
twc = {str(c['id']): c for t in load(tw) for c in t['courses']}; cur = {str(c['id']): c for t in load(now) for c in t['courses']}
twc.update({k: cur[k] for k in TW_COURSES})
for k, v in courses.items():
    if k in TW_TIGHT or v['raceTrackId'] in (10001, 10002, 10004, 10010, 10103, 10104) or k not in twc and cur[k].get('tight_track'): v['tight'] = 1
fixed = []
for k, v in courses.items():
    c = twc.get(k)
    if not c: v['jpOnly'] = True; continue
    new = {'corners': [seg(x) for x in c['corners']], 'straights': [{'end': x['end'], 'frontType': x['frontType'], 'start': x['start']} for x in c['straights']],
           'slopes': [{'length': seg(x)['length'], 'slope': x['slope'], 'start': x['start']} for x in c['slopes']]}
    srt = lambda d: {f: sorted(d[f], key=lambda x: x['start']) for f in new}
    if srt(v) != srt(new): fixed.append(k); v.update(new)
print('改用台服版的賽道', fixed)
for name, d in (('skills', skills), ('courses', courses)):
    json.dump(d, open(f'{out}/{name}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('skills', len(skills), '與日服底稿不同', changed, 'courses', len(courses))
