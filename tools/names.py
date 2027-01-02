"""從台服遊戲檔取官方名稱，補 GameTora 還沒有譯名（或寫錯）的技能、角色、衣裝，存成 data/names.json。遊戲檔常比 GameTora 早有名稱，還沒上線的也查得到。只讀取，不改遊戲檔。
  python -X utf8 tools/names.py "<遊戲資料夾>/komoeumamusume_Data/Persistent/master/master.mdb"
遊戲更新後重跑，再跑 tools/gametora.py 的 cards、chars，tools/roster.py、tools/soon.py。已經寫進攻略的舊名稱要跟著改。"""
import json, pathlib, re, sqlite3, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent; C = ROOT / '.cache/gametora'; FILE = ROOT / 'data/names.json'
KANA = re.compile('[\u3041-\u309f\u30a1-\u30fa\u30fc]')
# 遊戲檔也還沒有的角色，先用實馬在香港的中文馬名；遊戲檔有了就以遊戲檔為準。{角色ID: 名稱}
EXTRA = {1152: '滿樂時'}

def names(): return json.loads(FILE.read_text('utf-8')) if FILE.exists() else {'skills': {}, 'charas': {}, 'looks': {}}
def patch(kind, rows):
    """把官方名稱補進 GameTora 的角色、支援卡資料"""
    n = names()
    for x in rows if kind in ('character-cards', 'support-cards') else []:
        x['name_tw'] = x.get('name_tw') or n['charas'].get(str(x['char_id']))
        if kind == 'character-cards' and str(x['card_id']) in n['looks']: x['title_tw'] = f"[{n['looks'][str(x['card_id'])]}]"
    return rows

if __name__ == '__main__':
    read = lambda f: json.loads((C / f'{f}.json').read_text('utf-8')); db = sqlite3.connect(f'file:{pathlib.Path(sys.argv[1]).as_posix()}?mode=ro', uri=True)
    # text_data 的類別：5 衣裝、6 角色、47 技能
    text = lambda k: {i: t.strip('[]') if k == 5 else t for i, t in db.execute('select "index", text from text_data where category=?', (k,)) if not KANA.search(t)}
    look, who, skill = text(5), {**EXTRA, **text(6)}, text(47); cards = read('character-cards'); out = {'skills': {}, 'charas': {}, 'looks': {}}
    for x in read('skills'):
        for y in (x, x.get('gene_version') or {}):
            i = y.get('id'); old = x.get('name_tw')
            if i in skill and skill[i] != old: out['skills'][str(i)] = skill[i]
    # 遊戲裡真的同名的白技、金技（例如「氣勢如虹」），新的那招後面加註，網站才分得出來
    kind = {x['id']: x.get('rarity') for x in read('skills')}; seen = {}
    for i in kind: seen.setdefault(skill.get(i), []).append(i)
    for i in map(int, list(out['skills'])):
        if kind.get(i) in (1, 2) and any(j != i and kind[j] in (1, 2) for j in seen[skill[i]]): out['skills'][str(i)] += '（白技）' if kind[i] == 1 else '（金技）'
    for x in cards + read('support-cards'):
        i = x['char_id']
        if i in who and not x.get('name_tw'): out['charas'][str(i)] = who[i]
    for x in cards:
        i = x['card_id']
        if i in look and look[i] != (x.get('title_tw') or '').strip('[]'): out['looks'][str(i)] = look[i]
    FILE.write_text(json.dumps({k: dict(sorted(v.items(), key=lambda p: int(p[0]))) for k, v in out.items()}, ensure_ascii=False, indent='\t') + '\n', 'utf-8', newline='\n')
    print({k: len(v) for k, v in out.items()}, '；還沒有官方名的角色：', '、'.join(sorted({x['name_jp'] for x in cards if not x.get('name_tw') and x['char_id'] not in who})) or '無')
