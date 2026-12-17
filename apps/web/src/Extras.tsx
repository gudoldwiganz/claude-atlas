// Mốc 4–5: quẹt thẻ · so sánh hai món · nhóm theo project · bật hook gợi ý · AI gợi ý quy trình · đồ thị quan hệ.
import { useEffect, useMemo, useState } from 'react';
import { X, ArrowLeft, ArrowRight, ArrowDown, Sparkles, FolderKanban, Zap, GitCompare, Workflow, RefreshCw } from 'lucide-react';
import { api, type CatalogRes, type Detail, type Item, type Op } from './api';
import { KIND, KindBadge, KindIcon, SeenPill, usedCount, where } from './ui';

const btn = 'h-9 rounded-[11px] border border-line-strong bg-white px-3.5 text-[13px] font-medium text-ink hover:bg-hover';
const primary = 'h-9 rounded-[11px] bg-accent px-3.5 text-[13px] font-medium text-white shadow-[0_6px_16px_-8px_rgba(62,159,118,.8)] hover:bg-[#368d68] disabled:opacity-50';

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
    <div className="fade-in fixed inset-0 z-50 grid place-items-center bg-[#16181d]/35 p-6">
      <div className="w-[min(560px,100%)]">
        <div className="mb-3 flex items-center justify-between text-white">
          <div className="text-[14px] font-medium">Dọn nhanh · {Math.min(i + 1, items.length)}/{items.length}</div>
          <button onClick={onClose} className="rounded-lg p-1.5 hover:bg-white/10" aria-label="Đóng"><X size={18} /></button>
        </div>
        {cur ? (
          <div className="rounded-[24px] bg-white p-7 shadow-[0_30px_80px_-20px_rgba(22,24,29,.45)] transition-all duration-150" style={{ transform: fly, opacity: anim ? 0 : 1 }}>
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
          <div className="rounded-[24px] bg-white p-7 text-center shadow-xl">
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
    <div className="fade-in fixed inset-0 z-50 grid place-items-center bg-[#16181d]/30 p-6" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="pop-in scroll max-h-[86vh] w-[min(900px,100%)] overflow-y-auto rounded-[22px] bg-white shadow-2xl">
        <div className="flex items-center gap-2 border-b border-line px-6 py-4"><GitCompare size={18} className="text-accent" /><h3 className="text-[17px] font-semibold">So sánh</h3><button onClick={onClose} className="ml-auto rounded-lg p-1.5 text-ink-3 hover:bg-hover" aria-label="Đóng"><X size={16} /></button></div>
        {!da || !db ? <div className="m-6 h-40 animate-pulse rounded-xl bg-hover" /> : (
          <table className="w-full text-[13px]">
            <thead><tr className="border-b border-line"><th className="w-36 px-6 py-3 text-left font-medium text-ink-3"></th>{[da, db].map((d) => <th key={d.item.id} className="px-4 py-3 text-left font-mono text-[13px] font-semibold">{d.item.invocation}</th>)}</tr></thead>
            <tbody>{rows.map(([label, f]) => <tr key={label} className="border-b border-line align-top last:border-0"><td className="px-6 py-3 text-ink-3">{label}</td><td className="px-4 py-3 leading-[1.55] text-ink-2">{f(da)}</td><td className="px-4 py-3 leading-[1.55] text-ink-2">{f(db)}</td></tr>)}</tbody>
          </table>
        )}
        {da && db && da.body === db.body && <p className="px-6 pb-5 text-[13px] text-[#2f8f63]">Nội dung giống hệt nhau — giữ một bản là đủ.</p>}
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
        <select value={proj} onChange={(e) => setProj(e.target.value)} aria-label="Chọn project" className="h-9 max-w-[420px] rounded-[11px] border border-line-strong bg-white px-3 text-[13px]">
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
        <div className="text-[15px] font-semibold">Gợi ý skill theo từng câu anh gõ {cat.hookOn && <span className="ml-1 rounded-[7px] bg-[#e7f6ee] px-1.5 py-0.5 text-[11.5px] font-medium text-[#2f8f63]">Đang bật</span>}</div>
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
      {state === 'err' && <div className="text-[13px] text-[#c93c3c]">Chưa ghép được — thử lại sau.</div>}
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
  const plugins = useMemo(() => cat.items.filter((i) => i.kind === 'plugin' && cat.contains.some(([p]) => p === i.id)).sort((a, b) => cat.contains.filter(([p]) => p === b.id).length - cat.contains.filter(([p]) => p === a.id).length), [cat]);
  const [sel, setSel] = useState(plugins[0]?.id);
  const center = cat.items.find((i) => i.id === sel);
  const kids = cat.contains.filter(([p]) => p === sel).map(([, c]) => cat.items.find((i) => i.id === c)).filter(Boolean) as Item[];
  const ids = new Set(kids.map((k) => k.id));
  const extra = cat.rels.filter((r) => ids.has(r.from) || ids.has(r.to));
  // Elip cao dần theo số món + lệch nửa bước khỏi đỉnh/đáy ⇒ nhãn không chồng nhau ở hai cực.
  const n = Math.max(1, kids.length), Rx = Math.min(250, 110 + n * 4), Ry = Math.max(150, n * 11);
  const W = 820, H = 2 * Ry + 140, cx = W / 2, cy = H / 2;
  const pos = new Map(kids.map((k, i) => { const a = ((i + 0.5) / n) * Math.PI * 2 - Math.PI / 2; return [k.id, { x: cx + Rx * Math.cos(a), y: cy + Ry * Math.sin(a), a }]; }));
  return (
    <div className="grid gap-5 px-8 py-7 lg:grid-cols-[260px_1fr]">
      <div className="card scroll max-h-[640px] overflow-y-auto p-2">
        {plugins.map((p) => (
          <button key={p.id} onClick={() => setSel(p.id)} className={`flex w-full items-center gap-2 rounded-[11px] px-3 py-2 text-left text-[13px] ${sel === p.id ? 'bg-panel font-semibold' : 'text-ink-2 hover:bg-panel/60'}`}>
            <KindIcon kind="plugin" /><span className="min-w-0 flex-1 truncate">{p.name}</span><span className="tnum text-[12px] text-ink-3">{cat.contains.filter(([x]) => x === p.id).length}</span>
          </button>
        ))}
      </div>
      <div className="card p-4">
        {center && (
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Quan hệ của ${center.name}`}>
            {kids.map((k) => { const p = pos.get(k.id)!; return <line key={k.id} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="#e1e3e7" strokeWidth="1.5" />; })}
            {extra.map((r, i) => { const a = pos.get(r.from), b = pos.get(r.to); return a && b ? <path key={i} d={`M${a.x},${a.y} Q${cx},${cy} ${b.x},${b.y}`} fill="none" stroke="#f1b95b" strokeDasharray="4 4" strokeWidth="1.5" /> : null; })}
            <g onClick={() => onOpen(center.id)} className="cursor-pointer">
              <circle cx={cx} cy={cy} r="46" fill="#e8f5ee" stroke="#3e9f76" strokeWidth="2" />
              <text x={cx} y={cy + 4} textAnchor="middle" fontSize="13" fontWeight="600" fill="#16181d">{center.name.slice(0, 16)}</text>
            </g>
            {kids.map((k) => {
              const p = pos.get(k.id)!; const K = KIND[k.kind] ?? KIND.output_style; const right = Math.cos(p.a) >= 0;
              const label = k.invocation.replace(/^[/@]/, '').split(':').pop()!;
              return (
                <g key={k.id} onClick={() => onOpen(k.id)} className="cursor-pointer">
                  <circle cx={p.x} cy={p.y} r="9" fill={K.bg} stroke={K.dot} strokeWidth="2" />
                  {Math.abs(Math.cos(p.a)) < 0.35
                    ? <text x={p.x} y={p.y + (Math.sin(p.a) < 0 ? -15 : 22)} textAnchor="middle" fontSize="11" fill="#565b66" fontFamily="ui-monospace, monospace" transform={`rotate(${Math.sin(p.a) < 0 ? -35 : 35} ${p.x} ${p.y + (Math.sin(p.a) < 0 ? -15 : 22)})`}>{label.length > 18 ? label.slice(0, 17) + '…' : label}</text>
                    : <text x={p.x + (right ? 14 : -14)} y={p.y + 4} textAnchor={right ? 'start' : 'end'} fontSize="11.5" fill="#565b66" fontFamily="ui-monospace, monospace">{label.length > 22 ? label.slice(0, 21) + '…' : label}</text>}
                </g>
              );
            })}
          </svg>
        )}
        <div className="mt-2 flex flex-wrap gap-4 px-2 text-[12px] text-ink-2">
          {['skill', 'agent', 'hook', 'mcp', 'command'].map((k) => <span key={k} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: KIND[k].dot }} />{KIND[k].label}</span>)}
          <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 border-t-2 border-dashed border-[#f1b95b]" />trùng / che</span>
        </div>
      </div>
    </div>
  );
}

export { Sparkles };
