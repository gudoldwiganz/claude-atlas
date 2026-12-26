#!/usr/bin/env python3
"""Chấm ĐỘ PHỦ cho câu "toàn bộ X" (eval/gold-full.jsonl), qua đúng API giao diện dùng.
So 3 đường: (A) ô tìm cũ: find k=40 rồi cắt 'món hợp' kiểu cũ (top-0.1) · (B) find k=all · (C) list <chữ>, lọc theo việc nếu đề có 'task'."""
import json, os, sys, urllib.parse, urllib.request
P = os.environ.get('ATLAS_PORT', '4747'); H = os.path.expanduser('~/.claude-atlas')
tok = open(f'{H}/token').read().strip()
def api(path): return json.load(urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{P}{path}', headers={'x-atlas-token': tok}), timeout=120))
def old_strong(hits):
    v = lambda h: h.get('rel') if h.get('rel') is not None else h.get('sim')
    top = next((v(h) for h in hits if v(h) is not None), None)
    if top is None: return hits
    cut = max(0.36, top - 0.1); return [h for i, h in enumerate(hits) if i < 3 or (v(h) or 0) >= cut]
tot = {'A': [0, 0], 'B': [0, 0], 'C': [0, 0]}
for line in open(os.path.join(os.path.dirname(__file__), 'gold-full.jsonl')):
    if not line.strip() or line.startswith('//'): continue
    g = json.loads(line); exp = set(g['expect']); q = urllib.parse.quote(g['q'])
    A = {h['invocation'] for h in old_strong(api(f'/api/find?q={q}&k=40'))}
    B = {h['invocation'] for h in api(f'/api/find?q={q}&k=2000')}
    try:
        L = api(f"/api/list?q={urllib.parse.quote(g['list'])}")
        C = {x['invocation'] for gr in L['groups'] if not g.get('task') or gr['id'] == g['task'] for x in gr['items']}
    except Exception: C = set()
    row = []
    for k, S in (('A', A), ('B', B), ('C', C)):
        hit = len(exp & S); tot[k][0] += hit; tot[k][1] += len(exp); row.append(f"{k} {hit}/{len(exp)}")
    miss = sorted(exp - C)
    print(f"  {' · '.join(row)}  {g['q'][:60]}{(' [' + g['task'] + ']') if g.get('task') else ''}{('  ⇐ list sót: ' + ', '.join(miss)) if miss else ''}")
print(' | '.join(f"{k}={v[0]}/{v[1]} ({v[0] / max(1, v[1]):.0%})" for k, v in tot.items()), " — A: ô tìm cũ (món hợp) · B: find lấy hết · C: list theo việc")
