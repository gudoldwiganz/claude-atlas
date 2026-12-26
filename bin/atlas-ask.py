#!/usr/bin/env python3
"""Tra tủ đồ qua server Atlas đang chạy (thấy cả Kho tham khảo, bộ cài, bước làm, nhãn trả phí).
   atlas-ask.py find "<câu>" [kind]   tìm theo NGHĨA (mặc định 30 món; K=all để lấy hết)
   atlas-ask.py list "<tên/chữ>" [kind]  LIỆT KÊ ĐỦ mọi món có chữ đó, gom theo việc — dùng khi hỏi "toàn bộ / mọi / liệt kê"
   atlas-ask.py show <id>  ·  atlas-ask.py refs"""
import json, os, sys, urllib.parse, urllib.request
P = os.environ.get('ATLAS_PORT', '4747')
H = os.path.expanduser('~/.claude-atlas')
def api(path):
    t = open(f'{H}/token').read().strip()
    req = urllib.request.Request(f'http://127.0.0.1:{P}{path}', headers={'x-atlas-token': t})
    return json.load(urllib.request.urlopen(req, timeout=60))
a = sys.argv[1:]
if a[:1] == ['find'] and len(a) >= 2:
    q = urllib.parse.quote(a[1]); kind = f'&kind={a[2]}' if len(a) > 2 else ''
    for x in api(f'/api/find?q={q}&k={(lambda k: "2000" if k == "all" else k)(os.environ.get("K", "30"))}{kind}'):
        b = x.get('pluginId') or (x.get('ref') or {}).get('label') or (x.get('origin') or '').rstrip('/').rsplit('/', 1)[-1] or 'món lẻ'
        paid = f" 💰{x['paid']}" if x.get('paid') else ''
        print(f"{x['invocation']}\t[{x['kind']}] việc={x.get('task', '?')} bộ={b} bước={x.get('stage', '?')} hợp={round((x.get('sim') or 0) * 100)}%{paid}\t{x.get('vi') or (x.get('description') or '')[:160]}\tid={x['id']}")
elif a[:1] == ['list'] and len(a) >= 2:
    q = urllib.parse.quote(a[1]); kind = f'&kind={a[2]}' if len(a) > 2 else ''
    d = api(f'/api/list?q={q}{kind}')
    print(f"# \"{a[1]}\" — {d['total']} món ({d.get('inName', 0)} có chữ trong tên). Gom theo việc:")
    paid = [x for g in d['groups'] for x in g['items'] if x.get('paid')]
    if paid: print("# 💰 CÓ PHẦN TRẢ PHÍ (phải nêu HẾT trong câu trả lời): " + " · ".join(f"{x['invocation']} ({x['paid']})" for x in paid))
    for g in d['groups']:
        print(f"\n## {g['emoji']} {g['label']} ({len(g['items'])})")
        for x in g['items']:
            paid = f" 💰{x['paid']}" if x.get('paid') else ''
            print(f"{x['invocation']}\t[{x['kind']}]{paid}\t{x.get('vi') or (x.get('description') or '')[:150]}")
elif a[:1] == ['show'] and len(a) == 2:
    d = api(f'/api/item/{a[1]}'); i = d['item']
    print(json.dumps({'invocation': i.get('invocation'), 'kind': i['kind'], 'description': i.get('description'), 'knowledge': d.get('knowledge'),
                      'origin': i.get('origin'), 'meta': {k: v for k, v in i.get('meta', {}).items() if k in ('category', 'refStatus', 'install', 'url')}},
                     ensure_ascii=False, indent=1)[:6000])
elif a[:1] == ['refs']:
    for x in json.load(open(f'{H}/references.json'))['items']:
        print(f"{x['name']}\t{x['category']}\t{x.get('status', '')}\t{x['url']}")
else:
    print(__doc__); sys.exit(1)
