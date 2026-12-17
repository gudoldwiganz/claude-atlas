import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type CatalogRes, type Detail, type Item } from './api';
import { Card, Chip, KIND, Section, Seen, Tag, ago, copy, usedCount, where } from './ui';

type View = 'overview' | 'library' | 'cleanup';

export default function App() {
  const [cat, setCat] = useState<CatalogRes>();
  const [err, setErr] = useState<string>();
  const [view, setView] = useState<View>('overview');
  const [open, setOpen] = useState<string>();
  const [palette, setPalette] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [libKind, setLibKind] = useState<string>('all');

  const load = () => api.catalog().then(setCat).catch((e) => setErr(String(e.message ?? e)));
  const [initialQ, setInitialQ] = useState('');
  useEffect(() => {
    load();
    // Link sâu: #view=library · #open=<id> · #q=<câu tìm>
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('view')) setView(h.get('view') as View);
    if (h.get('kind')) setLibKind(h.get('kind')!);
    if (h.get('open')) setOpen(h.get('open')!);
    if (h.get('q')) { setInitialQ(h.get('q')!); setPalette(true); }
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p); }
      if (e.key === 'Escape') { setPalette(false); setOpen(undefined); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const rescan = async () => { setScanning(true); try { await api.scan(); await load(); } finally { setScanning(false); } };

  if (err) return <div className="p-10 text-rose-300">Không tải được Atlas: {err}</div>;
  if (!cat) return <div className="grid h-full place-items-center text-zinc-500">🧭 đang mở tủ đồ…</div>;

  const counts = cat.items.reduce<Record<string, number>>((m, i) => ((m[i.kind] = (m[i.kind] ?? 0) + 1), m), {});
  const go = (v: View, kind?: string) => { setView(v); if (kind) setLibKind(kind); };

  return (
    <div className="flex h-full">
      <aside className="flex w-60 shrink-0 flex-col border-r border-white/[.06] bg-black/20 px-3 py-4">
        <div className="mb-6 px-2">
          <div className="text-[15px] font-semibold tracking-tight">🧭 Claude Atlas</div>
          <div className="text-[11px] text-zinc-500">tủ đồ Claude Code của anh</div>
        </div>
        <button onClick={() => setPalette(true)} className="mb-5 flex items-center justify-between rounded-lg border border-white/10 bg-white/[.03] px-3 py-2 text-left text-[13px] text-zinc-400 hover:border-violet-400/40 hover:text-zinc-200">
          <span>🔎 Anh muốn làm gì?</span><kbd className="rounded bg-white/10 px-1.5 text-[10px]">⌘K</kbd>
        </button>
        {([['overview', '◎ Tổng quan'], ['library', '▤ Thư viện'], ['cleanup', '✦ Dọn tủ']] as const).map(([v, label]) => (
          <button key={v} onClick={() => go(v)} className={`mb-0.5 rounded-lg px-3 py-1.5 text-left text-[13px] ${view === v ? 'bg-white/[.07] text-white' : 'text-zinc-400 hover:bg-white/[.04]'}`}>{label}</button>
        ))}
        <div className="mt-6 mb-1 px-3 text-[11px] uppercase tracking-wider text-zinc-600">Loại</div>
        {Object.entries(KIND).filter(([k]) => counts[k]).map(([k, v]) => (
          <button key={k} onClick={() => go('library', k)} className={`flex items-center justify-between rounded-md px-3 py-1 text-[13px] ${view === 'library' && libKind === k ? 'bg-white/[.07] text-white' : 'text-zinc-400 hover:bg-white/[.04]'}`}>
            <span className="flex items-center gap-2"><span className={`h-1.5 w-1.5 rounded-full ${v.dot}`} />{v.label}</span>
            <span className="tabular-nums text-zinc-600">{counts[k]}</span>
          </button>
        ))}
        <div className="mt-auto px-2 pt-4 text-[11px] leading-5 text-zinc-600">
          quét {ago(cat.scannedAt)} · {new Date(cat.scannedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}<br />
          {cat.claudeVersion}<br />
          <button disabled={scanning} onClick={rescan} className="mt-2 rounded-md border border-white/10 px-2 py-1 text-zinc-400 hover:text-white disabled:opacity-50">{scanning ? 'đang quét…' : '↻ Quét lại'}</button>
        </div>
      </aside>

      <main className="scroll min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-8 py-7">
          {view === 'overview' && <Overview cat={cat} onOpen={setOpen} go={go} />}
          {view === 'library' && <Library cat={cat} kind={libKind} setKind={setLibKind} onOpen={setOpen} />}
          {view === 'cleanup' && <Cleanup cat={cat} onOpen={setOpen} />}
        </div>
      </main>

      {open && <DetailPanel id={open} cat={cat} onOpen={setOpen} onClose={() => setOpen(undefined)} onEnriched={load} />}
      {palette && <Palette initial={initialQ} onClose={() => setPalette(false)} onOpen={(id) => { setPalette(false); setOpen(id); }} />}
    </div>
  );
}

// ───────────────────────────── Tổng quan ─────────────────────────────
function Overview({ cat, onOpen, go }: { cat: CatalogRes; onOpen: (id: string) => void; go: (v: View, k?: string) => void }) {
  const skills = cat.items.filter((i) => i.kind === 'skill' || i.kind === 'command');
  const plugins = cat.items.filter((i) => i.kind === 'plugin');
  const never = skills.filter((i) => usedCount(i) === 0);
  const dup = cat.rels.filter((r) => r.type === 'duplicate_of').length;
  const top = [...skills, ...cat.items.filter((i) => i.kind === 'agent' || i.kind === 'mcp')].filter((i) => usedCount(i) > 0).sort((a, b) => usedCount(b) - usedCount(a)).slice(0, 10);
  const L = cat.listing;
  const alwaysOn = cat.items.filter((i) => i.status.enabled !== 'no' && i.tokens?.alwaysOn && i.kind !== 'plugin').reduce((s, i) => s + (i.tokens!.alwaysOn ?? 0), 0);
  const warnItems = cat.items.filter((i) => i.warnings > 0);

  return (
    <div className="fade">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Tủ đồ của anh</h1>
      <p className="mb-6 text-[13px] text-zinc-500">Mọi thứ đã cài cho Claude Code trên máy này — có gì, Claude thấy gì, anh dùng gì.</p>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {[
          ['Tổng số món', cat.items.length, '', () => go('library', 'all')],
          ['Skill + command', skills.length, '', () => go('library', 'skill')],
          ['Plugin đang bật', `${plugins.filter((p) => p.status.enabled === 'yes').length}/${plugins.length}`, '', () => go('library', 'plugin')],
          ['👻 Vô hình với Claude', L ? `${Math.round((L.nameOnly / L.total) * 100)}%` : '—', 'text-amber-300', () => go('cleanup')],
          ['Chưa từng dùng', never.length, 'text-zinc-300', () => go('cleanup')],
          ['Trùng nội dung', dup, '', () => go('cleanup')],
        ].map(([label, val, cls, fn]) => (
          <button key={String(label)} onClick={fn as () => void} className="rounded-xl border border-white/[.06] bg-white/[.02] p-4 text-left hover:border-white/15">
            <div className="text-[11px] text-zinc-500">{label as string}</div>
            <div className={`mt-1 text-2xl font-semibold tabular-nums ${cls}`}>{val as any}</div>
          </button>
        ))}
      </div>

      {L && (
        <Card className="mb-6 p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <div className="text-[13px] font-semibold">👻 Claude thật sự thấy gì</div>
            <div className="text-[11px] text-zinc-500">danh sách thật lúc {L.at?.slice(0, 16).replace('T', ' ')} · {L.chars.toLocaleString('vi-VN')} ký tự (trần 1% ngữ cảnh)</div>
          </div>
          <div className="flex h-3 overflow-hidden rounded-full bg-white/5">
            <div className="bg-emerald-400/80" style={{ width: `${(L.withDescription / L.total) * 100}%` }} />
            <div className="bg-amber-400/40" style={{ width: `${(L.nameOnly / L.total) * 100}%` }} />
          </div>
          <div className="mt-2 flex gap-5 text-[12px] text-zinc-400">
            <span><span className="text-emerald-400">●</span> {L.withDescription} skill có mô tả — Claude biết khi nào dùng</span>
            <span><span className="text-amber-400">◐</span> {L.nameOnly} skill chỉ còn tên — Claude gần như không bao giờ tự gọi</span>
          </div>
          <p className="mt-3 text-[12px] leading-5 text-zinc-500">Khi danh sách tràn ngân sách, Claude Code bỏ mô tả của skill ít dùng nhất. Cách chữa: chuyển đồ không dùng sang <code className="text-zinc-300">name-only</code> để trả chỗ cho skill anh cần (màn Dọn tủ), và nhờ skill <code className="text-zinc-300">/atlas</code> tra theo nghĩa.</p>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <Section title="Dùng nhiều nhất" hint="anh gõ + Claude gọi + bộ đếm trọn đời">
            {top.map((i) => (
              <button key={i.id} onClick={() => onOpen(i.id)} className="group flex w-full items-center gap-3 py-1.5 text-left">
                <span className="w-56 truncate font-mono text-[12px] text-zinc-300 group-hover:text-white">{i.invocation}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5"><span className="block h-full rounded-full bg-violet-400/70" style={{ width: `${(usedCount(i) / usedCount(top[0])) * 100}%` }} /></span>
                <span className="w-10 text-right text-[12px] tabular-nums text-zinc-400">{usedCount(i)}</span>
                <span className="w-24 text-right text-[11px] text-zinc-600">{ago(i.usage?.lastUsed)}</span>
              </button>
            ))}
          </Section>
        </Card>
        <Card className="p-5">
          <Section title="Thay đổi từ lần quét trước" hint={cat.diff ? ago(cat.diff.at) : ''}>
            {!cat.diff ? <p className="text-[12px] text-zinc-500">Chưa có thay đổi nào được ghi lại.</p> : (
              <div className="space-y-1 text-[12px]">
                {cat.diff.added.slice(0, 8).map((b) => <div key={b.id}><Tag tone="green">mới</Tag> <span className="font-mono text-zinc-300">{b.name}</span> <span className="text-zinc-600">{b.kind}</span></div>)}
                {cat.diff.changed.slice(0, 8).map((b) => <div key={b.id}><Tag tone="amber">sửa</Tag> <span className="font-mono text-zinc-300">{b.name}</span></div>)}
                {cat.diff.removed.slice(0, 8).map((b) => <div key={b.id}><Tag tone="red">gỡ</Tag> <span className="font-mono text-zinc-500 line-through">{b.name}</span></div>)}
                {cat.diff.added.length + cat.diff.changed.length + cat.diff.removed.length > 24 && <div className="text-zinc-600">… và còn nữa</div>}
              </div>
            )}
          </Section>
          <Section title="Cần để ý" hint={`${cat.warnings.length + warnItems.length} cảnh báo`}>
            <div className="space-y-1 text-[12px] text-zinc-400">
              {cat.warnings.slice(0, 6).map((w) => <div key={w} className="truncate">⚠ {w.replace(/\/Users\/[^/]+/, '~')}</div>)}
              {warnItems.slice(0, 6).map((i) => <button key={i.id} onClick={() => onOpen(i.id)} className="block truncate text-left hover:text-white">⚠ <span className="font-mono">{i.invocation}</span> — {i.warnings} cảnh báo</button>)}
            </div>
          </Section>
          <div className="text-[11px] text-zinc-600">Mô tả luôn nạp (ước tính, trước ngân sách): ~{alwaysOn.toLocaleString('vi-VN')} token</div>
        </Card>
      </div>
    </div>
  );
}

// ───────────────────────────── Thư viện ─────────────────────────────
function Library({ cat, kind, setKind, onOpen }: { cat: CatalogRes; kind: string; setKind: (k: string) => void; onOpen: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [scope, setScope] = useState('all');
  const [group, setGroup] = useState<'source' | 'flat'>('source');
  const [sort, setSort] = useState<'name' | 'used'>('name');
  const items = useMemo(() => {
    const ql = q.toLowerCase();
    let r = cat.items.filter((i) => (kind === 'all' || i.kind === kind || (kind === 'skill' && i.kind === 'command'))
      && (scope === 'all' || (scope === 'project' ? i.scope === 'project' || i.scope === 'local' : i.scope === scope))
      && (!ql || i.invocation.toLowerCase().includes(ql) || (i.description ?? '').toLowerCase().includes(ql)));
    r = [...r].sort(sort === 'used' ? (a, b) => usedCount(b) - usedCount(a) : (a, b) => a.invocation.localeCompare(b.invocation));
    return r;
  }, [cat, q, kind, scope, sort]);
  const groups = useMemo(() => {
    if (group === 'flat') return [['', items]] as Array<[string, Item[]]>;
    const m = new Map<string, Item[]>();
    for (const i of items) { const g = i.pluginId ? `plugin · ${i.pluginId}` : i.projectRoot ? `project · ${i.projectRoot.replace(/^\/Users\/[^/]+/, '~')}` : i.scope === 'claude_ai' ? 'claude.ai' : 'của anh (user)'; m.set(g, [...(m.get(g) ?? []), i]); }
    return [...m.entries()].sort((a, b) => (a[0].startsWith('của anh') ? -1 : b[0].startsWith('của anh') ? 1 : a[0].localeCompare(b[0])));
  }, [items, group]);

  const Seg = ({ v, set, opts }: { v: string; set: (x: any) => void; opts: Array<[string, string]> }) => (
    <div className="flex rounded-lg bg-white/[.04] p-0.5 text-[12px]">{opts.map(([k, l]) => <button key={k} onClick={() => set(k)} className={`rounded-md px-2.5 py-1 ${v === k ? 'bg-white/10 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}>{l}</button>)}</div>
  );

  return (
    <div className="fade">
      <h1 className="mb-5 text-2xl font-semibold tracking-tight">Thư viện <span className="text-zinc-600">{items.length}</span></h1>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Lọc theo tên hoặc mô tả…" className="w-64 rounded-lg border border-white/10 bg-white/[.03] px-3 py-1.5 text-[13px] outline-none focus:border-violet-400/50" />
        <Seg v={kind} set={setKind} opts={[['all', 'Tất cả'], ['skill', 'Skill'], ['agent', 'Agent'], ['mcp', 'MCP'], ['hook', 'Hook'], ['plugin', 'Plugin']]} />
        <Seg v={scope} set={setScope} opts={[['all', 'Mọi nơi'], ['user', 'Của anh'], ['project', 'Project'], ['plugin', 'Plugin'], ['claude_ai', 'claude.ai']]} />
        <Seg v={group} set={setGroup} opts={[['source', 'Theo nguồn'], ['flat', 'Phẳng']]} />
        <Seg v={sort} set={setSort} opts={[['name', 'A→Z'], ['used', 'Dùng nhiều']]} />
      </div>
      {groups.map(([g, list]) => (
        <div key={g} className="mb-5">
          {g && <div className="mb-1 px-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500">{g} <span className="text-zinc-700">{list.length}</span></div>}
          <Card className="divide-y divide-white/[.04] overflow-hidden">
            {list.map((i) => <Row key={i.id} i={i} onOpen={onOpen} />)}
          </Card>
        </div>
      ))}
    </div>
  );
}

function Row({ i, onOpen }: { i: Item; onOpen: (id: string) => void }) {
  const n = usedCount(i);
  return (
    <button onClick={() => onOpen(i.id)} className="grid w-full grid-cols-[14px_minmax(0,2fr)_90px_minmax(0,3fr)_110px] items-center gap-3 px-4 py-2 text-left hover:bg-white/[.03]">
      <Seen l={i.status.listing} />
      <span className="truncate font-mono text-[12.5px] text-zinc-200">{i.invocation}
        {i.status.enabled === 'no' && <span className="ml-2 text-[11px] text-rose-400">tắt</span>}
        {i.status.effective === 'no' && i.status.enabled !== 'no' && <span className="ml-2 text-[11px] text-amber-400">bị che</span>}
        {i.warnings > 0 && <span className="ml-2 text-[11px] text-amber-500">⚠</span>}
      </span>
      <span><Chip kind={i.kind} /></span>
      <span className="truncate text-[12px] text-zinc-500">{i.description}</span>
      <span className="text-right text-[11px] tabular-nums text-zinc-500">{n ? <span className="text-zinc-300">{n} lần</span> : i.usage ? 'chưa dùng' : ''}{i.hasKnowledge && <span className="ml-1 text-violet-400" title="đã có tóm tắt AI">✦</span>}</span>
    </button>
  );
}

// ───────────────────────────── Dọn tủ (mốc 3: chỉ xem; mốc 4: áp dụng + hoàn tác) ─────────────────────────────
function Cleanup({ cat, onOpen }: { cat: CatalogRes; onOpen: (id: string) => void }) {
  const skills = cat.items.filter((i) => i.kind === 'skill' || i.kind === 'command');
  const byId = new Map(cat.items.map((i) => [i.id, i]));
  const usedInvisible = skills.filter((i) => usedCount(i) > 0 && i.status.listing === 'name-only');
  const unusedVisible = skills.filter((i) => usedCount(i) === 0 && i.status.listing === 'full' && i.usage?.verdict === 'drop');
  const drop = skills.filter((i) => i.usage?.verdict === 'drop');
  const dups = cat.rels.filter((r) => r.type === 'duplicate_of').map((r) => [byId.get(r.from), byId.get(r.to)]).filter(([a, b]) => a && b) as Array<[Item, Item]>;
  const shadowed = cat.items.filter((i) => i.status.effective === 'no');
  const broken = cat.warnings.filter((w) => /symlink hỏng|không tồn tại|hỏng/.test(w));

  const List = ({ items, empty }: { items: Item[]; empty: string }) => items.length ? (
    <Card className="divide-y divide-white/[.04] overflow-hidden">{items.slice(0, 40).map((i) => <Row key={i.id} i={i} onOpen={onOpen} />)}
      {items.length > 40 && <div className="px-4 py-2 text-[11px] text-zinc-600">… và {items.length - 40} món nữa (xem đủ ở Thư viện)</div>}</Card>
  ) : <p className="text-[12px] text-zinc-600">{empty}</p>;

  return (
    <div className="fade">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Dọn tủ</h1>
      <p className="mb-6 text-[13px] text-zinc-500">Atlas chỉ <b className="text-zinc-300">đề xuất</b> — không tự xoá gì. Nút áp dụng (bật/tắt, <code>name-only</code>, hoàn tác) sẽ có ở mốc 4.</p>
      <Section title="🔥 Anh có dùng nhưng Claude chỉ thấy tên" hint={`${usedInvisible.length} món — ưu tiên số 1: trả lại mô tả cho chúng`}><List items={usedInvisible} empty="Không có — tốt." /></Section>
      <Section title="🪫 Chưa từng dùng mà đang chiếm chỗ mô tả" hint={`${unusedVisible.length} món — ứng viên chuyển sang name-only`}><List items={unusedVisible} empty="Không có." /></Section>
      <Section title="🗂️ Trùng nội dung, khác tên" hint={`${dups.length} cặp`}>
        {dups.length ? <Card className="divide-y divide-white/[.04]">{dups.map(([a, b], k) => (
          <div key={k} className="flex items-center gap-3 px-4 py-2 text-[12px]">
            <button onClick={() => onOpen(a.id)} className="truncate font-mono text-zinc-300 hover:text-white">{a.invocation}</button><span className="text-zinc-600">≡</span>
            <button onClick={() => onOpen(b.id)} className="truncate font-mono text-zinc-300 hover:text-white">{b.invocation}</button>
            <span className="ml-auto text-zinc-600">{where(a)} · {where(b)}</span>
          </div>))}</Card> : <p className="text-[12px] text-zinc-600">Không có.</p>}
      </Section>
      <Section title="🙈 Bị bản khác che" hint={`${shadowed.length} món — cùng tên gọi, bản kia đang có hiệu lực`}><List items={shadowed} empty="Không có." /></Section>
      <Section title="💔 Hỏng" hint={`${broken.length}`}>{broken.length ? <Card className="p-4 text-[12px] text-zinc-400">{broken.map((w) => <div key={w}>⚠ {w.replace(/\/Users\/[^/]+/, '~')}</div>)}</Card> : <p className="text-[12px] text-zinc-600">Không có.</p>}</Section>
      <Section title="💤 Phán 'bỏ' (không dùng > 90 ngày hoặc chưa từng, quá 14 ngày ân hạn)" hint={`${drop.length} món`}><List items={drop} empty="Không có." /></Section>
    </div>
  );
}

// ───────────────────────────── Chi tiết (kiểu Notion) ─────────────────────────────
function DetailPanel({ id, cat, onOpen, onClose, onEnriched }: { id: string; cat: CatalogRes; onOpen: (id: string) => void; onClose: () => void; onEnriched: () => void }) {
  const [d, setD] = useState<Detail>();
  const [busy, setBusy] = useState(false);
  const [aiErr, setAiErr] = useState<string>();
  const [raw, setRaw] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setD(undefined); setRaw(false); setAiErr(undefined); api.item(id).then(setD); }, [id]);
  const enrich = async () => { setBusy(true); setAiErr(undefined); try { const k = await api.enrich(id); setD((x) => x && { ...x, knowledge: k }); onEnriched(); } catch (e: any) { setAiErr(e.message); } finally { setBusy(false); } };
  const o = d?.item;
  const kids = cat.contains.filter(([p]) => p === id).map(([, c]) => cat.items.find((i) => i.id === c)).filter(Boolean) as Item[];
  const howTo = o && (o.kind === 'agent' ? `Agent tool · subagent_type="${o.invocation?.slice(1)}"` : o.kind === 'mcp' ? `tools ${o.invocation}` : o.kind === 'hook' ? 'tự chạy theo sự kiện' : o.invocation);

  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-black/40" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="scroll fade h-full w-[min(760px,92vw)] overflow-y-auto border-l border-white/10 bg-[#0e0f14] px-8 py-6 shadow-2xl">
        {!o ? <div className="text-zinc-500">đang mở…</div> : (<>
          <div className="mb-1 flex items-center gap-2"><Chip kind={o.kind} /><span className="text-[12px] text-zinc-500">{where(o)}{o.version ? ` · v${o.version}` : ''}</span>
            <button onClick={onClose} className="ml-auto text-zinc-500 hover:text-white">✕</button></div>
          <h2 className="mb-2 break-all font-mono text-xl font-semibold">{o.invocation ?? o.name}</h2>
          {o.meta?.displayName && <div className="mb-2 text-[12px] text-zinc-500">tên hiển thị: {o.meta.displayName}</div>}
          {o.description && <p className="mb-5 text-[14px] leading-6 text-zinc-300">{o.description}</p>}

          {howTo && (
            <div className="mb-5 flex items-center gap-2">
              <code className="flex-1 truncate rounded-lg bg-white/[.04] px-3 py-2 font-mono text-[12.5px] text-violet-200">{howTo}</code>
              <button onClick={() => { copy(o.invocation ?? ''); setCopied(true); setTimeout(() => setCopied(false), 1200); }} className="rounded-lg border border-white/10 px-3 py-2 text-[12px] text-zinc-400 hover:text-white">{copied ? 'đã copy ✓' : 'copy'}</button>
            </div>
          )}

          <Section title="✦ Hiểu nhanh" hint={d.knowledge ? `AI tóm tắt (${d.knowledge.model}) · ${ago(d.knowledge.at)} — AI suy ra, đối chiếu nội dung gốc bên dưới` : 'chưa có'}
            right={!d.knowledge && (o.kind === 'skill' || o.kind === 'agent' || o.kind === 'command') && <button disabled={busy} onClick={enrich} className="rounded-md bg-violet-500/20 px-3 py-1 text-[12px] text-violet-200 hover:bg-violet-500/30 disabled:opacity-50">{busy ? 'đang đọc… (~10 giây)' : '✦ Tóm tắt bằng AI'}</button>}>
            {aiErr && <p className="text-[12px] text-rose-300">{aiErr}</p>}
            {d.knowledge ? (
              <Card className="space-y-3 p-4 text-[13px] leading-6">
                <p className="text-zinc-200">{d.knowledge.summary}</p>
                {d.knowledge.whenToUse.length > 0 && <div><div className="text-[11px] uppercase tracking-wider text-emerald-400/80">Khi nào dùng</div><ul className="list-disc pl-5 text-zinc-300">{d.knowledge.whenToUse.map((x) => <li key={x}>{x}</li>)}</ul></div>}
                {d.knowledge.whenNotToUse.length > 0 && <div><div className="text-[11px] uppercase tracking-wider text-rose-400/80">Khi nào KHÔNG</div><ul className="list-disc pl-5 text-zinc-400">{d.knowledge.whenNotToUse.map((x) => <li key={x}>{x}</li>)}</ul></div>}
                {d.knowledge.howToInvoke && <div><div className="text-[11px] uppercase tracking-wider text-zinc-500">Cách gọi</div><div className="text-zinc-300">{d.knowledge.howToInvoke}</div></div>}
                {d.knowledge.limits.length > 0 && <div><div className="text-[11px] uppercase tracking-wider text-zinc-500">Giới hạn</div><ul className="list-disc pl-5 text-zinc-400">{d.knowledge.limits.map((x) => <li key={x}>{x}</li>)}</ul></div>}
                {d.knowledge.relations.length > 0 && <div className="text-[12px] text-zinc-500">liên quan: {d.knowledge.relations.map((r) => `${r.name} (${r.type}${r.note ? ': ' + r.note : ''})`).join(' · ')}</div>}
              </Card>
            ) : <p className="text-[12px] text-zinc-600">Bấm để AI đọc toàn bộ nội dung và viết lại bằng tiếng Việt: làm gì · khi nào dùng · khi nào không · cách gọi · giới hạn.</p>}
          </Section>

          <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[['Bật', o.status.enabled], ['Hiệu lực', o.status.effective], ['Claude thấy', o.status.listing], ['Phán', o.usage?.verdict ?? '—']].map(([k, v]) => (
              <Card key={k} className="p-3"><div className="text-[11px] text-zinc-500">{k}</div><div className={`mt-0.5 text-[13px] ${v === 'yes' || v === 'full' || v === 'keep' ? 'text-emerald-300' : v === 'no' || v === 'hidden' || v === 'drop' ? 'text-rose-300' : v === 'name-only' || v === 'review' ? 'text-amber-300' : 'text-zinc-300'}`}>{{ yes: 'có', no: 'không', unknown: 'chưa rõ', full: 'đủ mô tả', 'name-only': 'chỉ tên', hidden: 'không thấy', keep: 'giữ', review: 'xem lại', drop: 'bỏ', new: 'mới' }[v as string] ?? v}</div></Card>
            ))}
          </div>
          {o.meta?.skillOverride && <p className="-mt-4 mb-5 text-[12px] text-amber-300">skillOverrides đang đặt: {o.meta.skillOverride}</p>}

          {o.usage && (
            <Section title="Mức dùng" hint={o.usage.lastUsed ? `lần cuối ${ago(o.usage.lastUsed)}` : 'chưa thấy lần nào'}>
              <div className="flex items-end gap-6 text-[13px]">
                <div><div className="text-[11px] text-zinc-500">anh gõ</div><div className="text-lg tabular-nums">{o.usage.typed}</div></div>
                <div><div className="text-[11px] text-zinc-500">Claude tự gọi</div><div className="text-lg tabular-nums">{o.usage.auto}</div></div>
                {o.usage.lifetime != null && <div><div className="text-[11px] text-zinc-500">trọn đời</div><div className="text-lg tabular-nums">{o.usage.lifetime}</div></div>}
                {o.usage.weekly && <div className="ml-auto flex h-10 items-end gap-0.5" title="12 tuần gần nhất">{o.usage.weekly.map((v: number, k: number) => <div key={k} className="w-2.5 rounded-sm bg-violet-400/60" style={{ height: `${Math.max(2, (v / Math.max(1, ...o.usage.weekly)) * 40)}px`, opacity: v ? 1 : 0.2 }} />)}</div>}
              </div>
            </Section>
          )}

          {o.tokens && <Section title="Tốn ngữ cảnh"><p className="text-[13px] text-zinc-300">luôn nạp ~{o.tokens.alwaysOn ?? '?'} token · khi gọi ~{o.tokens.onInvoke ?? '?'} token <span className="text-[11px] text-zinc-500">({o.tokens.source === 'cli' ? 'claude plugin details' : 'ước tính'})</span></p></Section>}

          {(d.lint.length > 0 || o.warnings.length > 0 || (d.security && d.security.verdict !== 'PASS')) && (
            <Section title="Cần để ý">
              <div className="space-y-1 text-[12px]">
                {o.warnings.map((w: string) => <div key={w} className="text-amber-300">⚠ {w}</div>)}
                {d.lint.map((w) => <div key={w} className="text-zinc-400">✎ {w}</div>)}
                {d.security && d.security.verdict !== 'PASS' && <div className={d.security.verdict === 'RISK' ? 'text-rose-300' : 'text-amber-300'}>🛡 an ninh: {d.security.verdict === 'RISK' ? 'RỦI RO' : 'XEM LẠI'} — {d.security.findings.slice(0, 4).map((f) => `${f.rule} (dòng ${f.line})`).join(' · ')}</div>}
              </div>
            </Section>
          )}
          {d.security?.verdict === 'PASS' && <p className="-mt-2 mb-5 text-[12px] text-emerald-400/80">🛡 quét an ninh: sạch (13 luật)</p>}

          {(d.relations.length > 0 || kids.length > 0) && (
            <Section title="Liên kết">
              <div className="space-y-1 text-[12.5px]">
                {d.relations.filter((r) => !(r.type === 'contains' && r.dir === 'out')).map((r, k) => (
                  <button key={k} onClick={() => onOpen(r.other.id)} className="flex w-full items-center gap-2 text-left text-zinc-400 hover:text-white">
                    <span className="w-28 text-[11px] text-zinc-600">{{ contains: 'thuộc', shadows: r.dir === 'out' ? 'đang che' : 'bị che bởi', duplicate_of: 'trùng nội dung', similar_to: 'gần giống' }[r.type] ?? r.type}</span>
                    <span className="font-mono">{r.other.invocation ?? r.other.id}</span><span className="text-[11px] text-zinc-600">{r.other.scope ? where(r.other) : ''}</span>
                  </button>
                ))}
                {kids.length > 0 && <div className="pt-2"><div className="mb-1 text-[11px] text-zinc-600">bên trong có {kids.length} món</div>
                  <Card className="divide-y divide-white/[.04] overflow-hidden">{kids.map((k) => <Row key={k.id} i={k} onOpen={onOpen} />)}</Card></div>}
              </div>
            </Section>
          )}

          <Section title="Chi tiết kỹ thuật">
            <div className="space-y-1 font-mono text-[12px] text-zinc-400">
              {['allowed-tools', 'tools', 'model', 'argument-hint', 'event', 'matcher', 'type', 'transport', 'command', 'url', 'envKeys', 'headerKeys', 'disabledInProjects', 'authed'].filter((k) => o.meta?.[k] != null).map((k) => <div key={k}><span className="text-zinc-600">{k}:</span> {JSON.stringify(o.meta[k])}</div>)}
              <div className="break-all"><span className="text-zinc-600">file:</span> {o.path}{o.realPath && o.realPath !== o.path ? ` → ${o.realPath}` : ''}</div>
              {o.origin && <div><span className="text-zinc-600">nguồn gốc:</span> {o.origin}</div>}
              {d.files.length > 0 && <div><span className="text-zinc-600">file bên trong:</span> {d.files.map((f) => f.path).join(' · ')}</div>}
            </div>
          </Section>

          {d.body && (
            <Section title="Nội dung gốc" right={<button onClick={() => setRaw(!raw)} className="text-[12px] text-zinc-500 hover:text-white">{raw ? 'thu gọn' : 'mở ra'}</button>}>
              {raw && <pre className="prose-raw rounded-lg bg-black/40 p-4 font-mono text-[12px] leading-5 text-zinc-300">{d.body}</pre>}
            </Section>
          )}
        </>)}
      </div>
    </div>
  );
}

// ───────────────────────────── ⌘K ─────────────────────────────
function Palette({ initial = '', onClose, onOpen }: { initial?: string; onClose: () => void; onOpen: (id: string) => void }) {
  const [q, setQ] = useState(initial);
  const [res, setRes] = useState<Item[]>([]);
  const [sel, setSel] = useState(0);
  const [loading, setLoading] = useState(false);
  const inp = useRef<HTMLInputElement>(null);
  useEffect(() => { inp.current?.focus(); }, []);
  useEffect(() => {
    if (!q.trim()) { setRes([]); return; }
    setLoading(true);
    const t = setTimeout(() => api.find(q).then((r) => { setRes(r); setSel(0); }).finally(() => setLoading(false)), 280);
    return () => clearTimeout(t);
  }, [q]);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, res.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
    if (e.key === 'Enter' && res[sel]) onOpen(res[sel].id);
  };
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center bg-black/50 pt-[12vh] backdrop-blur-sm" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="fade w-[min(720px,92vw)] overflow-hidden rounded-2xl border border-white/10 bg-[#111218] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-white/[.06] px-5 py-4">
          <span className="text-zinc-500">🔎</span>
          <input ref={inp} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} placeholder="Anh muốn làm gì? vd: làm slide thuyết trình, review code, xem video…" className="flex-1 bg-transparent text-[15px] outline-none placeholder:text-zinc-600" />
          {loading && <span className="text-[11px] text-zinc-500">đang hiểu…</span>}
        </div>
        <div className="scroll max-h-[60vh] overflow-y-auto py-2">
          {!q && <div className="px-5 py-6 text-[13px] text-zinc-500">Gõ bằng tiếng Việt hay tiếng Anh đều được — Atlas tìm theo <b className="text-zinc-300">nghĩa</b>, kể cả những skill Claude đang chỉ thấy tên.</div>}
          {q && !loading && !res.length && <div className="px-5 py-6 text-[13px] text-zinc-500">Không có món nào đã cài phù hợp.</div>}
          {res.map((r, k) => (
            <button key={r.id} onMouseEnter={() => setSel(k)} onClick={() => onOpen(r.id)} className={`block w-full px-5 py-2.5 text-left ${k === sel ? 'bg-white/[.06]' : ''}`}>
              <div className="flex items-center gap-2"><Seen l={r.status.listing} /><span className="font-mono text-[13px] text-zinc-100">{r.invocation}</span><Chip kind={r.kind} /><span className="text-[11px] text-zinc-600">{where(r)}</span>
                {r.status.enabled === 'no' && <Tag tone="red">tắt</Tag>}</div>
              {r.description && <div className="mt-0.5 truncate pl-5 text-[12px] text-zinc-500">{r.description}</div>}
              <div className="pl-5 text-[11px] text-zinc-600">{r.why}</div>
            </button>
          ))}
        </div>
        <div className="border-t border-white/[.06] px-5 py-2 text-[11px] text-zinc-600">↑↓ chọn · Enter mở · Esc đóng</div>
      </div>
    </div>
  );
}
