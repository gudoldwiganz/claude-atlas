// Mốc 4–5: quẹt thẻ · so sánh hai món · nhóm theo project · bật hook gợi ý · AI gợi ý quy trình · đồ thị quan hệ.
import { useEffect, useMemo, useState } from 'react';
import { X, ArrowLeft, ArrowRight, ArrowDown, Sparkles, FolderKanban, Zap, GitCompare, Workflow, RefreshCw, Package, ArrowUpRight } from 'lucide-react';
import { api, type CatalogRes, type Detail, type Item, type Op } from './api';
import { KIND, KindBadge, KindIcon, SeenPill, usedCount, where } from './ui';

const btn = 'h-9 rounded-[11px] border border-line-strong bg-canvas px-3.5 text-[13px] font-medium text-ink hover:bg-hover';
const primary = 'h-9 rounded-[11px] bg-accent px-3.5 text-[13px] font-medium text-white shadow-[0_6px_16px_-8px_rgba(52,64,90,.55)] hover:bg-[#2a3449] disabled:opacity-50';

// ───────────── Quẹt thẻ: ← giữ · → chỉ hiện tên · ↓ tắt hẳn ─────────────
export function SwipeDeck({ items, onClose, onReview }: { items: Item[]; onClose: () => void; onReview: (ops: Op[]) => void }) {
  const [i, setI] = useState(0);
  const [ops, setOps] = useState<Op[]>([]);
  const [anim, setAnim] = useState<'' | 'l' | 'r' | 'd'>('');
  const [d, setD] = useState<Detail>();
  const cur = items[i];
  useEffect(() => { setD(undefined); if (cur) api.item(cur.id).then(setD).catch(() => {}); }, [cur?.id]);
  const decide = (kind: 'keep' | 'name-only' | 'off') => {
    if (!cur) return;
    setAnim(kind === 'keep' ? 'l' : kind === 'name-only' ? 'r' : 'd');
    setTimeout(() => {
      if (kind !== 'keep') setOps((o) => [...o, { type: 'skill_override', name: cur.invocation.replace(/^\//, ''), value: kind }]);
      setI((x) => x + 1); setAnim('');
    }, 160);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') decide('keep'); if (e.key === 'ArrowRight') decide('name-only'); if (e.key === 'ArrowDown') { e.preventDefault(); decide('off'); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  const fly = anim === 'l' ? 'translate(-120px,0) rotate(-6deg)' : anim === 'r' ? 'translate(120px,0) rotate(6deg)' : anim === 'd' ? 'translate(0,80px)' : 'none';
  return (
    <div className="fade-in fixed inset-0 z-50 grid place-items-center bg-[#211d18]/35 p-6">
      <div className="w-[min(560px,100%)]">
        <div className="mb-3 flex items-center justify-between text-white">
          <div className="text-[14px] font-medium">Dọn nhanh · {Math.min(i + 1, items.length)}/{items.length}</div>
          <button onClick={onClose} className="rounded-lg p-1.5 hover:bg-canvas/10" aria-label="Đóng"><X size={18} /></button>
        </div>
        {cur ? (
          <div className="rounded-[24px] bg-canvas p-7 shadow-[0_30px_80px_-20px_rgba(22,24,29,.45)] transition-all duration-150" style={{ transform: fly, opacity: anim ? 0 : 1 }}>
            <div className="flex items-center gap-2"><KindBadge kind={cur.kind} /><span className="text-[12.5px] text-ink-3">{where(cur)}</span><span className="ml-auto"><SeenPill l={cur.status.listing} /></span></div>
            <h3 className="mt-3 break-all font-mono text-[20px] font-semibold">{cur.invocation}</h3>
            <p className="mt-3 text-[14px] leading-[1.6] text-ink-2">{d?.knowledge?.summary ?? cur.description}</p>
            <div className="mt-4 text-[12.5px] text-ink-3">{usedCount(cur) ? `đã dùng ${usedCount(cur)} lần` : 'chưa từng dùng'}{cur.usage?.verdict === 'drop' ? ' · lâu không dùng' : ''}</div>
            <div className="mt-6 grid grid-cols-3 gap-2">
              <button onClick={() => decide('keep')} className={btn}><ArrowLeft size={14} className="mr-1 inline" />Giữ</button>
              <button onClick={() => decide('name-only')} className={primary}>Chỉ hiện tên<ArrowRight size={14} className="ml-1 inline" /></button>
              <button onClick={() => decide('off')} className={btn}>Tắt hẳn<ArrowDown size={14} className="ml-1 inline" /></button>
            </div>
            <p className="mt-3 text-center text-[11.5px] text-ink-3">phím ← giữ · → chỉ hiện tên · ↓ tắt — chưa ghi gì cho tới khi anh xem trước</p>
          </div>
        ) : (
          <div className="rounded-[24px] bg-canvas p-7 text-center shadow-xl">
            <div className="text-[17px] font-semibold">Xong {items.length} món</div>
            <p className="mt-1 text-[13.5px] text-ink-2">{ops.length} thay đổi đang chờ xem trước.</p>
            <div className="mt-5 flex justify-center gap-2"><button onClick={onClose} className={btn}>Bỏ hết</button><button disabled={!ops.length} onClick={() => onReview(ops)} className={primary}>Xem trước {ops.length} thay đổi</button></div>
          </div>
        )}
      </div>
    </div>
  );
}

// ───────────── So sánh hai món ─────────────
export function CompareDialog({ a, b, onClose }: { a: string; b: string; onClose: () => void }) {
  const [da, setA] = useState<Detail>(); const [db, setB] = useState<Detail>();
  useEffect(() => { api.item(a).then(setA); api.item(b).then(setB); }, [a, b]);
  const rows: Array<[string, (d: Detail) => React.ReactNode]> = [
    ['Nơi', (d) => where(d.item)], ['Mô tả', (d) => d.knowledge?.summary ?? d.item.description],
    ['Khi nào dùng', (d) => d.knowledge?.whenToUse?.join(' · ') || '—'], ['Khi nào không', (d) => d.knowledge?.whenNotToUse?.join(' · ') || '—'],
    ['Đã dùng', (d) => (d.item.usage ? d.item.usage.typed + d.item.usage.auto + (d.item.usage.lifetime ?? 0) : 0)],
    ['Claude thấy', (d) => <SeenPill l={d.item.status.listing} />], ['Tốn ngữ cảnh', (d) => `~${d.item.tokens?.alwaysOn ?? '?'} / ~${d.item.tokens?.onInvoke ?? '?'} token`],
    ['Nội dung', (d) => (d.body ? `${d.body.length.toLocaleString('vi-VN')} ký tự` : '—')],
  ];
  return (
    <div className="fade-in fixed inset-0 z-50 grid place-items-center bg-[#211d18]/30 p-6" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="pop-in scroll max-h-[86vh] w-[min(900px,100%)] overflow-y-auto rounded-[22px] bg-canvas shadow-2xl">
        <div className="flex items-center gap-2 border-b border-line px-6 py-4"><GitCompare size={18} className="text-accent" /><h3 className="text-[17px] font-semibold">So sánh</h3><button onClick={onClose} className="ml-auto rounded-lg p-1.5 text-ink-3 hover:bg-hover" aria-label="Đóng"><X size={16} /></button></div>
        {!da || !db ? <div className="m-6 h-40 animate-pulse rounded-xl bg-hover" /> : (
          <table className="w-full text-[13px]">
            <thead><tr className="border-b border-line"><th className="w-36 px-6 py-3 text-left font-medium text-ink-3"></th>{[da, db].map((d) => <th key={d.item.id} className="px-4 py-3 text-left font-mono text-[13px] font-semibold">{d.item.invocation}</th>)}</tr></thead>
            <tbody>{rows.map(([label, f]) => <tr key={label} className="border-b border-line align-top last:border-0"><td className="px-6 py-3 text-ink-3">{label}</td><td className="px-4 py-3 leading-[1.55] text-ink-2">{f(da)}</td><td className="px-4 py-3 leading-[1.55] text-ink-2">{f(db)}</td></tr>)}</tbody>
          </table>
        )}
        {da && db && da.body === db.body && <p className="px-6 pb-5 text-[13px] text-[#4c6a4f]">Nội dung giống hệt nhau — giữ một bản là đủ.</p>}
      </div>
    </div>
  );
}

// ───────────── Nhóm theo project: món ghim ⭐ giữ đủ mô tả, phần còn lại chỉ hiện tên TRONG project đó ─────────────
export function ProjectGroups({ cat, pins, onReview }: { cat: CatalogRes; pins: Set<string>; onReview: (ops: Op[]) => void }) {
  const [proj, setProj] = useState(cat.projects[0] ?? '');
  const own = cat.items.filter((i) => (i.kind === 'skill' || i.kind === 'command') && i.scope === 'user');
  const keep = own.filter((i) => pins.has(i.id));
  const rest = own.filter((i) => !pins.has(i.id));
  if (!cat.projects.length) return null;
  return (
    <section className="card p-5">
      <div className="mb-1 flex items-center gap-2"><FolderKanban size={16} className="text-accent" /><h3 className="text-[15px] font-semibold">Bộ đồ cho từng project</h3></div>
      <p className="mb-4 text-[13px] text-ink-2">Trong project được chọn, chỉ những món anh <b className="font-semibold text-ink">ghim ⭐</b> giữ đủ mô tả; {rest.length} skill còn lại chỉ hiện tên — ghi vào <code className="font-mono">.claude/settings.local.json</code> của riêng project đó (không commit, không ảnh hưởng project khác).</p>
      <div className="flex flex-wrap items-center gap-2">
        <select value={proj} onChange={(e) => setProj(e.target.value)} aria-label="Chọn project" className="h-9 max-w-[420px] rounded-[11px] border border-line-strong bg-canvas px-3 text-[13px]">
          {cat.projects.map((p) => <option key={p} value={p}>{p.replace(/^\/Users\/[^/]+/, '~')}</option>)}
        </select>
        <button disabled={!keep.length || !proj} onClick={() => onReview(rest.map((i) => ({ type: 'skill_override', name: i.invocation.replace(/^\//, ''), value: 'name-only', file: `${proj}/.claude/settings.local.json` })))} className={primary}>Áp bộ {keep.length} món ghim</button>
        {!keep.length && <span className="text-[12.5px] text-ink-3">Ghim vài món ruột trước (nút ⭐ trên trang chi tiết).</span>}
      </div>
    </section>
  );
}

// ───────────── Hook gợi ý skill theo từng câu ─────────────
export function HookToggle({ cat, onReview }: { cat: CatalogRes; onReview: (ops: Op[]) => void }) {
  return (
    <section className="card flex flex-wrap items-center gap-4 p-5">
      <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-accent-soft text-accent"><Zap size={19} /></span>
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-semibold">Gợi ý skill theo từng câu anh gõ {cat.hookOn && <span className="ml-1 rounded-[7px] bg-[#e8eee6] px-1.5 py-0.5 text-[11.5px] font-medium text-[#4c6a4f]">Đang bật</span>}</div>
        <p className="mt-0.5 text-[13px] text-ink-2">Mỗi câu anh gõ, Atlas đưa cho Claude tối đa 3 món đã cài thật sự hợp (mô tả đầy đủ). Atlas tắt hay chậm thì im lặng — không bao giờ chặn câu của anh.</p>
      </div>
      <button onClick={() => onReview([{ type: 'atlas_hook', enabled: !cat.hookOn, command: cat.hookCommand }])} className={cat.hookOn ? btn : primary}>{cat.hookOn ? 'Tắt gợi ý' : 'Bật gợi ý'}</button>
    </section>
  );
}

// ───────────── AI gợi ý quy trình (trong ⌘K) ─────────────
export function WorkflowPanel({ q, onOpen }: { q: string; onOpen: (id: string) => void }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'err'>('idle');
  const [res, setRes] = useState<{ steps: Array<{ invocation: string; id?: string; kind: string; why: string; how: string }>; note: string }>();
  useEffect(() => { setState('idle'); setRes(undefined); }, [q]);
  const go = async () => { setState('busy'); try { setRes(await api.recommend(q)); setState('done'); } catch { setState('err'); } };
  if (!q.trim()) return null;
  return (
    <div className="mx-1.5 mb-1.5 rounded-[14px] border border-line bg-panel p-3">
      {state === 'idle' && <button onClick={go} className="flex w-full items-center gap-2 text-left text-[13px] font-medium text-ink"><Workflow size={15} className="text-accent" />Gợi ý quy trình cho việc này <span className="font-normal text-ink-3">— AI ghép các món đã cài theo thứ tự (~10 giây)</span></button>}
      {state === 'busy' && <div className="flex items-center gap-2 text-[13px] text-ink-2"><RefreshCw size={14} className="animate-spin" />Đang ghép quy trình từ các món đã cài…</div>}
      {state === 'err' && <div className="text-[13px] text-[#94493a]">Chưa ghép được — thử lại sau.</div>}
      {state === 'done' && res && (
        <ol className="space-y-2">
          {res.steps.map((s, k) => (
            <li key={k} className="flex gap-3">
              <span className="tnum grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent text-[12px] font-semibold text-white">{k + 1}</span>
              <button onClick={() => s.id && onOpen(s.id)} className="min-w-0 text-left">
                <div className="font-mono text-[13px] font-medium text-ink hover:text-accent">{s.invocation}</div>
                <div className="text-[12.5px] text-ink-2">{s.why}{s.how ? ` · ${s.how}` : ''}</div>
              </button>
            </li>
          ))}
          {!res.steps.length && <li className="text-[13px] text-ink-3">Không ghép được quy trình nào từ đồ đã cài.</li>}
          {res.note && <li className="pt-1 text-[12.5px] text-ink-3">{res.note}</li>}
        </ol>
      )}
    </div>
  );
}

// ───────────── Đồ thị quan hệ: plugin → các món bên trong, món trùng / bị che ─────────────
export function GraphView({ cat, onOpen }: { cat: CatalogRes; onOpen: (id: string) => void }) {
  const kidsOf = (id: string) => cat.contains.filter(([p]) => p === id).length;
  const plugins = useMemo(() => cat.items.filter((i) => i.kind === 'plugin' && kidsOf(i.id) > 0).sort((a, b) => kidsOf(b.id) - kidsOf(a.id)), [cat]);
  const [sel, setSel] = useState(plugins[0]?.id);
  const [hover, setHover] = useState<string>();
  const center = cat.items.find((i) => i.id === sel);
  const ORDER = ['skill', 'command', 'agent', 'hook', 'mcp', 'output_style', 'lsp'];
  const kids = (cat.contains.filter(([p]) => p === sel).map(([, c]) => cat.items.find((i) => i.id === c)).filter(Boolean) as Item[])
    .sort((a, b) => (ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)) || a.invocation.localeCompare(b.invocation));
  const ids = new Set(kids.map((k) => k.id));
  const extra = cat.rels.filter((r) => (r.type === 'duplicate_of' || r.type === 'shadows') && ids.has(r.from) && ids.has(r.to));

  // Cây toả tròn: tâm (plugin) → trạm theo loại (vòng trong) → từng món (vòng ngoài, nhãn xoay hướng ra).
  const S = 920, c = S / 2, r1 = 118, r2 = kids.length > 40 ? 262 : 232;
  const kinds = [...new Set(kids.map((k) => k.kind))];
  const GAP = kinds.length > 1 ? 1.6 : 0;
  const slots = kids.length + GAP * kinds.length;
  const P = (a: number, r: number) => [c + r * Math.cos(a), c + r * Math.sin(a)] as const;
  let cursor = GAP / 2; let prev = '';
  const leaf = new Map<string, { a: number; kind: string }>();
  for (const k of kids) { if (prev && k.kind !== prev) cursor += GAP; prev = k.kind; leaf.set(k.id, { a: ((cursor + 0.5) / slots) * Math.PI * 2 - Math.PI / 2, kind: k.kind }); cursor++; }
  const hubs = kinds.map((kind) => { const as = kids.filter((k) => k.kind === kind).map((k) => leaf.get(k.id)!.a); return { kind, a: as.reduce((s, x) => s + x, 0) / as.length, n: as.length, a0: Math.min(...as), a1: Math.max(...as) }; });
  const hubOf = new Map(hubs.map((h) => [h.kind, h]));
  const fs = kids.length > 60 ? 10.5 : 11.5;
  const lit = (id: string, kind: string) => !hover || hover === id || hover === `hub:${kind}`;
  const kindLit = (kind: string) => !hover || hover === `hub:${kind}` || leaf.get(hover)?.kind === kind;
  const arc = (a0: number, a1: number, r: number) => { const [x0, y0] = P(a0, r), [x1, y1] = P(a1, r); return `M${x0},${y0} A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1},${y1}`; };

  return (
    <div className="grid gap-5 px-9 pb-10 pt-5 xl:grid-cols-[270px_minmax(0,1fr)]">
      <div className="card scroll max-h-[860px] overflow-y-auto p-2.5">
        <div className="px-3 pb-2 pt-1 text-[11px] font-medium uppercase tracking-[0.14em] text-ink-3">{plugins.length} plugin</div>
        {plugins.map((p) => (
          <button key={p.id} onClick={() => { setSel(p.id); setHover(undefined); }} className={`flex w-full items-center gap-2.5 rounded-full px-3 py-2 text-left text-[13px] transition-colors ${sel === p.id ? 'bg-accent font-medium text-white' : 'text-ink-2 hover:bg-panel hover:text-ink'}`}>
            <Package size={15} className={sel === p.id ? 'text-[#e3c38a]' : 'text-ink-3'} /><span className="min-w-0 flex-1 truncate">{p.name}</span><span className={`tnum text-[12px] ${sel === p.id ? 'text-white/70' : 'text-ink-3'}`}>{kidsOf(p.id)}</span>
          </button>
        ))}
      </div>
      <div className="card relative overflow-hidden p-0">
        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(520px 520px at 50% 55%, #fbf5ec 0%, #f8f1e6 45%, transparent 75%)' }} />
        {center && (<>
          <div className="relative flex flex-wrap items-start justify-between gap-3 px-7 pt-6">
            <div><div className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-3">Bên trong plugin</div><h2 className="mt-1 text-[26px]">{center.name}</h2><p className="mt-0.5 text-[13px] text-ink-2">{kids.length} món · {hubs.map((h) => `${h.n} ${KIND[h.kind]?.label.toLowerCase() ?? h.kind}`).join(' · ')}</p></div>
            <button onClick={() => onOpen(center.id)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong bg-canvas px-4 text-[13px] font-medium text-ink transition-colors hover:bg-hover">Xem plugin<ArrowUpRight size={14} /></button>
          </div>
          <svg viewBox={`0 0 ${S} ${S}`} className="relative mx-auto block w-full max-w-[880px]" role="img" aria-label={`Cây quan hệ của ${center.name}`} onMouseLeave={() => setHover(undefined)}>
            <defs>
              <radialGradient id="g-core" cx="50%" cy="40%" r="60%"><stop offset="0%" stopColor="#4a5878" /><stop offset="100%" stopColor="#262f43" /></radialGradient>
              <filter id="g-soft" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#3c2d1e" floodOpacity=".18" /></filter>
            </defs>
            {[r1, r2].map((r) => <circle key={r} cx={c} cy={c} r={r} fill="none" stroke="#e6dccd" strokeDasharray="2 6" />)}
            {hubs.map((h) => <path key={`arc-${h.kind}`} d={arc(h.a0 - 0.015, h.a1 + 0.015, r2 - 16)} fill="none" stroke={KIND[h.kind]?.dot ?? '#9a8f82'} strokeWidth="4" strokeLinecap="round" opacity={kindLit(h.kind) ? 0.7 : 0.15} />)}
            {hubs.map((h) => { const [x, y] = P(h.a, r1); const [mx, my] = P(h.a + 0.25, r1 * 0.5); return <path key={`l-${h.kind}`} d={`M${c},${c} Q${mx},${my} ${x},${y}`} fill="none" stroke={KIND[h.kind]?.dot ?? '#9a8f82'} strokeWidth={2 + Math.min(4, h.n / 8)} strokeLinecap="round" opacity={kindLit(h.kind) ? 0.5 : 0.1} />; })}
            {kids.map((k) => {
              const L = leaf.get(k.id)!; const h = hubOf.get(k.kind)!; const [x0, y0] = P(h.a, r1); const rm = (r1 + r2) / 2; const [c1x, c1y] = P(h.a, rm); const [c2x, c2y] = P(L.a, rm); const [x1, y1] = P(L.a, r2);
              return <path key={`e-${k.id}`} d={`M${x0},${y0} C${c1x},${c1y} ${c2x},${c2y} ${x1},${y1}`} fill="none" stroke={KIND[k.kind]?.dot ?? '#9a8f82'} strokeWidth={hover === k.id ? 2.2 : 1.1} opacity={lit(k.id, k.kind) ? (hover ? 0.9 : 0.4) : 0.07} />;
            })}
            {extra.map((r, i) => { const a = leaf.get(r.from), b = leaf.get(r.to); if (!a || !b) return null; const [x0, y0] = P(a.a, r2 - 6), [x1, y1] = P(b.a, r2 - 6); const [qx, qy] = P((a.a + b.a) / 2, r1 * 0.9); return <path key={`x-${i}`} d={`M${x0},${y0} Q${qx},${qy} ${x1},${y1}`} fill="none" stroke="#b8664f" strokeDasharray="4 4" strokeWidth="1.4" opacity={hover ? 0.25 : 0.8} />; })}
            {kids.map((k) => {
              const L = leaf.get(k.id)!; const K = KIND[k.kind] ?? KIND.output_style; const [x, y] = P(L.a, r2); const deg = (L.a * 180) / Math.PI; const left = Math.cos(L.a) < 0;
              const label = k.invocation.replace(/^[/@]/, '').split(':').pop()!; const t = label.length > 24 ? label.slice(0, 23) + '…' : label;
              return (
                <g key={k.id} onClick={() => onOpen(k.id)} onMouseEnter={() => setHover(k.id)} className="cursor-pointer" opacity={lit(k.id, k.kind) ? 1 : 0.28}>
                  <title>{k.invocation}{k.description ? ` — ${k.description}` : ''}</title>
                  <circle cx={x} cy={y} r={hover === k.id ? 7 : 5} fill={K.dot} stroke="#fffdf9" strokeWidth="2" />
                  <text transform={`translate(${x},${y}) rotate(${left ? deg + 180 : deg})`} x={left ? -12 : 12} dy="0.34em" textAnchor={left ? 'end' : 'start'} fontSize={fs} fill={hover === k.id ? '#211d18' : '#5c554c'} fontWeight={hover === k.id ? 600 : 400} fontFamily="ui-monospace, 'SF Mono', Menlo, monospace">{t}</text>
                </g>
              );
            })}
            {hubs.map((h) => {
              const [x, y] = P(h.a, r1); const K = KIND[h.kind] ?? KIND.output_style; const txt = `${K.label} ${h.n}`; const w = txt.length * 7 + 22;
              return (
                <g key={`h-${h.kind}`} onMouseEnter={() => setHover(`hub:${h.kind}`)} filter="url(#g-soft)">
                  <rect x={x - w / 2} y={y - 13} width={w} height="26" rx="13" fill="#fffdf9" stroke={K.dot} strokeWidth="1.5" />
                  <text x={x} y={y} dy="0.35em" textAnchor="middle" fontSize="12" fontWeight="600" fill={K.text}>{txt}</text>
                </g>
              );
            })}
            <g onClick={() => onOpen(center.id)} className="cursor-pointer" filter="url(#g-soft)">
              <circle cx={c} cy={c} r="54" fill="url(#g-core)" />
              <circle cx={c} cy={c} r="61" fill="none" stroke="#c39a4f" strokeWidth="1.2" opacity=".7" />
              <text x={c} y={c - 6} textAnchor="middle" fontSize="10.5" fill="#e3c38a" letterSpacing="1.5">PLUGIN</text>
              <text x={c} y={c + 13} textAnchor="middle" fontSize="15" fill="#fffdf9" fontFamily="Newsreader, Georgia, serif">{center.name.length > 14 ? center.name.slice(0, 13) + '…' : center.name}</text>
            </g>
          </svg>
          <div className="relative flex flex-wrap gap-4 px-7 pb-6 text-[12px] text-ink-2">
            {hubs.map((h) => <span key={h.kind} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: KIND[h.kind]?.dot }} />{KIND[h.kind]?.label}</span>)}
            {extra.length > 0 && <span className="flex items-center gap-1.5"><i className="h-0 w-5 border-t-2 border-dashed border-[#b8664f]" />trùng nội dung / bị che</span>}
            <span className="ml-auto text-ink-3">Rê chuột để soi một nhánh · bấm để mở chi tiết</span>
          </div>
        </>)}
      </div>
    </div>
  );
}

export { Sparkles };
