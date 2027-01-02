"""從台服遊戲檔取出攻略角色的頭像和支援卡縮圖，存成 data/icons/{衣裝或卡片編號}.webp，對照表存 data/icons.json。圖檔名用的是 costume（活動衣裝和卡片編號不同）。攻略新增角色、換卡後先打包一次（會記下用到哪些卡），再跑這個，再打包。
  python -X utf8 tools/icons.py <資源索引.db> <遊戲的 dat 資料夾>
索引是 SQLite，表 a 要有 n（資源名稱）和 h（檔名）。只讀取，不改遊戲檔。需要 UnityPy、Pillow。
"""
import io, json, pathlib, re, sqlite3, sys
import UnityPy
from names import patch
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / 'data/icons'
cards = patch('character-cards', json.loads((ROOT / '.cache/gametora/character-cards.json').read_text('utf-8')))
db = sqlite3.connect(f'file:{pathlib.Path(sys.argv[1]).as_posix()}?mode=ro', uri=True); dat = pathlib.Path(sys.argv[2])
who = {(m[1], m[3]) for f in (ROOT / 'src/events').glob('*.ts') for m in re.finditer(r"name: '([^']+)', look: (['\"])(.+?)\2, style:", f.read_text('utf-8'))}
OUT.mkdir(exist_ok=True); ids = {}; bad = []
def grab(path, size, to):
    row = db.execute('select h from a where n = ?', (path,)).fetchone()
    img = row and next((o.read().image for o in UnityPy.load(str(dat / row[0][:2] / row[0])).objects if o.type.name == 'Texture2D'), None)
    if img: img.convert('RGBA').resize((size, round(size * img.height / img.width))).save(OUT / f'{to}.webp', quality=82)
    return bool(img)
for name, look in sorted(who):
    hit = [(c['card_id'], c['costume']) for c in cards if c.get('name_tw') == name and (c.get('title_tw') or '').strip('[]') == look]
    if len(hit) != 1: bad.append(f'{name}（{look}）對到 {len(hit)} 個衣裝'); continue
    i, k = hit[0]; n = f'chr_icon_{i // 100}_{k}_01'
    if not grab(f'chara/chr{i // 100}/{n}', 128, i): bad.append(f'{name}（{look}）遊戲檔裡沒有 {n}'); continue
    ids[f'{name}|{look}'] = i
for c in json.loads((ROOT / 'node_modules/.cache/cards-used.json').read_text('utf-8')):
    if grab(f'supportcard/support{c}/support_card_s_{c}', 144, c): ids[str(c)] = c
    else: bad.append(f'支援卡 {c} 遊戲檔裡沒有圖')
# 台服還沒上線的先用 GameTora 的圖，遊戲檔有了就會自動換掉；還沒有時留著舊的
used = {f'{n}|{l}' for n, l in who} | set(map(str, json.loads((ROOT / 'node_modules/.cache/cards-used.json').read_text('utf-8'))))
for k, i in json.loads((ROOT / 'data/icons.json').read_text('utf-8')).items():
    if k in used and k not in ids and (OUT / f'{i}.webp').exists(): ids[k] = i
for f in OUT.glob('*.webp'):
    if int(f.stem) not in ids.values(): f.unlink()
(ROOT / 'data/icons.json').write_text(json.dumps(ids, ensure_ascii=False, indent=0, sort_keys=True) + '\n', 'utf-8')
print('圖片', len(ids), '張，共', sum(f.stat().st_size for f in OUT.glob('*.webp')) // 1024, 'KB', *bad, sep='\n' if bad else ' ')
