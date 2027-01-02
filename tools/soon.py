"""補上台服還沒有譯名、但攻略要先用到的技能（下一個劇本的進化技能等），併進 data/skills.json。名稱先用遊戲檔的官方名（tools/names.py），沒有才用描述代替，不自己翻譯。
台服上線、GameTora 有譯名後，把 SOON 對應那行刪掉，再照 README 重產 skills.json。
用法: python -X utf8 tools/soon.py，再跑 IDS=<印出的編號> node tools/precompute.mjs 補算身距，最後 python -X utf8 tools/gametora.py cards"""
import json
from pathlib import Path
from names import names, patch
OFFICIAL = names()['skills']  # 遊戲檔裡的官方名稱，有就不用描述
ROOT = Path(__file__).resolve().parent.parent; CAT = {1: 'white', 2: 'gold', 3: 'unique', 4: 'unique', 5: 'unique', 6: 'evo'}
SOON = {
    '412011': '我先失陪！（溫泉鄉進化）', '412021': '先發必勝（溫泉鄉進化）', '412041': '絕佳良機（溫泉鄉進化）', '412051': '真本事（溫泉鄉進化）',
    '412031': '被超車就往前（溫泉鄉進化）', '204001': '被超車就往前（金技，台服未定名）', '204002': '被超車就往前（白技，台服未定名）',
    '203992': '中盤位置前就往前（先行，台服未定名）', '204082': '上坡提速（先行，台服未定名）', '204061': '第 3 彎道往前（金技，台服未定名）', '204062': '第 3 彎道往前（白技，台服未定名）',
    '101141': 'To Our Vista', '111401111': '第 3 彎道大幅往前（迷人景致進化）', '111401211': '終盤加速兼往前（迷人景致進化）',
    '120061': '中盤中段提速（小栗帽固有，台服未定名）', '100603111': '中盤提速（小栗帽進化）', '100603211': '有馬紀念加速（小栗帽進化）', '100603221': '終盤大加速（小栗帽進化）',
}
# 白技、金技：{同系列前 5 碼: (適用範圍, 效果)}，顯示成「中盤提速（先行限定，金技未定名）」
SERIES = dict((a, (b, c)) for a, b, c in (x.split(' ', 2) for x in '''20261 差 快到中盤前提速（第 4 名後）
20289 追 快到中盤前回復（第 4 名後）
20323 先 快到中盤前提速
20332 差 下坡加速
20340 逃・中 終盤前段早加速（前面）
20356 長 剩最後一段提速（衝刺中）
20364 中長 終盤前段往前（前面）
20370 先・長 終盤前段往前（體力充足）
20393 短 中盤長時間提速（前面）
20394 短一哩 中盤提速
20395 中長 智力高就加智力和速度
20396 先・一哩 中盤提速（前面）
20398 沙 第 3 彎道往前（前面）
20399 先 中盤提速技發動時往前（前面）
20401 先 中盤提速，離領頭遠更強
20402 差・長 終盤前段早加速（第 4 名後）
20403 中 中盤彎道長時間提速
20404 中 超車時往前
20405 一哩中 終盤前段往前
20407 全 快到終盤前提速（前面）
20408 先 上坡提速
20409 逃 中盤提速
20410 沙 衝刺中超車或纏鬥時往前
20411 先差 中盤提速
20412 全 最終直線提速，體力充足更強
20413 差 中盤提速
20414 中長 耐力高就加耐力和速度
20415 先 中盤彎道長時間提速（前面）
20416 逃先 剩 600m 超車或領頭時加速
20417 一哩 剩最後一段提速（衝刺中）
20418 全 中盤超車或領頭時提速
20419 沙 中盤長時間提速
20420 中長 速度和力量高就再加
20421 先 快到終盤前長時間提速（前面）
20422 中 全速衝刺再伸一段
20426 全 全速衝刺往前再伸一段
20427 短 彎道往前（前面）
20428 短 中盤耗體力提速（前面）
20429 超長 3000m 以上中途回復
20430 先・中 中盤直線長時間提速（前面）
20431 短 終盤前段加速（前面）
20432 一哩中 中盤提速，兩隻都帶更強
20433 先 中盤提速其二
20434 逃 快到終盤前提速（前面）
20435 差 中盤彎道長時間提速（第 4 名後）
20436 先差 中盤耗體力提速
20437 先差 快到終盤前提速
20438 長 後半往前
20439 中長 中盤前段回復兼往前
20441 先 中盤前段提速（前面）
20443 差 衝刺直線加速
20444 差 中盤提速，離領頭遠更強
20445 全 中盤前段提速，待在後面更強
20446 一哩 快到中盤前提速（第 4 名後）
20447 中長 第 3 彎道往前（前面）
20448 逃・長 中盤提速（前面）
20449 逃 上坡提速
20450 中 中盤前段提速兼往前
20451 中長 中盤前段提速兼回復（前面）
20452 追 中盤提速（第 4 名後）
20453 中 中盤往前
20454 逃・中 中盤提速（前面）
20455 逃 剩最後一段提速（衝刺中）
20456 逃・中 速度高就再加
20457 先 後半往前
20462 全 中盤提速，繼承技越多越強
20463 追・中 後半彎道超車時往前
20464 追 最終彎道外側超車提速
20466 沙 衝刺被擋住時加速
20467 短 終盤前段加速（第 4 名後）
20468 短 中盤耗體力提速（第 4 名後）
20469 一哩中 中盤纏鬥時往前（前面）
20470 全 中盤長時間往前
20471 差 中盤往前
20472 中 中盤提速
20473 中 後半超車或被追近時提速
20474 長 前半被超或纏鬥時往前
20475 全 快到中盤前提速（前面）
20476 長 全速衝刺再伸一段
20477 差 中盤提速其二
20478 差・長 中盤提速（第 4 名後）
20479 中長 速度高就再加
20480 追 中盤超車時往前
20481 全 彎道提速
20482 先 彎道往前（前面）
20484 中 中盤長時間提速（前面）
20485 草地 直線提速○
20486 草地 彎道提速○
20489 逃 中盤提速，沒出遲更強
20490 全 快到終盤前提速（第 4 名後）
20491 差 快到終盤前長時間提速（第 4 名後）
20492 差 後半往前
20494 差・中 衝刺加速
20495 追 後半往前
20498 一哩 前半被超或纏鬥時往前
20499 一哩 中盤彎道提速
20500 差・草地 1600～2000m 全能力提升'''.split('\n')))
FULL = {'逃': '逃馬', '先': '先行', '差': '差馬', '追': '追馬', '短': '短距離', '中': '中距離', '長': '長距離', '沙': '沙地'}
# 劇本進化：{劇本編號: 名稱}
SCEN = {13: 'Dreams', 14: '特雷森軒', 15: '駿大祭'}
def general(k, x):
    a, b = SERIES[k[:5]]; w = '' if a == '全' else FULL.get(a) or ''.join(FULL.get(c, c) if c in '逃先差追' and len(a) < 2 else c for c in a)
    return f"{b}（{w + '，' if w else ''}{'金技' if x['rarity'] == 2 else '白技'}未定名）"
def kind(x): e = {y['type'] for c in x['condition_groups'] for y in c['effects']}; return '加速' if 31 in e else '往前' if 22 in e else '提速' if 27 in e else '回復' if 9 in e else '能力'

def put(k, x, name, cat):
    name = OFFICIAL.get(k, name)
    s[k] = {'name': name, 'cat': cat, 'rarity': x['rarity'], 'sp': x.get('cost') if cat in ('white', 'gold', 'inherit') else None, 'icon': str(x['iconid']),
            'alternatives': [{'precondition': c.get('precondition') or '', 'condition': c['condition'], 'baseDuration': 10 ** 8 if c.get('base_time') == -1 else c.get('base_time', 0), 'effects': [{'type': e['type'], 'target': e.get('target') or 1, 'modifier': e.get('value', 0)} for e in c['effects']]} for c in x['condition_groups']]}
    done.append(k)
if __name__ == '__main__':
    done = []
    f = ROOT / 'data/skills.json'; s = json.loads(f.read_text('utf-8')); g = {str(x['id']): x for x in json.loads((ROOT / '.cache/gametora/skills.json').read_text('utf-8'))}
    for k, name in SOON.items():
        x = g[k]
        if x.get('name_tw'): print('台服已有譯名，請從 SOON 刪掉', k, x['name_tw']); continue
        put(k, x, name, CAT[x['rarity']])
        # 固有的繼承版掛在本體底下
        if x.get('gene_version'): put(str(x['gene_version']['id']), x['gene_version'], name, 'inherit')
    # 下面自動補：還沒譯名的角色（自帶、固有、進化）、支援卡技能和劇本進化
    cs = patch('character-cards', json.loads((ROOT / '.cache/gametora/character-cards.json').read_text('utf-8'))); cards = json.loads((ROOT / '.cache/gametora/support-cards.json').read_text('utf-8')); by = {x['card_id']: x for x in cs}
    want = {i for x in cs for t in ('innate', 'awakening') for i in x.get('skills_' + t) or []} | {i for x in cards if x['rarity'] > 1 for i in (x.get('event_skills') or []) + ((x.get('hints') or {}).get('hint_skills') or [])}
    for k in sorted(map(str, want)):
        if k not in s and k in g and not g[k].get('name_tw') and g[k]['rarity'] in (1, 2): put(k, g[k], general(k, g[k]), CAT[g[k]['rarity']])
    for x in cs:
        look = (x.get('title_tw') or x['title']).strip('[]')
        for i in x.get('skills_unique') or []:
            k = str(i)
            if k in s or k not in g or g[k].get('name_tw'): continue
            n = f'固有［{look}］' + ('' if g[k]['rarity'] == 5 else f"（{'未升星' if g[k]['rarity'] == 3 else '升星'}）"); put(k, g[k], n, 'unique')
            if g[k].get('gene_version'): put(str(g[k]['gene_version']['id']), g[k]['gene_version'], n, 'inherit')
    evo = {}
    for k, x in g.items():
        p = x.get('pre_evo') or {}; old = str(p.get('old'))
        if k in s or x.get('name_tw') or old not in s or not (p.get('card_id') in by or p.get('scenario_id') in SCEN): continue
        c = by.get(p.get('card_id')); evo.setdefault((old, (c.get('name_tw') or c['name_jp']) if c else SCEN[p['scenario_id']]), []).append(k)
    for (old, who), ks in evo.items():
        kinds = [kind(g[k]) for k in ks]; stem = s[old]['name'].split('（')[0]
        for j, k in enumerate(ks): put(k, g[k], f"{stem}（{who}進化{'' if len(ks) == 1 else '・' + kinds[j] + ('' if kinds.count(kinds[j]) == 1 else str(kinds[:j + 1].count(kinds[j])))}）", 'evo')
    same = {}
    for k, x in s.items(): same.setdefault((x['name'], x['cat']), []).append(k)
    for (n, c), ks in same.items():
        if len(ks) > 1 and set(ks) & set(done): print('同名要改', n, c, ks)
    f.write_text(json.dumps(s, ensure_ascii=False, separators=(',', ':')), 'utf-8', newline='')
    print(','.join(done))
