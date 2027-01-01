"""「技能配置推薦」選角色、選卡用的小圖：data/roster.json 的全部角色、data/cards.json 的全部支援卡，存成 data/thumbs/{編號}.webp。只補沒有的，新角色新卡上線後再跑一次。
  python -X utf8 tools/thumbs.py <資源索引.db> <遊戲的 dat 資料夾>      參數同 icons.py，只讀取遊戲檔
"""
import json, pathlib, sqlite3, sys
import UnityPy
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / 'data/thumbs'; OUT.mkdir(exist_ok=True)
read = lambda p: json.loads((ROOT / p).read_text('utf-8'))
db = sqlite3.connect(f'file:{pathlib.Path(sys.argv[1]).as_posix()}?mode=ro', uri=True); dat = pathlib.Path(sys.argv[2])
dress = {c['card_id']: c['costume'] for c in read('.cache/gametora/character-cards.json')}; bad = []; new = 0
todo = [(x['id'], f"chara/chr{x['id'] // 100}/chr_icon_{x['id'] // 100}_{dress[x['id']]}_01") for x in read('data/roster.json').values()] + [(int(c), f'supportcard/support{c}/support_card_s_{c}') for c in read('data/cards.json')]
for i, path in todo:
    if (OUT / f'{i}.webp').exists(): continue
    row = db.execute('select h from a where n = ?', (path,)).fetchone(); f = row and dat / row[0][:2] / row[0]
    img = next((o.read().image for o in UnityPy.load(str(f)).objects if o.type.name == 'Texture2D'), None) if f and f.exists() else None
    if img: img.convert('RGBA').resize((96, round(96 * img.height / img.width))).save(OUT / f'{i}.webp', quality=72); new += 1
    else: bad.append(i)
print('新增', new, '張，共', sum(f.stat().st_size for f in OUT.glob('*.webp')) // 1024, 'KB；遊戲檔裡沒有的', len(bad), '張', *bad[:60])
