"""補上台服還沒有譯名、但攻略要先用到的技能（下一個劇本的進化技能等），併進 data/skills.json。名稱用描述代替，不自己翻譯。
台服上線、GameTora 有譯名後，把 SOON 對應那行刪掉，再照 README 重產 skills.json。
用法: python -X utf8 tools/soon.py，再跑 IDS=<印出的編號> node tools/precompute.mjs 補算身距，最後 python -X utf8 tools/gametora.py cards"""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent; CAT = {1: 'white', 2: 'gold', 5: 'unique', 6: 'evo'}
SOON = {
    '412011': '我先失陪！（溫泉鄉進化）', '412021': '先發必勝（溫泉鄉進化）', '412041': '絕佳良機（溫泉鄉進化）', '412051': '真本事（溫泉鄉進化）',
    '412031': '被超車就往前（溫泉鄉進化）', '204001': '被超車就往前（金技，台服未定名）', '204002': '被超車就往前（白技，台服未定名）',
    '203992': '中盤位置前就往前（先行，台服未定名）', '204082': '上坡提速（先行，台服未定名）', '204061': '第 3 彎道往前（金技，台服未定名）', '204062': '第 3 彎道往前（白技，台服未定名）',
    '101141': 'To Our Vista', '111401111': '第 3 彎道大幅往前（迷人景致進化）', '111401211': '終盤加速兼往前（迷人景致進化）',
    '120061': '中盤中段提速（小栗帽固有，台服未定名）', '100603111': '中盤提速（小栗帽進化）', '100603211': '有馬紀念加速（小栗帽進化）', '100603221': '終盤大加速（小栗帽進化）',
}
def put(k, x, name, cat):
    s[k] = {'name': name, 'cat': cat, 'rarity': x['rarity'], 'sp': x.get('cost') if cat in ('white', 'gold', 'inherit') else None, 'icon': str(x['iconid']),
            'alternatives': [{'precondition': c.get('precondition') or '', 'condition': c['condition'], 'baseDuration': c.get('base_time', 0), 'effects': [{'type': e['type'], 'target': e.get('target') or 1, 'modifier': e.get('value', 0)} for e in c['effects']]} for c in x['condition_groups']]}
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
    f.write_text(json.dumps(s, ensure_ascii=False, separators=(',', ':')), 'utf-8', newline='')
    print(','.join(done))
