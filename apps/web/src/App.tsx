import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, LayoutGrid, Library as LibraryIcon, Wand2, RefreshCw, Star, X, Copy, Check, ChevronRight, CornerDownLeft,
  Paintbrush, Presentation, Bug, Gamepad2, FileText, Telescope, ShieldCheck, ShieldAlert, AlertTriangle, EyeOff,
  Layers, Sparkles, Command, ArrowUpRight,
} from 'lucide-react';
import { api, type CatalogRes, type Detail, type Item } from './api';
import { Button, KIND, KindBadge, KindIcon, SEEN, SeenPill, ago, copy, usedCount, where } from './ui';

type View = 'overview' | 'library' | 'cleanup';

// Lối tắt theo việc — bấm là mở ⌘K với câu hỏi sẵn (tìm theo nghĩa, không phải danh mục cứng).
const INTENTS = [
  { label: 'Thiết kế UI đẹp', q: 'thiết kế giao diện web đẹp, không bị kiểu AI làm', icon: Paintbrush },
  { label: 'Làm slide', q: 'làm slide thuyết trình', icon: Presentation },
  { label: 'Sửa lỗi', q: 'có bug lạ không biết nguyên nhân', icon: Bug },
  { label: 'Làm game', q: 'làm game', icon: Gamepad2 },
  { label: 'Tài liệu & PDF', q: 'đọc và tạo tài liệu pdf word excel', icon: FileText },
  { label: 'Nghiên cứu', q: 'nghiên cứu một chủ đề trên web', icon: Telescope },
];

export default function App() {
  const [cat, setCat] = useState<CatalogRes>();
  const [err, setErr] = useState<string>();
  const [view, setView] = useState<View>('overview');
  const [open, setOpen] = useState<string>();
  const [palette, setPalette] = useState<string | false>(false);
  const [scanning, setScanning] = useState(false);
  const [libKind, setLibKind] = useState('all');
  const [pins, setPins] = useState<Set<string>>(new Set());

  const load = useCallback(() => api.catalog().then((c) => { setCat(c); setPins(new Set(c.pins)); }).catch((e) => setErr(String(e.message ?? e))), []);
  useEffect(() => {
    load();
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('view')) setView(h.get('view') as View);
    if (h.get('kind')) setLibKind(h.get('kind')!);
    if (h.get('open')) setOpen(h.get('open')!);
    if (h.get('q')) setPalette(h.get('q')!);
  }, [load]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => (p === false ? '' : false)); }
      if (e.key === 'Escape') { setPalette(false); setOpen(undefined); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const togglePin = async (id: string) => { const r = await api.pin(id); setPins(new Set(r.pins)); };
  const rescan = async () => { setScanning(true); try { await api.scan(); await load(); } finally { setScanning(false); } };

  if (err) return <div className="p-10 text-[#a8293e]">Không tải được Atlas: {err}</div>;
  if (!cat) return <Skeleton />;

  const counts = cat.items.reduce<Record<string, number>>((m, i) => ((m[i.kind] = (m[i.kind] ?? 0) + 1), m), {});
  const go = (v: View, kind?: string) => { setView(v); if (kind) setLibKind(kind); };
  const ctx = { cat, pins, togglePin, onOpen: setOpen, ask: (q: string) => setPalette(q) };

  return (
    <div className="flex h-full">
      <aside className="flex w-[232px] shrink-0 flex-col border-r border-line bg-rail">
        <div className="flex h-12 items-center gap-2 px-4">
          <div className="grid h-6 w-6 place-items-center rounded-md bg-ink text-white"><Layers size={14} strokeWidth={2.2} /></div>
          <span className="text-[14px] font-semibold tracking-[-0.01em]">Claude Atlas</span>
        </div>
        <div className="px-3 pb-3">
          <button onClick={() => setPalette('')} className="flex h-8 w-full items-center gap-2 rounded-md border border-line-strong bg-white px-2.5 text-[13px] text-ink-3 shadow-[0_1px_1px_rgba(16,24,40,.04)] transition-colors hover:border-[#cfcfcb] hover:text-ink-2">
            <Search size={14} /><span className="flex-1 text-left">Tìm theo nhu cầu…</span>
            <kbd className="flex items-center gap-0.5 rounded border border-line px-1 text-[10.5px] text-ink-3"><Command size={10} />K</kbd>
          </button>
        </div>
        <nav className="px-2">
          {([['overview', 'Tổng quan', LayoutGrid], ['library', 'Thư viện', LibraryIcon], ['cleanup', 'Dọn tủ', Wand2]] as const).map(([v, label, I]) => (
            <NavItem key={v} active={view === v && !(v === 'library' && libKind !== 'all')} onClick={() => go(v, v === 'library' ? 'all' : undefined)} icon={<I size={15} />}>{label}</NavItem>
          ))}
        </nav>
        <div className="mt-5 px-4 pb-1 text-[11.5px] font-medium text-ink-3">Loại</div>
        <nav className="px-2">
          {Object.entries(KIND).filter(([k]) => counts[k]).map(([k, v]) => (
            <NavItem key={k} active={view === 'library' && libKind === k} onClick={() => go('library', k)} icon={<KindIcon kind={k} />} count={counts[k]}>{v.label}</NavItem>
          ))}
        </nav>
        {pins.size > 0 && (<>
          <div className="mt-5 px-4 pb-1 text-[11.5px] font-medium text-ink-3">Đã ghim</div>
          <nav className="scroll max-h-40 overflow-y-auto px-2">
            {cat.items.filter((i) => pins.has(i.id)).map((i) => (
              <NavItem key={i.id} onClick={() => setOpen(i.id)} icon={<Star size={13} className="fill-[#f5b301] text-[#f5b301]" />}><span className="truncate font-mono text-[12px]">{i.invocation}</span></NavItem>
            ))}
          </nav>
        </>)}
        <div className="mt-auto border-t border-line px-4 py-3 text-[11.5px] leading-[1.55] text-ink-3">
          <div>Quét {ago(cat.scannedAt)} lúc {new Date(cat.scannedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</div>
          {cat.claudeVersion && <div className="truncate">{cat.claudeVersion}</div>}
          <Button variant="ghost" disabled={scanning} onClick={rescan} className="-ml-2.5 mt-1"><RefreshCw size={13} className={scanning ? 'animate-spin' : ''} />{scanning ? 'Đang quét…' : 'Quét lại'}</Button>
        </div>
      </aside>

      <main className="scroll min-w-0 flex-1 overflow-y-auto">
        {view === 'overview' && <Overview {...ctx} go={go} />}
        {view === 'library' && <Library {...ctx} kind={libKind} setKind={setLibKind} />}
        {view === 'cleanup' && <Cleanup {...ctx} />}
      </main>

      {open && <DetailSheet id={open} {...ctx} onClose={() => setOpen(undefined)} onEnriched={load} />}
      {palette !== false && <Palette initial={palette} pins={pins} onClose={() => setPalette(false)} onOpen={(id) => { setPalette(false); setOpen(id); }} />}
    </div>
  );
}

type Ctx = { cat: CatalogRes; pins: Set<string>; togglePin: (id: string) => void; onOpen: (id: string) => void; ask: (q: string) => void };

function NavItem({ children, icon, active, onClick, count }: { children: React.ReactNode; icon: React.ReactNode; active?: boolean; onClick: () => void; count?: number }) {
  return (
    <button onClick={onClick} className={`flex h-7 w-full items-center gap-2 rounded-md px-2 text-[13px] transition-colors duration-100 ${active ? 'bg-[#ebebe8] font-medium text-ink' : 'text-ink-2 hover:bg-hover hover:text-ink'}`}>
      <span className="grid w-4 place-items-center text-ink-3">{icon}</span>
      <span className="min-w-0 flex-1 truncate text-left">{children}</span>
      {count != null && <span className="tnum text-[12px] text-ink-3">{count}</span>}
    </button>
  );
}

function PageHead({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-10 flex h-12 items-center justify-between border-b border-line bg-white/95 px-8 backdrop-blur-sm">
      <div className="flex items-baseline gap-3"><h1 className="text-[14px] font-semibold">{title}</h1>{sub && <span className="text-[13px] text-ink-3">{sub}</span>}</div>
      {right}
    </header>
  );
}

function SectionTitle({ children, hint, right }: { children: React.ReactNode; hint?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <div><h2 className="text-[15px] font-semibold tracking-[-0.01em]">{children}</h2>{hint && <p className="mt-0.5 text-[13px] text-ink-3">{hint}</p>}</div>
      {right}
    </div>
  );
}

// ───────────────────────────── Tổng quan ─────────────────────────────
function Overview({ cat, onOpen, ask, go, pins }: Ctx & { go: (v: View, k?: string) => void }) {
  const skills = cat.items.filter((i) => i.kind === 'skill' || i.kind === 'command');
  const plugins = cat.items.filter((i) => i.kind === 'plugin');
  const never = skills.filter((i) => usedCount(i) === 0).length;
  const dup = cat.rels.filter((r) => r.type === 'duplicate_of').length;
  const top = cat.items.filter((i) => ['skill', 'command', 'agent', 'mcp'].includes(i.kind) && usedCount(i) > 0).sort((a, b) => usedCount(b) - usedCount(a)).slice(0, 8);
  const L = cat.listing;
  const warn = cat.items.filter((i) => i.warnings > 0);
  const usedInvisible = skills.filter((i) => usedCount(i) > 0 && i.status.listing === 'name-only').length;

  const stats: Array<[string, string | number, string, () => void]> = [
    ['Tất cả', cat.items.length, 'món đã cài', () => go('library', 'all')],
    ['Skill', skills.length, `${plugins.filter((p) => p.status.enabled === 'yes').length}/${plugins.length} plugin đang bật`, () => go('library', 'skill')],
    ['Chưa từng dùng', never, 'skill + command', () => go('cleanup')],
    ['Trùng nội dung', dup, 'cặp khác tên', () => go('cleanup')],
  ];

  return (
    <>
      <PageHead title="Tổng quan" sub={`${cat.items.length} món · quét ${ago(cat.scannedAt)}`} />
      <div className="mx-auto max-w-[1080px] px-8 py-8">
        <div className="mb-10">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Anh muốn làm gì hôm nay?</h1>
          <p className="mt-1 text-[14px] text-ink-2">Tìm đúng skill, agent, MCP đã cài — gõ bằng tiếng Việt, Atlas hiểu theo nghĩa.</p>
          <button onClick={() => ask('')} className="mt-5 flex h-11 w-full max-w-[640px] items-center gap-3 rounded-lg border border-line-strong bg-white px-4 text-[14px] text-ink-3 shadow-[0_1px_2px_rgba(16,24,40,.05)] transition-all hover:border-[#c9c9c4] hover:shadow-[0_2px_6px_rgba(16,24,40,.07)]">
            <Search size={16} /><span className="flex-1 text-left">vd: làm slide thuyết trình, review code, xem video…</span><kbd className="flex items-center gap-0.5 rounded border border-line px-1.5 py-0.5 text-[11px]"><Command size={11} />K</kbd>
          </button>
          <div className="mt-3 flex flex-wrap gap-2">
            {INTENTS.map(({ label, q, icon: I }) => (
              <button key={label} onClick={() => ask(q)} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[13px] text-ink-2 transition-colors hover:border-line-strong hover:bg-hover hover:text-ink">
                <I size={14} className="text-ink-3" />{label}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-10 grid grid-cols-2 overflow-hidden rounded-xl border border-line md:grid-cols-4">
          {stats.map(([label, val, hint, fn], k) => (
            <button key={label} onClick={fn} className={`group px-5 py-4 text-left transition-colors hover:bg-rail ${k ? 'border-l border-line' : ''}`}>
              <div className="text-[12.5px] text-ink-3">{label}</div>
              <div className="tnum mt-1 text-[22px] font-semibold tracking-[-0.02em]">{val}</div>
              <div className="text-[12px] text-ink-3">{hint}</div>
            </button>
          ))}
        </div>

        {L && (
          <section className="mb-10">
            <SectionTitle hint={`Danh sách skill Claude thật sự nhận được (${L.at?.slice(0, 16).replace('T', ' ')}) — đọc từ transcript, không phải ước tính.`}
              right={<Button onClick={() => go('cleanup')}>Xem cách chữa<ChevronRight size={14} /></Button>}>Claude thấy được bao nhiêu</SectionTitle>
            <div className="rounded-xl border border-line p-5">
              <div className="flex items-baseline gap-2">
                <span className="tnum text-[22px] font-semibold tracking-[-0.02em]">{L.withDescription}</span>
                <span className="text-[14px] text-ink-2">trên {L.total} skill có mô tả — <span className="font-medium text-[#8f5c06]">{Math.round((L.nameOnly / L.total) * 100)}% chỉ còn tên</span></span>
              </div>
              <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-[#f1f1ee]">
                <div className="h-full bg-[#0f9d6b]" style={{ width: `${(L.withDescription / L.total) * 100}%` }} />
                <div className="h-full bg-[#e7b54a]" style={{ width: `${(L.nameOnly / L.total) * 100}%` }} />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-6 gap-y-1 text-[12.5px] text-ink-2">
                <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#0f9d6b]" />Có mô tả — Claude biết khi nào dùng</span>
                <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#e7b54a]" />Chỉ tên — Claude gần như không tự gọi</span>
              </div>
              <p className="mt-4 border-t border-line pt-3 text-[13px] leading-[1.6] text-ink-2">
                Claude Code chỉ dành 1% ngữ cảnh cho danh sách skill; tràn thì bỏ mô tả của món ít dùng nhất.
                {usedInvisible > 0 && <> Có <b className="font-semibold text-ink">{usedInvisible} món anh từng dùng</b> đang bị giấu mô tả.</>}
              </p>
            </div>
          </section>
        )}

        <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
          <section>
            <SectionTitle hint="Anh gõ + Claude tự gọi + bộ đếm trọn đời của Claude Code">Dùng nhiều nhất</SectionTitle>
            <div className="overflow-hidden rounded-xl border border-line">
              {top.map((i) => (
                <button key={i.id} onClick={() => onOpen(i.id)} className="flex w-full items-center gap-3 border-b border-line px-4 py-2.5 text-left last:border-b-0 hover:bg-rail">
                  <KindIcon kind={i.kind} />
                  <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]">{i.invocation}</span>
                  <span className="hidden w-28 sm:block"><span className="block h-1 overflow-hidden rounded-full bg-[#f1f1ee]"><span className="block h-full rounded-full bg-accent" style={{ width: `${(usedCount(i) / usedCount(top[0])) * 100}%` }} /></span></span>
                  <span className="tnum w-10 text-right text-[13px] font-medium">{usedCount(i)}</span>
                  <span className="w-[88px] text-right text-[12px] text-ink-3">{ago(i.usage?.lastUsed)}</span>
                </button>
              ))}
            </div>
          </section>
          <section>
            <SectionTitle hint={cat.diff ? `Lần quét ${ago(cat.diff.at)}` : undefined}>Thay đổi gần đây</SectionTitle>
            <div className="rounded-xl border border-line p-4 text-[13px]">
              {!cat.diff ? <p className="text-ink-3">Chưa ghi nhận thay đổi. Cài hay sửa skill rồi bấm Quét lại — món mới sẽ hiện ở đây.</p> : (
                <ul className="space-y-1.5">
                  {[...cat.diff.added.map((b) => ['Mới', '#0a7550', b] as const), ...cat.diff.changed.map((b) => ['Sửa', '#8f5c06', b] as const), ...cat.diff.removed.map((b) => ['Gỡ', '#a8293e', b] as const)].slice(0, 10).map(([t, c, b]) => (
                    <li key={b.id + t} className="flex items-center gap-2"><span className="w-8 text-[12px] font-medium" style={{ color: c }}>{t}</span><span className="truncate font-mono text-[12.5px]">{b.name}</span></li>
                  ))}
                </ul>
              )}
            </div>
            <SectionTitle hint={`${cat.warnings.length + warn.length} mục`}><span className="mt-8 block">Cần để ý</span></SectionTitle>
            <div className="space-y-1 rounded-xl border border-line p-4 text-[13px] text-ink-2">
              {cat.warnings.slice(0, 5).map((w) => <div key={w} className="flex gap-2"><AlertTriangle size={14} className="mt-0.5 shrink-0 text-[#c98a0c]" /><span className="truncate">{w.replace(/\/Users\/[^/]+/, '~')}</span></div>)}
              {warn.slice(0, 5).map((i) => <button key={i.id} onClick={() => onOpen(i.id)} className="flex w-full gap-2 text-left hover:text-ink"><AlertTriangle size={14} className="mt-0.5 shrink-0 text-[#c98a0c]" /><span className="truncate"><span className="font-mono text-[12.5px]">{i.invocation}</span> — {i.warnings} cảnh báo</span></button>)}
            </div>
          </section>
        </div>
        {pins.size === 0 && <p className="mt-10 text-[12.5px] text-ink-3">Mẹo: mở một món rồi bấm <Star size={12} className="inline align-[-1px]" /> Ghim — món ruột sẽ nằm ở thanh bên và được ưu tiên khi tìm.</p>}
      </div>
    </>
  );
}

// ───────────────────────────── Thư viện ─────────────────────────────
function Library({ cat, kind, setKind, onOpen, pins }: Ctx & { kind: string; setKind: (k: string) => void }) {
  const [q, setQ] = useState('');
  const [scope, setScope] = useState('all');
  const [group, setGroup] = useState<'source' | 'flat'>('source');
  const [sort, setSort] = useState<'name' | 'used'>('name');
  const items = useMemo(() => {
    const ql = q.toLowerCase();
    const r = cat.items.filter((i) => (kind === 'all' || i.kind === kind || (kind === 'skill' && i.kind === 'command'))
      && (scope === 'all' || (scope === 'project' ? i.scope === 'project' || i.scope === 'local' : i.scope === scope))
      && (!ql || i.invocation.toLowerCase().includes(ql) || (i.description ?? '').toLowerCase().includes(ql)));
    return [...r].sort(sort === 'used' ? (a, b) => usedCount(b) - usedCount(a) : (a, b) => a.invocation.localeCompare(b.invocation));
  }, [cat, q, kind, scope, sort]);
  const groups = useMemo(() => {
    if (group === 'flat') return [['', items]] as Array<[string, Item[]]>;
    const m = new Map<string, Item[]>();
    for (const i of items) {
      const g = i.pluginId ? `Plugin · ${i.pluginId.replace(/@.*/, '')}` : i.projectRoot ? `Project · ${i.projectRoot.split('/').slice(-1)[0]}` : i.scope === 'claude_ai' ? 'claude.ai' : 'Của anh';
      m.set(g, [...(m.get(g) ?? []), i]);
    }
    return [...m.entries()].sort((a, b) => (a[0] === 'Của anh' ? -1 : b[0] === 'Của anh' ? 1 : a[0].localeCompare(b[0])));
  }, [items, group]);

  return (
    <>
      <PageHead title={kind === 'all' ? 'Thư viện' : KIND[kind]?.label ?? 'Thư viện'} sub={`${items.length} món`} />
      <div className="sticky top-12 z-10 flex flex-wrap items-center gap-2 border-b border-line bg-white px-8 py-2.5">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Lọc theo tên hoặc mô tả" className="h-8 w-56 rounded-md border border-line-strong bg-white pl-8 pr-2 text-[13px] outline-none transition-colors placeholder:text-ink-3 focus:border-accent focus:ring-2 focus:ring-accent/15" />
        </div>
        <Seg v={kind} set={setKind} opts={[['all', 'Tất cả'], ['skill', 'Skill'], ['agent', 'Agent'], ['mcp', 'MCP'], ['hook', 'Hook'], ['plugin', 'Plugin']]} />
        <select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Nơi cài" className="h-8 rounded-md border border-line bg-rail px-2 text-[12.5px] text-ink-2 outline-none hover:text-ink focus:border-accent">
          {[['all', 'Mọi nơi'], ['user', 'Của anh'], ['project', 'Project'], ['plugin', 'Plugin'], ['claude_ai', 'claude.ai']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <div className="ml-auto flex gap-2">
          <Seg v={group} set={setGroup} opts={[['source', 'Theo nguồn'], ['flat', 'Phẳng']]} />
          <Seg v={sort} set={setSort} opts={[['name', 'A–Z'], ['used', 'Dùng nhiều']]} />
        </div>
      </div>
      <div className="px-8 pb-12">
        <div className="grid grid-cols-[minmax(0,2.2fr)_110px_minmax(0,3fr)_96px_84px] gap-4 border-b border-line py-2 text-[12px] font-medium text-ink-3">
          <span>Tên gọi</span><span>Loại</span><span>Mô tả</span><span>Claude thấy</span><span className="text-right">Đã dùng</span>
        </div>
        {!items.length && <Empty icon={<Search size={18} />} title="Không có món nào khớp bộ lọc" body="Thử bỏ bớt bộ lọc, hoặc dùng ⌘K để tìm theo nghĩa." />}
        {groups.map(([g, list]) => (
          <div key={g}>
            {g && <div className="sticky top-[97px] z-[5] flex items-center gap-2 border-b border-line bg-rail/95 py-1.5 text-[12px] font-medium text-ink-2 backdrop-blur-sm"><ChevronRight size={12} className="rotate-90 text-ink-3" />{g}<span className="tnum font-normal text-ink-3">{list.length}</span></div>}
            {list.map((i) => <Row key={i.id} i={i} pinned={pins.has(i.id)} onOpen={onOpen} />)}
          </div>
        ))}
      </div>
    </>
  );
}

function Seg({ v, set, opts }: { v: string; set: (x: any) => void; opts: Array<[string, string]> }) {
  return (
    <div className="flex h-8 items-center rounded-md border border-line bg-rail p-0.5">
      {opts.map(([k, l]) => <button key={k} onClick={() => set(k)} className={`h-full rounded-[5px] px-2.5 text-[12.5px] transition-colors ${v === k ? 'bg-white font-medium text-ink shadow-[0_1px_2px_rgba(16,24,40,.08)]' : 'text-ink-2 hover:text-ink'}`}>{l}</button>)}
    </div>
  );
}

function Row({ i, onOpen, pinned }: { i: Item; onOpen: (id: string) => void; pinned?: boolean }) {
  const n = usedCount(i);
  return (
    <button onClick={() => onOpen(i.id)} className="grid w-full grid-cols-[minmax(0,2.2fr)_110px_minmax(0,3fr)_96px_84px] items-center gap-4 border-b border-line py-2 text-left transition-colors duration-100 hover:bg-rail">
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate font-mono text-[12.5px] text-ink">{i.invocation}</span>
        {pinned && <Star size={12} className="shrink-0 fill-[#f5b301] text-[#f5b301]" />}
        {i.status.enabled === 'no' && <span className="shrink-0 rounded bg-[#fdecef] px-1 text-[11px] font-medium text-[#a8293e]">Tắt</span>}
        {i.status.effective === 'no' && i.status.enabled !== 'no' && <span className="shrink-0 rounded bg-[#f3f3f1] px-1 text-[11px] font-medium text-ink-2">Bị che</span>}
        {i.warnings > 0 && <AlertTriangle size={12} className="shrink-0 text-[#c98a0c]" />}
      </span>
      <span><KindBadge kind={i.kind} /></span>
      <span className="truncate text-[13px] text-ink-2">{i.description}</span>
      <span><SeenPill l={i.status.listing} /></span>
      <span className="tnum text-right text-[13px]">{n ? <span className="font-medium">{n}</span> : <span className="text-ink-3">{i.usage ? 'Chưa' : '—'}</span>}</span>
    </button>
  );
}

function Empty({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center py-16 text-center">
      <div className="mb-3 grid h-10 w-10 place-items-center rounded-full bg-rail text-ink-3">{icon}</div>
      <div className="text-[14px] font-medium">{title}</div><div className="mt-1 max-w-sm text-[13px] text-ink-3">{body}</div>
    </div>
  );
}

// ───────────────────────────── Dọn tủ ─────────────────────────────
function Cleanup({ cat, onOpen, pins }: Ctx) {
  const skills = cat.items.filter((i) => i.kind === 'skill' || i.kind === 'command');
  const byId = new Map(cat.items.map((i) => [i.id, i]));
  const groups: Array<{ id: string; title: string; why: string; tone: string; items: Item[] }> = [
    { id: 'used-invisible', title: 'Anh có dùng, nhưng Claude chỉ thấy tên', why: 'Ưu tiên số một: trả lại mô tả cho chúng bằng cách chuyển đồ không dùng sang name-only.', tone: '#8f5c06', items: skills.filter((i) => usedCount(i) > 0 && i.status.listing === 'name-only') },
    { id: 'unused-visible', title: 'Chưa từng dùng mà đang chiếm chỗ mô tả', why: 'Ứng viên chuyển sang name-only: vẫn gọi được bằng /tên, nhưng nhường ngân sách cho món anh cần.', tone: '#55554f', items: skills.filter((i) => usedCount(i) === 0 && i.status.listing === 'full' && i.usage?.verdict === 'drop') },
    { id: 'shadowed', title: 'Bị bản khác che', why: 'Cùng tên gọi ở nơi khác; bản kia đang có hiệu lực, bản này không bao giờ được dùng.', tone: '#55554f', items: cat.items.filter((i) => i.status.effective === 'no') },
    { id: 'drop', title: 'Lâu không dùng', why: 'Không dùng quá 90 ngày, hoặc chưa từng dùng sau 14 ngày ân hạn. Không dùng ≠ vô dụng — anh quyết.', tone: '#55554f', items: skills.filter((i) => i.usage?.verdict === 'drop') },
  ];
  const dups = cat.rels.filter((r) => r.type === 'duplicate_of').map((r) => [byId.get(r.from), byId.get(r.to)]).filter(([a, b]) => a && b) as Array<[Item, Item]>;
  const broken = cat.warnings.filter((w) => /symlink hỏng|không tồn tại|hỏng/.test(w));
  const [openGroup, setOpenGroup] = useState<string>('used-invisible');

  return (
    <>
      <PageHead title="Dọn tủ" sub="Atlas chỉ đề xuất — không tự xoá gì" right={<span className="rounded-full bg-accent-soft px-2.5 py-1 text-[12px] font-medium text-accent">Nút áp dụng + hoàn tác: mốc 4</span>} />
      <div className="mx-auto max-w-[1080px] px-8 py-8">
        <div className="space-y-3">
          {groups.map((g) => (
            <section key={g.id} className="overflow-hidden rounded-xl border border-line">
              <button onClick={() => setOpenGroup(openGroup === g.id ? '' : g.id)} className="flex w-full items-start gap-3 px-5 py-4 text-left hover:bg-rail">
                <ChevronRight size={16} className={`mt-0.5 shrink-0 text-ink-3 transition-transform ${openGroup === g.id ? 'rotate-90' : ''}`} />
                <div className="min-w-0 flex-1"><div className="text-[14px] font-semibold">{g.title}</div><div className="mt-0.5 text-[13px] text-ink-3">{g.why}</div></div>
                <span className="tnum text-[18px] font-semibold" style={{ color: g.items.length ? g.tone : '#74746d' }}>{g.items.length}</span>
              </button>
              {openGroup === g.id && (
                <div className="border-t border-line px-5 pb-2">
                  {g.items.length ? g.items.slice(0, 60).map((i) => <Row key={i.id} i={i} pinned={pins.has(i.id)} onOpen={onOpen} />) : <p className="py-4 text-[13px] text-ink-3">Không có — tốt.</p>}
                  {g.items.length > 60 && <p className="py-3 text-[12.5px] text-ink-3">… và {g.items.length - 60} món nữa — xem đủ ở Thư viện.</p>}
                </div>
              )}
            </section>
          ))}
          <section className="overflow-hidden rounded-xl border border-line">
            <div className="flex items-start gap-3 px-5 py-4"><Layers size={16} className="mt-0.5 text-ink-3" /><div className="flex-1"><div className="text-[14px] font-semibold">Trùng nội dung, khác tên</div><div className="mt-0.5 text-[13px] text-ink-3">Cùng một file, cài ở hai chỗ — thường giữ một là đủ.</div></div><span className="tnum text-[18px] font-semibold">{dups.length}</span></div>
            {dups.length > 0 && <div className="border-t border-line px-5 py-1">{dups.map(([a, b], k) => (
              <div key={k} className="flex items-center gap-2 border-b border-line py-2 text-[12.5px] last:border-b-0">
                <button onClick={() => onOpen(a.id)} className="truncate font-mono hover:text-accent">{a.invocation}</button><span className="text-ink-3">=</span>
                <button onClick={() => onOpen(b.id)} className="truncate font-mono hover:text-accent">{b.invocation}</button>
                <span className="ml-auto shrink-0 text-ink-3">{where(a)} · {where(b)}</span>
              </div>))}</div>}
          </section>
          {broken.length > 0 && (
            <section className="rounded-xl border border-line px-5 py-4">
              <div className="mb-2 flex items-center gap-2 text-[14px] font-semibold"><AlertTriangle size={15} className="text-[#c98a0c]" />Hỏng <span className="tnum font-normal text-ink-3">{broken.length}</span></div>
              <div className="space-y-1 text-[13px] text-ink-2">{broken.map((w) => <div key={w} className="truncate">{w.replace(/\/Users\/[^/]+/, '~')}</div>)}</div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

// ───────────────────────────── Chi tiết (kiểu Notion) ─────────────────────────────
function DetailSheet({ id, cat, pins, togglePin, onOpen, onClose, onEnriched }: Ctx & { id: string; onClose: () => void; onEnriched: () => void }) {
  const [d, setD] = useState<Detail>();
  const [busy, setBusy] = useState(false);
  const [aiErr, setAiErr] = useState<string>();
  const [raw, setRaw] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setD(undefined); setRaw(false); setAiErr(undefined); api.item(id).then(setD); }, [id]);
  const enrich = async () => { setBusy(true); setAiErr(undefined); try { const k = await api.enrich(id); setD((x) => x && { ...x, knowledge: k }); onEnriched(); } catch (e: any) { setAiErr(e.message); } finally { setBusy(false); } };
  const o = d?.item;
  const kids = cat.contains.filter(([p]) => p === id).map(([, c]) => cat.items.find((i) => i.id === c)).filter(Boolean) as Item[];
  const howTo = o && (o.kind === 'agent' ? `Agent · subagent_type="${o.invocation?.slice(1)}"` : o.kind === 'mcp' ? `${o.invocation}` : o.kind === 'hook' ? 'Tự chạy theo sự kiện' : o.invocation);
  const label = (v: string) => ({ yes: 'Có', no: 'Không', unknown: 'Chưa rõ', keep: 'Giữ', review: 'Xem lại', drop: 'Cân nhắc bỏ', new: 'Mới cài' } as Record<string, string>)[v] ?? v;

  return (
    <div className="fade-in fixed inset-0 z-30 flex justify-end bg-[#1d1d1b]/20" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="sheet-in scroll h-full w-[min(720px,94vw)] overflow-y-auto border-l border-line bg-white shadow-[-12px_0_40px_rgba(16,24,40,.08)]">
        <div className="sticky top-0 z-10 flex h-12 items-center gap-2 border-b border-line bg-white/95 px-6 backdrop-blur-sm">
          {o && <><KindBadge kind={o.kind} /><span className="text-[13px] text-ink-3">{where(o)}{o.version ? ` · v${o.version}` : ''}</span></>}
          <div className="ml-auto flex items-center gap-1">
            {o && <Button variant="ghost" onClick={() => togglePin(id)} title="Ghim lên thanh bên, ưu tiên khi tìm"><Star size={14} className={pins.has(id) ? 'fill-[#f5b301] text-[#f5b301]' : ''} />{pins.has(id) ? 'Đã ghim' : 'Ghim'}</Button>}
            <Button variant="ghost" onClick={onClose} title="Đóng (Esc)"><X size={15} /></Button>
          </div>
        </div>
        {!o ? <div className="space-y-3 p-8">{[70, 90, 60].map((w) => <div key={w} className="h-4 animate-pulse rounded bg-hover" style={{ width: `${w}%` }} />)}</div> : (
          <div className="px-8 py-7">
            <h2 className="break-all font-mono text-[20px] font-semibold tracking-[-0.01em]">{o.invocation ?? o.name}</h2>
            {o.meta?.displayName && <div className="mt-1 text-[13px] text-ink-3">Tên hiển thị: {o.meta.displayName}</div>}
            {o.description && <p className="mt-3 text-[14px] leading-[1.65] text-ink-2">{o.description}</p>}

            {howTo && (
              <div className="mt-5 flex items-center gap-2 rounded-lg border border-line bg-rail p-1.5 pl-3">
                <code className="min-w-0 flex-1 truncate font-mono text-[12.5px]">{howTo}</code>
                <Button onClick={() => { copy(o.invocation ?? ''); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>{copied ? <><Check size={14} className="text-[#0a7550]" />Đã copy</> : <><Copy size={14} />Copy</>}</Button>
              </div>
            )}

            <dl className="mt-7 grid grid-cols-[132px_1fr] gap-x-4 gap-y-2.5 text-[13px]">
              <dt className="text-ink-3">Đang bật</dt><dd>{label(o.status.enabled)}</dd>
              <dt className="text-ink-3">Có hiệu lực</dt><dd>{label(o.status.effective)}{o.status.effective === 'no' && <span className="text-ink-3"> — bị bản khác che</span>}</dd>
              {(o.kind === 'skill' || o.kind === 'command') && <><dt className="text-ink-3">Claude thấy</dt><dd className="flex items-center gap-2"><SeenPill l={o.status.listing} /><span className="text-ink-3">{SEEN[o.status.listing]?.label}</span></dd></>}
              {o.meta?.skillOverride && <><dt className="text-ink-3">skillOverrides</dt><dd className="font-mono text-[12.5px]">{o.meta.skillOverride}</dd></>}
              {o.usage && <><dt className="text-ink-3">Đã dùng</dt><dd><span className="tnum">Anh gõ {o.usage.typed} · Claude gọi {o.usage.auto}{o.usage.lifetime != null ? ` · trọn đời ${o.usage.lifetime}` : ''}</span>{o.usage.lastUsed && <span className="text-ink-3"> · lần cuối {ago(o.usage.lastUsed)}</span>}</dd>
                <dt className="text-ink-3">Đánh giá</dt><dd>{label(o.usage.verdict ?? '')}</dd></>}
              {o.tokens && <><dt className="text-ink-3">Tốn ngữ cảnh</dt><dd className="tnum">~{o.tokens.alwaysOn ?? '?'} token luôn nạp · ~{o.tokens.onInvoke ?? '?'} khi gọi <span className="text-ink-3">({o.tokens.source === 'cli' ? 'claude plugin details' : 'ước tính'})</span></dd></>}
              {o.origin && <><dt className="text-ink-3">Nguồn gốc</dt><dd className="truncate">{String(o.origin).startsWith('http') ? <a href={o.origin} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent underline-offset-2 hover:underline">{String(o.origin).replace(/^https?:\/\/(www\.)?/, '')}<ArrowUpRight size={12} /></a> : o.origin}</dd></>}
              {o.usage?.weekly && <><dt className="text-ink-3">12 tuần</dt><dd className="flex h-6 items-end gap-[3px]">{o.usage.weekly.map((v: number, k: number) => <span key={k} className="w-2 rounded-[2px] bg-accent" style={{ height: `${Math.max(2, (v / Math.max(1, ...o.usage.weekly)) * 24)}px`, opacity: v ? 1 : 0.15 }} />)}</dd></>}
            </dl>

            <section className="mt-8">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-[14px] font-semibold"><Sparkles size={15} className="text-accent" />Hiểu nhanh</h3>
                {!d.knowledge && ['skill', 'agent', 'command'].includes(o.kind) && <Button variant="primary" disabled={busy} onClick={enrich}>{busy ? <><RefreshCw size={13} className="animate-spin" />Đang đọc… ~10 giây</> : <><Sparkles size={13} />Tóm tắt bằng AI</>}</Button>}
              </div>
              {aiErr && <p className="mb-2 text-[13px] text-[#a8293e]">Chưa tóm được: {aiErr}. Thử lại sau ít phút.</p>}
              {d.knowledge ? (
                <div className="rounded-xl border border-line p-5 text-[13.5px] leading-[1.65]">
                  <p>{d.knowledge.summary}</p>
                  {d.knowledge.whenToUse.length > 0 && <KList title="Khi nào dùng" color="#0a7550" items={d.knowledge.whenToUse} />}
                  {d.knowledge.whenNotToUse.length > 0 && <KList title="Khi nào không" color="#a8293e" items={d.knowledge.whenNotToUse} />}
                  {d.knowledge.howToInvoke && <div className="mt-4"><div className="text-[12px] font-semibold text-ink-3">Cách gọi</div><p className="mt-1 text-ink-2">{d.knowledge.howToInvoke}</p></div>}
                  {d.knowledge.limits.length > 0 && <KList title="Giới hạn" color="#55554f" items={d.knowledge.limits} />}
                  <p className="mt-4 border-t border-line pt-3 text-[12px] text-ink-3">AI ({d.knowledge.model}) tóm từ nội dung gốc {ago(d.knowledge.at)} — đây là diễn giải, đối chiếu nội dung gốc bên dưới.</p>
                </div>
              ) : <p className="text-[13px] text-ink-3">Chưa có. AI sẽ đọc toàn bộ nội dung và viết lại bằng tiếng Việt: làm gì, khi nào dùng, khi nào không, cách gọi, giới hạn.</p>}
            </section>

            {(d.lint.length > 0 || o.warnings.length > 0 || d.security) && (
              <section className="mt-8">
                <h3 className="mb-2 text-[14px] font-semibold">Sức khoẻ</h3>
                <div className="space-y-1.5 text-[13px]">
                  {d.security && (d.security.verdict === 'PASS'
                    ? <div className="flex items-center gap-2 text-[#0a7550]"><ShieldCheck size={15} />Quét an ninh sạch (13 luật)</div>
                    : <div className={`flex gap-2 ${d.security.verdict === 'RISK' ? 'text-[#a8293e]' : 'text-[#8f5c06]'}`}><ShieldAlert size={15} className="mt-0.5 shrink-0" /><span>{d.security.verdict === 'RISK' ? 'Rủi ro' : 'Nên xem lại'}: {d.security.findings.slice(0, 4).map((f) => `${f.rule} (dòng ${f.line})`).join(' · ')}</span></div>)}
                  {o.warnings.map((w: string) => <div key={w} className="flex gap-2 text-[#8f5c06]"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{w}</div>)}
                  {d.lint.map((w) => <div key={w} className="flex gap-2 text-ink-2"><EyeOff size={15} className="mt-0.5 shrink-0 text-ink-3" />{w}</div>)}
                </div>
              </section>
            )}

            {(d.relations.length > 0 || kids.length > 0) && (
              <section className="mt-8">
                <h3 className="mb-2 text-[14px] font-semibold">Liên kết</h3>
                <div className="overflow-hidden rounded-xl border border-line">
                  {d.relations.filter((r) => !(r.type === 'contains' && r.dir === 'out')).map((r, k) => (
                    <button key={k} onClick={() => onOpen(r.other.id)} className="flex w-full items-center gap-3 border-b border-line px-4 py-2 text-left text-[13px] last:border-b-0 hover:bg-rail">
                      <span className="w-28 shrink-0 text-ink-3">{({ contains: 'Thuộc', shadows: r.dir === 'out' ? 'Đang che' : 'Bị che bởi', duplicate_of: 'Trùng nội dung', similar_to: 'Gần giống' } as Record<string, string>)[r.type] ?? r.type}</span>
                      <span className="truncate font-mono text-[12.5px]">{r.other.invocation ?? r.other.id}</span>
                      <ChevronRight size={14} className="ml-auto shrink-0 text-ink-3" />
                    </button>
                  ))}
                </div>
                {kids.length > 0 && <div className="mt-4"><div className="mb-1 text-[12.5px] text-ink-3">Bên trong có {kids.length} món</div>{kids.map((k) => <Row key={k.id} i={k} pinned={pins.has(k.id)} onOpen={onOpen} />)}</div>}
              </section>
            )}

            <section className="mt-8">
              <h3 className="mb-2 text-[14px] font-semibold">Kỹ thuật</h3>
              <dl className="grid grid-cols-[132px_1fr] gap-x-4 gap-y-1.5 text-[12.5px]">
                {['allowed-tools', 'tools', 'model', 'argument-hint', 'event', 'matcher', 'type', 'transport', 'command', 'url', 'envKeys', 'headerKeys', 'disabledInProjects', 'authed'].filter((k) => o.meta?.[k] != null).map((k) => <><dt key={k} className="text-ink-3">{k}</dt><dd className="break-all font-mono">{typeof o.meta[k] === 'string' ? o.meta[k] : JSON.stringify(o.meta[k])}</dd></>)}
                <dt className="text-ink-3">File</dt><dd className="break-all font-mono">{o.realPath && o.realPath !== o.path ? o.realPath : o.path}</dd>
                {d.files.length > 0 && <><dt className="text-ink-3">Bên trong</dt><dd className="font-mono text-ink-2">{d.files.map((f) => f.path).join(' · ')}</dd></>}
              </dl>
            </section>

            {d.body && (
              <section className="mt-8 pb-6">
                <button onClick={() => setRaw(!raw)} className="flex items-center gap-1.5 text-[14px] font-semibold"><ChevronRight size={15} className={`text-ink-3 transition-transform ${raw ? 'rotate-90' : ''}`} />Nội dung gốc</button>
                {raw && <pre className="raw mt-3 rounded-xl border border-line bg-rail p-4 font-mono text-[12px] leading-[1.6] text-ink-2">{d.body}</pre>}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const KList = ({ title, color, items }: { title: string; color: string; items: string[] }) => (
  <div className="mt-4"><div className="text-[12px] font-semibold" style={{ color }}>{title}</div>
    <ul className="mt-1 space-y-1 text-ink-2">{items.map((x) => <li key={x} className="flex gap-2"><span className="mt-[9px] h-1 w-1 shrink-0 rounded-full" style={{ background: color }} />{x}</li>)}</ul></div>
);

// ───────────────────────────── ⌘K ─────────────────────────────
function Palette({ initial, onClose, onOpen }: { initial: string; pins: Set<string>; onClose: () => void; onOpen: (id: string) => void }) {
  const [q, setQ] = useState(initial);
  const [res, setRes] = useState<Item[]>([]);
  const [sel, setSel] = useState(0);
  const [loading, setLoading] = useState(false);
  const inp = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { inp.current?.focus(); }, []);
  useEffect(() => {
    if (!q.trim()) { setRes([]); return; }
    setLoading(true);
    const t = setTimeout(() => api.find(q).then((r) => { setRes(r); setSel(0); }).finally(() => setLoading(false)), 250);
    return () => clearTimeout(t);
  }, [q]);
  // Nhóm theo loại, giữ thứ tự xếp hạng bên trong mỗi nhóm.
  const grouped = useMemo(() => {
    const order = ['skill', 'agent', 'mcp', 'hook', 'plugin', 'output_style'];
    const g = new Map<string, Item[]>();
    for (const r of res) { const k = r.kind === 'command' ? 'skill' : r.kind; g.set(k, [...(g.get(k) ?? []), r]); }
    return order.filter((k) => g.has(k)).map((k) => [k, g.get(k)!] as const);
  }, [res]);
  const flat = grouped.flatMap(([, l]) => l);
  useEffect(() => { list.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, flat.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
    if (e.key === 'Enter' && flat[sel]) onOpen(flat[sel].id);
  };
  let idx = -1;
  return (
    <div className="fade-in fixed inset-0 z-40 flex items-start justify-center bg-[#1d1d1b]/25 pt-[11vh]" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="pop-in w-[min(680px,94vw)] overflow-hidden rounded-xl border border-line-strong bg-white shadow-[0_24px_64px_rgba(16,24,40,.18),0_2px_6px_rgba(16,24,40,.06)]">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={17} className="text-ink-3" />
          <input ref={inp} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} placeholder="Anh muốn làm gì?" className="h-[52px] flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3" />
          {loading && <RefreshCw size={14} className="animate-spin text-ink-3" />}
        </div>
        <div ref={list} className="scroll max-h-[58vh] overflow-y-auto p-1.5">
          {!q && (
            <div className="p-2">
              <div className="px-2 pb-1.5 text-[12px] font-medium text-ink-3">Thử hỏi</div>
              {INTENTS.map(({ label, q: iq, icon: I }) => (
                <button key={label} onClick={() => setQ(iq)} className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-[13.5px] text-ink-2 hover:bg-hover hover:text-ink"><I size={15} className="text-ink-3" />{iq}</button>
              ))}
            </div>
          )}
          {q && !loading && !res.length && <Empty icon={<Search size={18} />} title="Không có món nào đã cài phù hợp" body="Atlas chỉ tìm trong những gì máy anh đang có. Thử nói theo cách khác." />}
          {grouped.map(([k, items]) => (
            <div key={k} className="mb-1">
              <div className="px-2.5 pb-1 pt-2 text-[12px] font-medium text-ink-3">{KIND[k]?.label ?? k}</div>
              {items.map((r) => {
                idx++;
                const i = idx;
                return (
                  <button key={r.id} data-i={i} onMouseMove={() => setSel(i)} onClick={() => onOpen(r.id)} className={`flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left ${i === sel ? 'bg-accent-soft' : ''}`}>
                    <span className="mt-0.5"><KindIcon kind={r.kind} size={16} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2"><span className="truncate font-mono text-[13px] font-medium text-ink">{r.invocation}</span>
                        {r.status.listing === 'name-only' && <SeenPill l="name-only" />}{r.status.enabled === 'no' && <span className="rounded bg-[#fdecef] px-1 text-[11px] font-medium text-[#a8293e]">Tắt</span>}</span>
                      {r.description && <span className="mt-0.5 block truncate text-[12.5px] text-ink-2">{r.description}</span>}
                      <span className="mt-0.5 block truncate text-[11.5px] text-ink-3">{where(r)} · {r.why}</span>
                    </span>
                    {i === sel && <CornerDownLeft size={14} className="mt-1 shrink-0 text-ink-3" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-4 border-t border-line bg-rail px-4 py-2 text-[11.5px] text-ink-3">
          <span>↑↓ chọn</span><span>↵ mở</span><span>Esc đóng</span><span className="ml-auto">Tìm theo nghĩa, chạy trên máy</span>
        </div>
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="flex h-full">
      <div className="w-[232px] border-r border-line bg-rail" />
      <div className="flex-1 p-10"><div className="h-7 w-80 animate-pulse rounded bg-hover" /><div className="mt-3 h-4 w-96 animate-pulse rounded bg-hover" /><div className="mt-8 h-11 w-[640px] animate-pulse rounded-lg bg-hover" /></div>
    </div>
  );
}
