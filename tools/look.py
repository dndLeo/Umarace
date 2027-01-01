"""查某賽道的身距。用法: python tools/look.py <賽道ID> <跑法 nige|senkou|sasi|oikomi> [類別,類別] [筆數]"""
import json, sys
s = json.load(open('data/skills.json', encoding='utf-8')); r = json.load(open(f'data/results/{sys.argv[1]}.json'))[sys.argv[2]]
cats = (sys.argv[3] if len(sys.argv) > 3 else 'white,gold').split(','); n = int(sys.argv[4]) if len(sys.argv) > 4 else 20
for v, i in sorted(((v, i) for i, v in r.items() if s[i]['cat'] in cats), reverse=True)[:n]:
    print(i, s[i]['name'], *v, '|', s[i]['alternatives'][0]['condition'])
