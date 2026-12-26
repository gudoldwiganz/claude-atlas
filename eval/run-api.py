#!/usr/bin/env python3
"""Chấm tìm kiếm qua ĐÚNG API giao diện dùng (/api/find), trên các bộ đề eval/*.jsonl.
In: hit@1, hit@3, hit@5, MRR, và 'thấy' = món đúng nằm trong nhóm 'món hợp' giao diện hiện (cắt max(0.36, top-0.1), giữ ≥3)."""
import json, os, sys, urllib.parse, urllib.request, glob
H = os.path.expanduser('~/.claude-atlas'); P = os.environ.get('ATLAS_PORT', '4747')
tok = open(f'{H}/token').read().strip()
def find(q):
    r = urllib.request.Request(f'http://127.0.0.1:{P}/api/find?q={urllib.parse.quote(q)}&k=40', headers={'x-atlas-token': tok})
    return json.load(urllib.request.urlopen(r, timeout=120))
def strong(hits):
    v = lambda h: h.get('rel', h.get('sim'))
    top = next((v(h) for h in hits if v(h) is not None), None)
    if top is None: return hits
    cut = max(0.36, min(top - 0.1, 0.44))  # khớp ui.tsx splitRelevant (26/12)
    return [h for i, h in enumerate(hits) if i < 3 or (v(h) or 0) >= cut]
files = sys.argv[1:] or sorted(f for f in glob.glob(os.path.join(os.path.dirname(__file__), '*.jsonl')) if not f.endswith('gold-full.jsonl'))  # gold-full = đề ĐỘ PHỦ, chấm bằng run-recall.py
tot = {'n': 0, 'h1': 0, 'h3': 0, 'h5': 0, 'mrr': 0.0, 'seen': 0}; miss = []
for f in files:
    for line in open(f):
        if not line.strip() or line.startswith('//'): continue
        g = json.loads(line)
        if not g.get('expect'): continue
        hits = find(g['q']); inv = [h['invocation'] for h in hits]; exp = set(g['expect'])
        rank = next((i + 1 for i, x in enumerate(inv) if x in exp), None)
        sv = any(h['invocation'] in exp for h in strong(hits))
        tot['n'] += 1; tot['h1'] += rank == 1; tot['h3'] += bool(rank and rank <= 3); tot['h5'] += bool(rank and rank <= 5)
        tot['mrr'] += 1 / rank if rank else 0; tot['seen'] += sv
        if not rank or rank > 3 or not sv: miss.append(f"  {('#'+str(rank)) if rank else 'TRƯỢT':>6} {'' if sv else '(ẩn)'} {g['q']}  ⇒ top3: {', '.join(inv[:3])}")
n = tot['n']
print(f"{n} câu · hit@1 {tot['h1']/n:.0%} · hit@3 {tot['h3']/n:.0%} · hit@5 {tot['h5']/n:.0%} · MRR {tot['mrr']/n:.2f} · thấy trong 'món hợp' {tot['seen']/n:.0%}")
print('\n'.join(miss))
