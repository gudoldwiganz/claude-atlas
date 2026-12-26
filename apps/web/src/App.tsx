import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, LayoutGrid, Library as LibraryIcon, Wand2, RefreshCw, Star, X, Copy, Check, ChevronRight, CornerDownLeft,
  Paintbrush, Presentation, Bug, Gamepad2, FileText, Telescope, ShieldCheck, ShieldAlert, AlertTriangle, EyeOff,
  Layers, Sparkles, Command, ArrowUpRight, Network, FolderOpen, List, MessageCircle, Send, Square,
} from 'lucide-react';
import { api, type CatalogRes, type ChatMsg, type ChatSession, type Detail, type Item, type ListRes } from './api';
import { Button, KIND, KindBadge, KindIcon, SEEN, SeenPill, ago, bundleOf, copy, splitRelevant, usedCount, where, TASK_META } from './ui';
import { Bars, Donut, Line } from './charts';
import { NavItem, PageHead, SearchPill, CardHead, Delta } from './Shell';
import { ReviewDialog, History } from './Actions';
import { SwipeDeck, CompareDialog, ProjectGroups, HookToggle, WorkflowPanel, GraphView } from './Extras';
import type { Op } from './api';

type View = 'overview' | 'library' | 'cleanup' | 'graph' | 'chat';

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
  const [review, setReview] = useState<Op[]>();
  const [hist, setHist] = useState(0);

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
      // Gõ chữ ở bất cứ đâu (không đang ở ô nhập) là mở ô tìm với chữ đó — khỏi bấm ⌘K.
      const t = e.target as HTMLElement;
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.length === 1 && /\S/.test(e.key) && !t.closest('input, textarea, select, [contenteditable]')) {
        e.preventDefault(); setPalette((p) => (p === false ? e.key : p));
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const togglePin = async (id: string) => { const r = await api.pin(id); setPins(new Set(r.pins)); };
  const rescan = async () => { setScanning(true); try { await api.scan(); await load(); } finally { setScanning(false); } };

  if (err) return <div className="p-10 text-[#94493a]">Không tải được Atlas: {err}</div>;
  if (!cat) return <Skeleton />;

  const counts = cat.items.reduce<Record<string, number>>((m, i) => ((m[i.kind] = (m[i.kind] ?? 0) + 1), m), {});
  const go = (v: View, kind?: string) => { setView(v); if (kind) setLibKind(kind); };
  const ctx = { cat, pins, togglePin, onOpen: setOpen, ask: (q: string) => setPalette(q), review: (ops: Op[]) => setReview(ops), hist, refresh: () => { load(); setHist((h) => h + 1); } };

  return (
    <div className="h-full p-4 lg:p-5">
      <div className="flex h-full overflow-hidden rounded-[30px] bg-canvas shadow-[0_1px_2px_rgba(22,24,29,.04),0_30px_60px_-30px_rgba(22,24,29,.25)]">
        <aside className="flex w-[244px] shrink-0 flex-col border-r border-line bg-canvas px-4 py-6">
          <div className="mb-8 flex items-center gap-2.5 px-2">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-accent text-white shadow-[0_4px_12px_-4px_rgba(52,64,90,.45)]"><Layers size={17} strokeWidth={2.2} /></div>
            <span className="font-serif text-[21px] tracking-[-0.01em]">Claude Atlas</span>
          </div>
          <div className="mb-2 px-3 text-[11px] font-medium uppercase tracking-[0.14em] text-ink-3">Menu</div>
          <nav className="space-y-1">
            {([['overview', 'Tổng quan', LayoutGrid], ['chat', 'Chat với Atlas', MessageCircle], ['library', 'Thư viện', LibraryIcon], ['cleanup', 'Dọn tủ', Wand2], ['graph', 'Quan hệ', Network]] as const).map(([v, label, I]) => (
              <NavItem key={v} active={view === v && !(v === 'library' && libKind !== 'all')} onClick={() => go(v, v === 'library' ? 'all' : undefined)} icon={<I size={18} />}>{label}</NavItem>
            ))}
          </nav>
          <div className="mb-2 mt-7 px-3 text-[11px] font-medium uppercase tracking-[0.14em] text-ink-3">Loại</div>
          <nav className="space-y-0.5">
            {['skill', 'agent', 'mcp', 'hook', 'plugin', 'command', 'reference'].filter((k) => counts[k]).map((k) => (
              <NavItem key={k} active={view === 'library' && libKind === k} onClick={() => go('library', k)} icon={<KindIcon kind={k} size={17} />} count={counts[k]}>{KIND[k].label}</NavItem>
            ))}
          </nav>
          {pins.size > 0 && (<>
            <div className="mb-2 mt-7 px-3 text-[11px] font-medium uppercase tracking-[0.14em] text-ink-3">Đã ghim</div>
            <nav className="scroll max-h-36 space-y-0.5 overflow-y-auto">
              {cat.items.filter((i) => pins.has(i.id)).map((i) => <NavItem key={i.id} onClick={() => setOpen(i.id)} icon={<Star size={15} className="fill-gold text-gold" />}><span className="font-mono text-[12.5px]">{i.invocation}</span></NavItem>)}
            </nav>
          </>)}
          <div className="mt-auto rounded-[22px] bg-[linear-gradient(160deg,#34405a,#262f43)] p-4 text-white shadow-[0_16px_30px_-18px_rgba(38,47,67,.8)]">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold"><Sparkles size={16} className="text-[#e3c38a]" />Cho Claude tự tra</div>
            <p className="mt-1.5 text-[12px] leading-[1.5] text-white/75">Skill <code className="font-mono">/atlas</code> đã cắm sẵn — Claude tìm đúng món trong tủ trước khi làm việc.</p>
            <button disabled={scanning} onClick={rescan} className="mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-full bg-[#e3c38a] text-[13px] font-semibold text-[#211d18] transition-colors hover:bg-[#ecd3a3] disabled:opacity-60"><RefreshCw size={14} className={scanning ? 'animate-spin' : ''} />{scanning ? 'Đang quét…' : 'Quét lại tủ đồ'}</button>
            <div className="mt-2 text-center text-[11px] text-white/60">quét {ago(cat.scannedAt)} · {new Date(cat.scannedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</div>
          </div>
        </aside>

        <main className="scroll min-w-0 flex-1 overflow-y-auto bg-[radial-gradient(900px_500px_at_80%_-10%,#fbf6ee_0%,transparent_60%),linear-gradient(180deg,#f7f2ea,#f1e9de)]">
          {view === 'overview' && <Overview {...ctx} go={go} />}
          {view === 'library' && <Library {...ctx} kind={libKind} setKind={setLibKind} />}
          {view === 'cleanup' && <Cleanup {...ctx} />}
          {view === 'chat' && <ChatView cat={cat} onOpen={setOpen} />}
          {view === 'graph' && <><PageHead eyebrow="Quan hệ" title="Bên trong mỗi plugin" sub="Mỗi plugin là một cái cây: tâm là plugin, vòng trong là từng loại, vòng ngoài là từng món. Đường đứt đỏ là hai món trùng nội dung hoặc che nhau." /><GraphView cat={cat} onOpen={setOpen} /></>}
        </main>
      </div>

      {open && <DetailSheet id={open} {...ctx} onClose={() => setOpen(undefined)} onEnriched={load} />}
      {review && <ReviewDialog ops={review} onClose={() => setReview(undefined)} onDone={() => { load(); setHist((h) => h + 1); }} />}
      {palette !== false && <Palette cat={cat} initial={palette} pins={pins} onClose={() => setPalette(false)} onOpen={(id) => { setPalette(false); setOpen(id); }} />}
    </div>
  );
}

type Ctx = { cat: CatalogRes; pins: Set<string>; togglePin: (id: string) => void; onOpen: (id: string) => void; ask: (q: string) => void; review: (ops: Op[]) => void; hist: number; refresh: () => void };
const countOf = (cat: CatalogRes, k: string) => cat.items.filter((i) => i.kind === k).length;

// ───────────────────────────── Tổng quan ─────────────────────────────
function Overview({ cat, onOpen, ask, go }: Ctx & { go: (v: View, k?: string) => void }) {
  const skills = cat.items.filter((i) => i.kind === 'skill' || i.kind === 'command');
  const used = (l: Item[]) => l.filter((i) => usedCount(i) > 0).length;
  const plugins = cat.items.filter((i) => i.kind === 'plugin');
  const never = skills.length - used(skills);
  const dup = cat.rels.filter((r) => r.type === 'duplicate_of').length;
  const warnN = cat.warnings.length + cat.items.filter((i) => i.warnings > 0).length;
  const L = cat.listing;
  const usedInvisible = skills.filter((i) => usedCount(i) > 0 && (i.status.listing === 'name-only' || i.status.listing === 'truncated')).length;
  const unusedVisible = skills.filter((i) => usedCount(i) === 0 && (i.status.listing === 'full' || i.status.listing === 'truncated')).length;
  const gold = usedInvisible > 0 ? { n: usedInvisible, t: 'Món anh dùng đang bị giấu', f: 'Mở Dọn tủ để trả lại mô tả cho chúng' } : { n: unusedVisible, t: 'Chưa dùng mà đang chiếm chỗ mô tả', f: 'Món anh dùng đều được thấy rõ — dọn bớt để giữ vậy' };
  const top = cat.items.filter((i) => ['skill', 'command', 'agent', 'mcp'].includes(i.kind) && usedCount(i) > 0).sort((a, b) => usedCount(b) - usedCount(a)).slice(0, 6);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

  const W = 6; // transcript chỉ giữ ~30 ngày ⇒ 6 tuần là phần có dữ liệu thật
  const weeks = (k: string[]) => { const s = new Array(W).fill(0); for (const i of cat.items) if (k.includes(i.kind) && i.usage?.weekly) i.usage.weekly.slice(-W).forEach((v, w) => { s[w] += v; }); return s; };
  const wSkill = weeks(['skill', 'command']), wAgent = weeks(['agent']), wMcp = weeks(['mcp']);
  const calls = [...wSkill, ...wAgent, ...wMcp].reduce((a, b) => a + b, 0);
  const labels = Array.from({ length: W }, (_, w) => { const d = new Date(Date.now() - (W - 1 - w) * 7 * 86400000); return `${d.getDate()}/${d.getMonth() + 1}`; });

  const tiles = [
    { kind: 'skill', n: skills.length, unit: 'skill · lệnh', u: used(skills), total: skills.length, note: 'đã từng dùng' },
    { kind: 'agent', n: countOf(cat, 'agent'), unit: 'agent', u: used(cat.items.filter((i) => i.kind === 'agent')), total: countOf(cat, 'agent'), note: 'đã từng giao việc' },
    { kind: 'mcp', n: countOf(cat, 'mcp'), unit: 'server', u: used(cat.items.filter((i) => i.kind === 'mcp')), total: countOf(cat, 'mcp'), note: 'đã từng gọi' },
    { kind: 'plugin', n: plugins.length, unit: 'plugin', u: plugins.filter((p) => p.status.enabled === 'yes').length, total: plugins.length, note: 'đang bật' },
  ];
  const mix = ['skill', 'agent', 'mcp', 'hook', 'plugin'].map((k) => ({ k, n: cat.items.filter((i) => i.kind === k || (k === 'skill' && i.kind === 'command')).length })).filter((m) => m.n);
  const mixTotal = mix.reduce((s, m) => s + m.n, 0) || 1;
  const seen = L ? pct(L.withDescription, L.total) : 0;
  const today = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <>
      <PageHead eyebrow={today} title="Chào anh Trí" sub={<>Tủ đồ có <b className="font-semibold text-ink">{cat.items.length} món</b> — đây là những gì Claude thật sự nhìn thấy, dùng tới, và bỏ quên.</>}
        right={<SearchPill onClick={() => ask('')} />} />
      <div className="space-y-5 px-9 pb-10 pt-5">
        {/* HERO — nền ấm như nắng chiều, số mảnh thật to, thẻ trắng nổi bên phải */}
        <section className="float-in relative overflow-hidden rounded-[34px] shadow-[0_30px_60px_-34px_rgba(80,55,30,.55)]" style={{ background: 'radial-gradient(620px 420px at 82% 8%, rgba(255,240,214,.95) 0%, transparent 62%), radial-gradient(520px 380px at 6% 115%, rgba(150,112,72,.55) 0%, transparent 62%), linear-gradient(128deg, #e2cfb4 0%, #cfb393 46%, #b39272 100%)' }}>
          <div aria-hidden className="pointer-events-none absolute -right-24 top-10 h-72 w-72 rounded-full bg-[#fff3dc]/50 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-28 left-1/3 h-72 w-96 rounded-full bg-[#8a6a4a]/25 blur-3xl" />
          <div className="relative grid gap-6 p-9 lg:grid-cols-[minmax(0,1fr)_330px]">
            <div className="flex min-w-0 flex-col text-[#2a2118]">
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-[#4a3b2c]"><span className="h-2 w-2 rounded-full bg-[#2a2118]" />Claude đọc được đủ mô tả của</div>
              <div className="mt-3 flex items-start">
                <span className="num-display text-[176px] text-[#211a12]">{seen}</span>
                <span className="mt-6 text-[56px] font-light text-[#3a2d20]">%</span>
              </div>
              <p className="mt-1 max-w-[460px] text-[15px] leading-[1.55] text-[#3f3225]">
                {L ? <>skill trong danh sách thật ({L.withDescription}/{L.total}). Phần còn lại bị cắt cụt hoặc chỉ còn tên — Claude gần như không tự gọi chúng.</> : 'Chưa đọc được danh sách thật — mở một phiên Claude Code rồi quét lại.'}
              </p>
              <div className="mt-auto flex flex-wrap gap-2 pt-7">
                {INTENTS.map(({ label, q, icon: I }) => (
                  <button key={label} onClick={() => ask(q)} className="glass inline-flex h-9 items-center gap-1.5 rounded-full border border-white/60 px-3.5 text-[13px] font-medium text-[#2a2118] transition-all hover:-translate-y-px hover:bg-white/80"><I size={14} className="text-[#6b5640]" />{label}</button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-4">
              <div className="glass rounded-[24px] border border-white/60 p-5 shadow-[0_18px_40px_-24px_rgba(60,40,20,.5)]">
                <div className="flex items-baseline justify-between"><span className="text-[13px] font-medium text-ink-2">Trong tủ</span><span className="tnum text-[12px] text-ink-3">{cat.items.length} món</span></div>
                <div className="mt-3 flex h-3 gap-[3px] overflow-hidden rounded-full">
                  {mix.map((m) => <span key={m.k} title={`${KIND[m.k].label}: ${m.n}`} style={{ width: `${(m.n / mixTotal) * 100}%`, background: KIND[m.k].dot }} />)}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5">
                  {mix.map((m) => <button key={m.k} onClick={() => go('library', m.k)} className="flex items-center gap-2 text-left text-[12.5px] text-ink-2 hover:text-ink"><i className="h-2 w-2 rounded-full" style={{ background: KIND[m.k].dot }} />{KIND[m.k].label}<span className="tnum ml-auto text-ink">{m.n}</span></button>)}
                </div>
              </div>
              <button onClick={() => go('cleanup')} className="lift group rounded-[24px] bg-[#ecc982] p-5 text-left text-[#2a2118] shadow-[0_18px_40px_-22px_rgba(120,80,20,.6)]">
                <div className="flex items-center justify-between text-[13px] font-medium"><span>{gold.t}</span><ArrowUpRight size={18} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></div>
                <div className="num-display mt-2 text-[64px]">{gold.n}</div>
                <div className="mt-1 text-[12.5px] text-[#5a4526]">{gold.f}</div>
              </button>
            </div>
          </div>
        </section>

        {/* 4 thẻ theo loại */}
        <div className="grid grid-cols-2 gap-5 xl:grid-cols-4">
          {tiles.map((t, k) => {
            const K = KIND[t.kind]; const I = K.icon; const p = pct(t.u, t.total);
            return (
              <button key={t.kind} onClick={() => go('library', t.kind)} className="card lift group p-6 text-left float-in" style={{ animationDelay: `${80 + k * 50}ms` }}>
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full" style={{ background: K.bg, color: K.dot }}><I size={19} strokeWidth={2} /></span>
                  <span className="flex-1 text-[15px] font-medium">{K.label}</span>
                  <ArrowUpRight size={17} className="text-ink-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </div>
                <div className="mt-5 flex items-baseline gap-2"><span className="num-display text-[54px]">{t.n}</span><span className="text-[13.5px] text-ink-3">{t.unit}</span></div>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-panel"><div className="h-full rounded-full" style={{ width: `${Math.max(3, p)}%`, background: K.dot }} /></div>
                <div className="mt-2.5 flex items-center gap-2"><Delta good={p >= 30}>{p}%</Delta><span className="text-[12.5px] text-ink-2">{t.note}</span></div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-12 gap-5">
          <div className="card col-span-12 flex flex-col p-6 lg:col-span-4">
            <CardHead title="Claude thấy gì" hint="Danh sách skill thật Claude nhận lúc mở phiên" />
            {L ? (<>
              <div className="flex flex-1 items-center justify-center py-1">
                <Donut size={208} center={`${seen}%`} sub="đủ mô tả" parts={[
                  { value: L.withDescription, color: '#34405a', label: 'Đủ mô tả' },
                  { value: L.truncated ?? 0, color: '#c39a4f', label: 'Bị cắt cụt' },
                  { value: L.nameOnly, color: '#d9cbb7', label: 'Chỉ tên' },
                ]} />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[['Đủ', L.withDescription, '#34405a'], ['Bị cắt', L.truncated ?? 0, '#c39a4f'], ['Chỉ tên', L.nameOnly, '#d9cbb7']].map(([l, n, c]) => (
                  <div key={l as string} className="rounded-[16px] bg-panel py-2.5"><div className="flex items-center justify-center gap-1.5 text-[12px] text-ink-2"><i className="h-2 w-2 rounded-full" style={{ background: c as string }} />{l}</div><div className="tnum mt-0.5 text-[18px] font-medium">{n}</div></div>
                ))}
              </div>
            </>) : <p className="text-[13px] text-ink-3">Chưa đọc được danh sách thật — mở một phiên Claude Code rồi quét lại.</p>}
          </div>

          <div className="card col-span-12 p-6 lg:col-span-8">
            <CardHead title="Dùng nhiều nhất" hint="Anh gõ + Claude tự gọi + bộ đếm trọn đời của Claude Code"
              right={<button onClick={() => go('library', 'all')} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-medium text-white shadow-[0_8px_18px_-10px_rgba(52,64,90,.7)] transition-colors hover:bg-[#2a3449]">Xem thư viện<ArrowUpRight size={15} /></button>} />
            <div className="mb-3 flex items-baseline gap-2"><span className="num-display text-[48px]">{top.reduce((s, i) => s + usedCount(i), 0)}</span><span className="text-[13px] text-ink-3">lần gọi của 6 món đứng đầu</span></div>
            <Bars height={230} onPick={onOpen} data={top.map((i, k) => ({ id: i.id, label: i.invocation.replace(/^[/@]/, '').split(':').pop()!, value: usedCount(i), color: k === 0 ? '#34405a' : i.kind === 'skill' || i.kind === 'command' ? '#a9b4c8' : '#dcc08c' }))} />
          </div>

          <div className="card col-span-12 p-6 lg:col-span-7">
            <CardHead title="Hoạt động 6 tuần" hint="Lần Claude gọi — đọc từ transcript (Claude Code giữ ~30 ngày)" right={<div className="flex gap-3 text-[12.5px] text-ink-2"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#8a9bb8]" />Skill</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-accent" />Agent</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-gold" />MCP</span></div>} />
            <div className="tnum mb-2 flex items-baseline gap-2"><span className="num-display text-[48px]">{calls}</span><span className="text-[13px] text-ink-3">lần gọi</span></div>
            <Line labels={labels} series={[{ name: 'Skill', color: '#8a9bb8', values: wSkill }, { name: 'Agent', color: '#34405a', values: wAgent }, { name: 'MCP', color: '#c39a4f', values: wMcp }]} />
          </div>

          <div className="col-span-12 grid gap-4 lg:col-span-5">
            {[
              { icon: EyeOff, label: 'Chưa từng dùng', n: never, foot: `${pct(never, skills.length)}% số skill — ứng viên chỉ hiện tên` },
              { icon: Layers, label: 'Trùng nội dung', n: dup, foot: 'cặp cài ở hai chỗ' },
              { icon: AlertTriangle, label: 'Cần để ý', n: warnN, foot: 'symlink hỏng · cảnh báo an ninh' },
            ].map(({ icon: I, label, n, foot }) => (
              <button key={label} onClick={() => go('cleanup')} className="card lift group flex items-center gap-5 px-6 py-5 text-left">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-panel text-accent"><I size={20} /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] text-ink-2">{label}</div>
                  <div className="text-[12px] text-ink-3">{foot}</div>
                </div>
                <span className="num-display text-[44px]">{n}</span>
                <ArrowUpRight size={17} className="text-ink-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

// ───────────────────────────── Thư viện ─────────────────────────────
function Library({ cat, kind, setKind, onOpen, pins }: Ctx & { kind: string; setKind: (k: string) => void }) {
  const [q, setQ] = useState('');
  const [scope, setScope] = useState('all');
  const [group, setGroup] = useState<'source' | 'purpose' | 'flat'>('purpose');
  const [sort, setSort] = useState<'name' | 'used'>('name');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  // Tìm theo NGHĨA (cùng máy với ⌘K) + vẫn giữ khớp chữ, để gõ tên đúng vẫn ra.
  const [sem, setSem] = useState<{ q: string; rank: Map<string, number>; why: Map<string, string> }>();
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const qq = q.trim();
    if (!qq) { setSem(undefined); return; }
    setSearching(true);
    const t = setTimeout(() => api.find(qq, kind === 'all' ? undefined : kind, 60)
      .then((r) => { const { strong } = splitRelevant(r); setSem({ q: qq, rank: new Map(strong.map((h, n) => [h.id, n])), why: new Map(strong.map((h) => [h.id, h.why ?? ''])) }); })
      .catch(() => setSem(undefined)).finally(() => setSearching(false)), 280);
    return () => clearTimeout(t);
  }, [q, kind]);
  const items = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const rank = sem?.q === q.trim() ? sem.rank : undefined;
    const r = cat.items.filter((i) => (kind === 'all' || i.kind === kind || (kind === 'skill' && i.kind === 'command'))
      && (scope === 'all' || (scope === 'project' ? i.scope === 'project' || i.scope === 'local' : i.scope === scope))
      && (!ql || rank?.has(i.id) || i.invocation.toLowerCase().includes(ql) || (i.description ?? '').toLowerCase().includes(ql)));
    if (ql && sort === 'name') {
      // Đang tìm: món hợp nhất lên đầu (theo nghĩa), rồi tới món chỉ trùng chữ.
      const score = (i: Item) => rank?.get(i.id) ?? 1000 + (i.invocation.toLowerCase().includes(ql) ? 0 : 1);
      return [...r].sort((a, b) => score(a) - score(b) || a.invocation.localeCompare(b.invocation));
    }
    return [...r].sort(sort === 'used' ? (a, b) => usedCount(b) - usedCount(a) : (a, b) => a.invocation.localeCompare(b.invocation));
  }, [cat, q, kind, scope, sort, sem]);
  const groups = useMemo(() => {
    if (group === 'flat') return [['', items]] as Array<[string, Item[]]>;
    const m = new Map<string, Item[]>();
    if (group === 'purpose') {
      const label = new Map(cat.purposes.map((p) => [p.id, p.label]));
      for (const i of items) { const g = label.get(i.purpose ?? '') ?? 'Khác'; m.set(g, [...(m.get(g) ?? []), i]); }
      return [...m.entries()].sort((a, b) => (a[0] === 'Khác' ? 1 : b[0] === 'Khác' ? -1 : b[1].length - a[1].length));
    }
    // Theo BỘ: mỗi plugin / mỗi repo cài rời (vd bộ game dev) / mỗi project là một nhóm riêng.
    const meta = new Map<string, ReturnType<typeof bundleOf>>();
    for (const i of items) { const b = bundleOf(i); meta.set(b.id, b); m.set(b.id, [...(m.get(b.id) ?? []), i]); }
    return [...m.entries()].sort((a, b) => meta.get(a[0])!.order - meta.get(b[0])!.order || b[1].length - a[1].length);
  }, [items, group, cat]);
  const bundleMeta = useMemo(() => new Map(items.map((i) => { const b = bundleOf(i); return [b.id, b] as const; })), [items]);
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const toggleFold = (g: string) => setFolded((f) => { const n = new Set(f); n.has(g) ? n.delete(g) : n.add(g); return n; });
  const usedN = items.filter((i) => usedCount(i) > 0).length;

  return (
    <>
      <PageHead eyebrow="Thư viện" title={kind === 'all' ? 'Mọi thứ đã cài' : KIND[kind]?.label ?? 'Thư viện'}
        sub={<><b className="font-semibold text-ink">{items.length} món</b> · {usedN} món từng dùng · bấm một thẻ để xem nó làm gì, khi nào dùng, gọi thế nào.</>} />
      <div className="sticky top-0 z-10 px-9 pb-3 pt-4">
        <div className="glass flex flex-wrap items-center gap-2 rounded-full border border-white/70 p-1.5 pl-4 shadow-[0_14px_30px_-22px_rgba(60,45,30,.45)]">
          <Search size={15} className="text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo việc muốn làm, vd: làm game 3D" className="h-9 w-72 bg-transparent text-[13.5px] outline-none placeholder:text-ink-3" />
          {searching ? <RefreshCw size={13} className="animate-spin text-ink-3" /> : q && <button onClick={() => setQ('')} aria-label="Xoá" className="text-ink-3 hover:text-ink"><X size={14} /></button>}
          <Seg v={kind} set={setKind} opts={[['all', 'Tất cả'], ['skill', 'Skill'], ['agent', 'Agent'], ['mcp', 'MCP'], ['hook', 'Hook'], ['plugin', 'Plugin'], ['reference', 'Tham khảo']]} />
          <select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Nơi cài" className="h-9 rounded-full border border-line bg-canvas px-3 text-[12.5px] text-ink-2 outline-none hover:text-ink focus:border-accent">
            {[['all', 'Mọi nơi'], ['user', 'Của anh'], ['project', 'Project'], ['plugin', 'Plugin'], ['claude_ai', 'claude.ai']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <div className="ml-auto flex flex-wrap gap-2">
            <Seg v={group} set={setGroup} opts={[['purpose', 'Mục đích'], ['source', 'Theo bộ'], ['flat', 'Phẳng']]} />
            <Seg v={sort} set={setSort} opts={[['name', 'A–Z'], ['used', 'Dùng nhiều']]} />
            <div className="flex h-9 items-center rounded-full border border-line bg-panel p-0.5">
              {([['grid', LayoutGrid, 'Lưới thẻ'], ['list', List, 'Danh sách']] as const).map(([k, I, t]) => (
                <button key={k} title={t} aria-label={t} onClick={() => setLayout(k)} className={`grid h-full w-9 place-items-center rounded-full transition-colors ${layout === k ? 'bg-accent text-white' : 'text-ink-3 hover:text-ink'}`}><I size={15} /></button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="px-9 pb-12">
        {!items.length && <div className="card mt-2"><Empty icon={<Search size={18} />} title="Không có món nào khớp bộ lọc" body="Thử bỏ bớt bộ lọc, hoặc dùng ⌘K để tìm theo nghĩa." /></div>}
        {groups.map(([g, list]) => (
          <section key={g} className="mt-5">
            {g && group === 'source' && bundleMeta.get(g) ? (
              <BundleHead b={bundleMeta.get(g)!} list={list} folded={folded.has(g)} onFold={() => toggleFold(g)} />
            ) : g && <div className="mb-3 flex items-baseline gap-3"><h2 className="text-[22px]">{g}</h2><span className="tnum text-[13px] text-ink-3">{list.length} món</span><span className="ml-2 h-px flex-1 bg-line-strong/70" /></div>}
            {folded.has(g) ? null : layout === 'grid'
              ? <div className="grid grid-cols-[repeat(auto-fill,minmax(258px,1fr))] gap-4">{list.map((i) => <ItemCard key={i.id} i={i} pinned={pins.has(i.id)} onOpen={onOpen} />)}</div>
              : <div className="card px-5 py-1">
                  <div className="grid grid-cols-[minmax(0,2.2fr)_110px_minmax(0,3fr)_96px_84px] gap-4 border-b border-line py-2.5 text-[12px] font-medium text-ink-3"><span>Tên gọi</span><span>Loại</span><span>Mô tả</span><span>Claude thấy</span><span className="text-right">Đã dùng</span></div>
                  {list.map((i) => <Row key={i.id} i={i} pinned={pins.has(i.id)} onOpen={onOpen} />)}
                </div>}
          </section>
        ))}
      </div>
    </>
  );
}

/** Đầu nhóm "Theo bộ": tên bộ to · nó là gì · đếm theo loại · gập/mở. */
function BundleHead({ b, list, folded, onFold }: { b: ReturnType<typeof bundleOf>; list: Item[]; folded: boolean; onFold: () => void }) {
  const counts = ['skill', 'agent', 'mcp', 'hook', 'plugin', 'output_style'].map((k) => [k, list.filter((i) => (k === 'skill' ? i.kind === 'skill' || i.kind === 'command' : i.kind === k)).length] as const).filter(([, n]) => n);
  const isGame = /game/i.test(b.label);
  return (
    <button onClick={onFold} className="glass mb-3 flex w-full items-center gap-4 rounded-[22px] border border-white/70 px-5 py-4 text-left shadow-[0_14px_30px_-24px_rgba(60,45,30,.45)] transition-colors hover:bg-white/60">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-accent-soft text-accent">
        {isGame ? <Gamepad2 size={20} /> : b.type === 'plugin' ? <Layers size={19} /> : b.type === 'project' ? <FolderOpen size={19} /> : b.type === 'repo' ? <LibraryIcon size={19} /> : <Sparkles size={19} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-3"><span className="truncate text-[21px] text-ink">{b.label}</span><span className="tnum text-[13px] text-ink-3">{list.length} món</span></span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink-3">
          {b.sub && <span>{b.sub}</span>}
          {counts.map(([k, n]) => <span key={k} className="inline-flex items-center gap-1"><KindIcon kind={k} size={12} />{n} {KIND[k]?.label.toLowerCase() ?? k}</span>)}
          {b.url && <a href={b.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-0.5 text-accent hover:underline">GitHub<ArrowUpRight size={12} /></a>}
        </span>
      </span>
      <ChevronRight size={18} className={`shrink-0 text-ink-3 transition-transform ${folded ? '' : 'rotate-90'}`} />
    </button>
  );
}

/** Thẻ một món: chấm màu theo loại · tên gọi · mô tả 2 dòng · chân thẻ: nơi cài · Claude thấy · số lần dùng. */
function ItemCard({ i, onOpen, pinned }: { i: Item; onOpen: (id: string) => void; pinned?: boolean }) {
  const K = KIND[i.kind] ?? KIND.output_style; const I = K.icon; const n = usedCount(i);
  const week = i.usage?.weekly?.slice(-8) ?? [];
  const wmax = Math.max(1, ...week);
  return (
    <button onClick={() => onOpen(i.id)} className="card lift group flex min-h-[176px] flex-col p-5 text-left">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: K.bg, color: K.dot }}><I size={18} strokeWidth={2} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-mono text-[13px] font-medium text-ink">{i.invocation}</span>
            {pinned && <Star size={12} className="shrink-0 fill-gold text-gold" />}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ink-3"><span style={{ color: K.text }}>{K.label}</span><span>·</span><span className="truncate">{where(i)}</span></div>
        </div>
        {i.warnings > 0 && <AlertTriangle size={14} className="shrink-0 text-[#b8664f]" />}
      </div>
      <p className="clamp-2 mt-3 text-[13px] leading-[1.55] text-ink-2">{i.vi || i.description || <span className="text-ink-3">Không có mô tả.</span>}</p>
      <div className="mt-auto flex items-end gap-2 pt-4">
        {i.status.listing !== 'unknown' && <SeenPill l={i.status.listing} />}
        {i.paid && <span title={i.paid} className="inline-flex h-5 items-center rounded-full bg-[#fbf3de] px-2 text-[11.5px] font-medium text-[#6b5220]">💰 trả phí</span>}
        {i.ref?.status && <span className="inline-flex h-5 items-center rounded-full bg-[#eeebf4] px-2 text-[11.5px] font-medium text-[#4f4470]">{i.ref.status}</span>}
        {i.status.enabled === 'no' && <span className="inline-flex h-5 items-center rounded-full bg-[#f6e7e1] px-2 text-[11.5px] font-medium text-[#94493a]">Tắt</span>}
        {i.status.effective === 'no' && i.status.enabled !== 'no' && <span className="inline-flex h-5 items-center rounded-full bg-panel px-2 text-[11.5px] font-medium text-ink-2">Bị che</span>}
        <span className="ml-auto flex items-end gap-2">
          {week.some((v) => v) && <span className="flex h-5 items-end gap-[2px]" aria-hidden>{week.map((v, k) => <span key={k} className="w-[3px] rounded-full" style={{ height: `${Math.max(2, (v / wmax) * 20)}px`, background: v ? K.dot : '#e5dccf' }} />)}</span>}
          <span className="tnum text-[12.5px]">{n ? <><b className="font-semibold text-ink">{n}</b><span className="text-ink-3"> lần</span></> : <span className="text-ink-3">{i.usage ? 'chưa dùng' : '—'}</span>}</span>
        </span>
      </div>
    </button>
  );
}

function Seg({ v, set, opts }: { v: string; set: (x: any) => void; opts: Array<[string, string]> }) {
  return (
    <div className="flex h-9 items-center rounded-full border border-line bg-panel p-0.5">
      {opts.map(([k, l]) => <button key={k} onClick={() => set(k)} className={`h-full rounded-full px-3 text-[12.5px] transition-colors ${v === k ? 'bg-canvas font-medium text-ink shadow-[0_1px_3px_rgba(60,45,30,.12)]' : 'text-ink-2 hover:text-ink'}`}>{l}</button>)}
    </div>
  );
}

function Row({ i, onOpen, pinned }: { i: Item; onOpen: (id: string) => void; pinned?: boolean }) {
  const n = usedCount(i);
  return (
    <button onClick={() => onOpen(i.id)} className="grid w-full grid-cols-[minmax(0,2.2fr)_110px_minmax(0,3fr)_96px_84px] items-center gap-4 border-b border-line py-2.5 text-left transition-colors duration-100 last:border-b-0 hover:bg-panel/70">
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate font-mono text-[12.5px] text-ink">{i.invocation}</span>
        {pinned && <Star size={12} className="shrink-0 fill-gold text-gold" />}
        {i.status.enabled === 'no' && <span className="shrink-0 rounded-full bg-[#f6e7e1] px-1.5 text-[11px] font-medium text-[#94493a]">Tắt</span>}
        {i.status.effective === 'no' && i.status.enabled !== 'no' && <span className="shrink-0 rounded-full bg-panel px-1.5 text-[11px] font-medium text-ink-2">Bị che</span>}
        {i.warnings > 0 && <AlertTriangle size={12} className="shrink-0 text-[#b8664f]" />}
      </span>
      <span><KindBadge kind={i.kind} /></span>
      <span className="truncate text-[13px] text-ink-2">{i.vi || i.description}</span>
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
function Cleanup({ cat, onOpen, pins, review, hist, refresh }: Ctx) {
  const [swipe, setSwipe] = useState<Item[]>();
  const [cmp, setCmp] = useState<[string, string]>();
  const skills = cat.items.filter((i) => i.kind === 'skill' || i.kind === 'command');
  const byId = new Map(cat.items.map((i) => [i.id, i]));
  const groups: Array<{ id: string; title: string; why: string; tone: string; items: Item[] }> = [
    { id: 'used-invisible', title: 'Anh có dùng, nhưng Claude không đọc được đủ mô tả', why: 'Ưu tiên số một: trả lại mô tả cho chúng bằng cách chuyển đồ không dùng sang name-only.', tone: '#86642a', items: skills.filter((i) => usedCount(i) > 0 && (i.status.listing === 'name-only' || i.status.listing === 'truncated')) },
    { id: 'unused-visible', title: 'Chưa từng dùng mà đang chiếm chỗ mô tả', why: 'Ứng viên chuyển sang name-only: vẫn gọi được bằng /tên, nhưng nhường ngân sách cho món anh cần.', tone: '#5c554c', items: skills.filter((i) => usedCount(i) === 0 && (i.status.listing === 'full' || i.status.listing === 'truncated') && i.usage?.verdict === 'drop') },
    { id: 'shadowed', title: 'Bị bản khác che', why: 'Cùng tên gọi ở nơi khác; bản kia đang có hiệu lực, bản này không bao giờ được dùng.', tone: '#5c554c', items: cat.items.filter((i) => i.status.effective === 'no') },
    { id: 'drop', title: 'Lâu không dùng', why: 'Không dùng quá 90 ngày, hoặc chưa từng dùng sau 14 ngày ân hạn. Không dùng ≠ vô dụng — anh quyết.', tone: '#5c554c', items: skills.filter((i) => i.usage?.verdict === 'drop') },
  ];
  const dups = cat.rels.filter((r) => r.type === 'duplicate_of').map((r) => [byId.get(r.from), byId.get(r.to)]).filter(([a, b]) => a && b) as Array<[Item, Item]>;
  const broken = cat.warnings.filter((w) => /symlink hỏng|không tồn tại|hỏng/.test(w));
  const [openGroup, setOpenGroup] = useState<string>('used-invisible');

  return (
    <>
      {swipe && <SwipeDeck items={swipe} onClose={() => setSwipe(undefined)} onReview={(ops) => { setSwipe(undefined); review(ops); }} />}
      {cmp && <CompareDialog a={cmp[0]} b={cmp[1]} onClose={() => setCmp(undefined)} />}
      <PageHead title="Dọn tủ" sub="Atlas chỉ đề xuất; mọi thay đổi đều xem trước, có backup và hoàn tác được." right={<span className="rounded-[10px] bg-accent-soft px-3 py-1.5 text-[12.5px] font-medium text-accent">An toàn · hoàn tác được</span>} />
      <div className="px-8 py-7">
        <div className="space-y-4">
          <HookToggle cat={cat} onReview={review} />
          <History refreshKey={hist} onUndone={refresh} />
          <ProjectGroups cat={cat} pins={pins} onReview={review} />
          {groups.map((g) => (
            <section key={g.id} className="card overflow-hidden">
              <button onClick={() => setOpenGroup(openGroup === g.id ? '' : g.id)} className="flex w-full items-start gap-3 px-5 py-4 text-left hover:bg-rail">
                <ChevronRight size={16} className={`mt-0.5 shrink-0 text-ink-3 transition-transform ${openGroup === g.id ? 'rotate-90' : ''}`} />
                <div className="min-w-0 flex-1"><div className="text-[14px] font-semibold">{g.title}</div><div className="mt-0.5 text-[13px] text-ink-3">{g.why}</div></div>
                <span className="num-display text-[34px]" style={{ color: g.items.length ? g.tone : '#786f64' }}>{g.items.length}</span>
              </button>
              {(g.id === 'unused-visible' || g.id === 'drop') && (() => {
                const own = g.items.filter((i) => i.scope !== 'plugin' && i.override !== 'name-only' && i.override !== 'off');
                return own.length > 0 && (
                  <div className="flex flex-wrap items-center gap-3 border-t border-line bg-panel/60 px-5 py-3 text-[12.5px] text-ink-2">
                    <button onClick={() => review(own.map((i) => ({ type: 'skill_override', name: i.invocation.replace(/^\//, ''), value: 'name-only' })))} className="h-9 rounded-[11px] bg-accent px-3.5 text-[13px] font-medium text-white shadow-[0_6px_16px_-8px_rgba(52,64,90,.55)] hover:bg-[#2a3449]">Chuyển {own.length} món sang chỉ hiện tên</button>
                    <button onClick={() => setSwipe(own)} className="h-9 rounded-[11px] border border-line-strong bg-canvas px-3.5 text-[13px] font-medium text-ink hover:bg-hover">Dọn từng món (quẹt thẻ)</button>
                    <span>Vẫn gọi được bằng /tên — chỉ nhường chỗ mô tả.{own.length < g.items.length ? ` ${g.items.length - own.length} món của plugin (hoặc đã đặt) không đổi ở đây.` : ''}</span>
                  </div>
                );
              })()}
              {openGroup === g.id && (
                <div className="border-t border-line px-5 pb-2">
                  {g.items.length ? g.items.slice(0, 60).map((i) => <Row key={i.id} i={i} pinned={pins.has(i.id)} onOpen={onOpen} />) : <p className="py-4 text-[13px] text-ink-3">Không có — tốt.</p>}
                  {g.items.length > 60 && <p className="py-3 text-[12.5px] text-ink-3">… và {g.items.length - 60} món nữa — xem đủ ở Thư viện.</p>}
                </div>
              )}
            </section>
          ))}
          <section className="card overflow-hidden">
            <div className="flex items-start gap-3 px-5 py-4"><Layers size={16} className="mt-0.5 text-ink-3" /><div className="flex-1"><div className="text-[14px] font-semibold">Trùng nội dung, khác tên</div><div className="mt-0.5 text-[13px] text-ink-3">Cùng một file, cài ở hai chỗ — thường giữ một là đủ.</div></div><span className="tnum text-[18px] font-semibold">{dups.length}</span></div>
            {dups.length > 0 && <div className="border-t border-line px-5 py-1">{dups.map(([a, b], k) => (
              <div key={k} className="flex items-center gap-2 border-b border-line py-2 text-[12.5px] last:border-b-0">
                <button onClick={() => onOpen(a.id)} className="truncate font-mono hover:text-accent">{a.invocation}</button><span className="text-ink-3">=</span>
                <button onClick={() => onOpen(b.id)} className="truncate font-mono hover:text-accent">{b.invocation}</button>
                <span className="ml-auto shrink-0 text-ink-3">{where(a)} · {where(b)}</span>
                <button onClick={() => setCmp([a.id, b.id])} className="shrink-0 rounded-[8px] border border-line-strong px-2 py-0.5 text-[12px] font-medium hover:bg-hover">So sánh</button>
              </div>))}</div>}
          </section>
          {broken.length > 0 && (
            <section className="card px-5 py-4">
              <div className="mb-2 flex items-center gap-2 text-[14px] font-semibold"><AlertTriangle size={15} className="text-[#b8664f]" />Hỏng <span className="tnum font-normal text-ink-3">{broken.length}</span></div>
              <div className="space-y-1 text-[13px] text-ink-2">{broken.map((w) => <div key={w} className="truncate">{w.replace(/\/Users\/[^/]+/, '~')}</div>)}</div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

// ───────────────────────────── Chi tiết (kiểu Notion) ─────────────────────────────
function DetailSheet({ id, cat, pins, togglePin, onOpen, onClose, onEnriched, review }: Ctx & { id: string; onClose: () => void; onEnriched: () => void }) {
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
    <div className="fade-in fixed inset-0 z-30 flex justify-end bg-[#211d18]/20" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="sheet-in scroll h-full w-[min(900px,94vw)] overflow-y-auto border-l border-line bg-canvas shadow-[-12px_0_40px_rgba(16,24,40,.08)]">
        <div className="sticky top-0 z-10 flex h-12 items-center gap-2 border-b border-line bg-canvas/95 px-6 backdrop-blur-sm">
          {o && <><KindBadge kind={o.kind} /><span className="text-[13px] text-ink-3">{where(o)}{o.version ? ` · v${o.version}` : ''}</span></>}
          <div className="ml-auto flex items-center gap-1">
            {o && <Button variant="ghost" onClick={() => togglePin(id)} title="Ghim lên thanh bên, ưu tiên khi tìm"><Star size={14} className={pins.has(id) ? 'fill-gold text-gold' : ''} />{pins.has(id) ? 'Đã ghim' : 'Ghim'}</Button>}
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
                <Button onClick={() => { copy(o.invocation ?? ''); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>{copied ? <><Check size={14} className="text-[#4f6840]" />Đã copy</> : <><Copy size={14} />Copy</>}</Button>
              </div>
            )}

            <ActionsRow o={o} review={review} />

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
              {aiErr && <p className="mb-2 text-[13px] text-[#94493a]">Chưa tóm được: {aiErr}. Thử lại sau ít phút.</p>}
              {d.knowledge ? (
                <div className="rounded-xl border border-line p-5 text-[13.5px] leading-[1.65]">
                  <p>{d.knowledge.summary}</p>
                  {d.knowledge.whenToUse.length > 0 && <KList title="Khi nào dùng" color="#4f6840" items={d.knowledge.whenToUse} />}
                  {d.knowledge.whenNotToUse.length > 0 && <KList title="Khi nào không" color="#94493a" items={d.knowledge.whenNotToUse} />}
                  {d.knowledge.howToInvoke && <div className="mt-4"><div className="text-[12px] font-semibold text-ink-3">Cách gọi</div><p className="mt-1 text-ink-2">{d.knowledge.howToInvoke}</p></div>}
                  {d.knowledge.limits.length > 0 && <KList title="Giới hạn" color="#5c554c" items={d.knowledge.limits} />}
                  <p className="mt-4 border-t border-line pt-3 text-[12px] text-ink-3">AI ({d.knowledge.model}) tóm từ nội dung gốc {ago(d.knowledge.at)} — đây là diễn giải, đối chiếu nội dung gốc bên dưới.</p>
                </div>
              ) : <p className="text-[13px] text-ink-3">Chưa có. AI sẽ đọc toàn bộ nội dung và viết lại bằng tiếng Việt: làm gì, khi nào dùng, khi nào không, cách gọi, giới hạn.</p>}
            </section>

            {(d.lint.length > 0 || o.warnings.length > 0 || d.security) && (
              <section className="mt-8">
                <h3 className="mb-2 text-[14px] font-semibold">Sức khoẻ</h3>
                <div className="space-y-1.5 text-[13px]">
                  {d.security && (d.security.verdict === 'PASS'
                    ? <div className="flex items-center gap-2 text-[#4f6840]"><ShieldCheck size={15} />Quét an ninh sạch (13 luật)</div>
                    : <div className={`flex gap-2 ${d.security.verdict === 'RISK' ? 'text-[#94493a]' : 'text-[#86642a]'}`}><ShieldAlert size={15} className="mt-0.5 shrink-0" /><span>{d.security.verdict === 'RISK' ? 'Rủi ro' : 'Nên xem lại'}: {d.security.findings.slice(0, 4).map((f) => `${f.rule} (dòng ${f.line})`).join(' · ')}</span></div>)}
                  {o.warnings.map((w: string) => <div key={w} className="flex gap-2 text-[#86642a]"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{w}</div>)}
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
                <dt className="text-ink-3">File</dt><dd className="break-all font-mono">{o.realPath && o.realPath !== o.path ? o.realPath : o.path}{String(o.path).startsWith('/') && <button onClick={() => api.open(o.id)} className="ml-2 inline-flex h-6 items-center gap-1 rounded-[7px] border border-line-strong bg-canvas px-2 font-sans text-[11.5px] font-medium text-ink-2 hover:bg-hover"><FolderOpen size={12} />Hiện trong Finder</button>}</dd>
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
function Palette({ cat, initial, onClose, onOpen }: { cat?: CatalogRes; initial: string; pins: Set<string>; onClose: () => void; onOpen: (id: string) => void }) {
  const [q, setQ] = useState(initial);
  const [res, setRes] = useState<Item[]>([]);
  const [sel, setSel] = useState(0);
  const [loading, setLoading] = useState(false);
  const [by, setBy] = useState<'task' | 'bundle' | 'stage' | 'rank'>('task');
  const [lst, setLst] = useState<ListRes>();        // LIỆT KÊ ĐỦ khi gõ một chữ / tên / tiền tố
  const [pack, setPack] = useState<string>();         // lọc theo một bộ cài (pack)
  const [topic, setTopic] = useState<string>();       // lọc nhanh theo chủ đề (mục đích)
  const [more, setMore] = useState(false);            // hiện cả món ít liên quan
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string>();
  const inp = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = inp.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, []);
  useEffect(() => {
    if (!q.trim()) { setRes([]); setLst(undefined); setLoading(false); return; }
    setLoading(true);
    // Một chữ / tên / tiền tố ("blender-", "rig", "godot") ⇒ LIỆT KÊ ĐỦ mọi món có chữ đó; câu nhiều chữ ⇒ tìm theo nghĩa.
    const one = /^\S{2,}$/.test(q.trim());
    const t = setTimeout(() => Promise.all([api.find(q, undefined, 60), one ? api.list(q).catch(() => undefined) : Promise.resolve(undefined)]).then(([r, l]) => { setRes(r); setLst(l && l.total > 0 ? l : undefined); setSel(0); setMore(false); setErr(undefined); }).catch((e) => { setRes([]); setErr(String(e?.message ?? e)); }).finally(() => setLoading(false)), 140);
    return () => clearTimeout(t);
  }, [q]);
  const label = useMemo(() => new Map((cat?.purposes ?? []).map((p) => [p.id, p.label])), [cat]);
  const stageLabel = useMemo(() => new Map((cat?.stages ?? []).map((p) => [p.id, p.label])), [cat]);
  const stageNo = (id: string) => Number(id.split('-')[0]) || 0;
  // Chưa gõ mà bấm chủ đề ⇒ duyệt cả chủ đề đó (món dùng nhiều lên đầu). Đã gõ ⇒ lọc kết quả.
  const { strong, weak } = useMemo(() => {
    if (!q.trim()) {
      if (!topic || !cat) return { strong: [] as Item[], weak: [] as Item[] };
      const all = cat.items.filter((i) => i.purpose === topic && ['skill', 'command', 'agent', 'mcp', 'plugin', 'reference'].includes(i.kind));
      return { strong: [...all].sort((a, b) => usedCount(b) - usedCount(a) || a.invocation.localeCompare(b.invocation)), weak: [] as Item[] };
    }
    if (lst) { const all = lst.groups.flatMap((g) => g.items); const r = topic ? all.filter((i) => i.purpose === topic) : all; return { strong: r, weak: [] as Item[] }; }
    const r = topic ? res.filter((i) => i.purpose === topic) : res;
    return topic ? { strong: r, weak: [] as Item[] } : splitRelevant(r);
  }, [q, res, lst, topic, cat]);
  const base = more ? [...strong, ...weak] : strong;
  // Các bộ (pack) có món trong kết quả — để bấm lọc. Đếm trên kết quả chưa lọc bộ.
  const packs = useMemo(() => {
    const m = new Map<string, { b: ReturnType<typeof bundleOf>; n: number }>();
    for (const r of base) { const b = bundleOf(r); const x = m.get(b.id); if (x) x.n++; else m.set(b.id, { b, n: 1 }); }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [base]);
  const shown = pack ? base.filter((r) => bundleOf(r).id === pack) : base;
  const topicCounts = useMemo(() => {
    const src = q.trim() ? (lst ? lst.groups.flatMap((g) => g.items) : res) : cat?.items ?? [];
    const m = new Map<string, number>();
    for (const i of src) if (i.purpose && (q.trim() || ['skill', 'command', 'agent', 'mcp', 'plugin', 'reference'].includes(i.kind))) m.set(i.purpose, (m.get(i.purpose) ?? 0) + 1);
    return m;
  }, [q, res, lst, cat]);
  const grouped = useMemo(() => {
    const g = new Map<string, { title: string; sub?: string; icon: React.ReactNode; items: Item[] }>();
    for (const r of shown) {
      let id: string, title: string, sub: string | undefined, icon: React.ReactNode;
      if (by === 'rank') { id = ''; title = ''; icon = null; }
      else if (by === 'task') { const t = TASK_META.find((x) => x.id === (r.task ?? 'other')) ?? TASK_META[TASK_META.length - 1]; id = t.id; title = t.label; icon = <span className="text-[14px]">{t.emoji}</span>; }
      else if (by === 'stage') { id = r.stage ?? '9'; const n = stageNo(id); title = n ? `Bước ${n} · ${stageLabel.get(id)}` : 'Khác'; icon = <span className="text-[12px] font-semibold">{n || '·'}</span>; }
      else { const b = bundleOf(r); id = b.id; title = b.label; sub = b.type === 'repo' ? 'bộ cài rời' : b.type === 'plugin' ? 'plugin' : b.type === 'project' ? 'project' : undefined; icon = /game/i.test(b.label) ? <Gamepad2 size={14} /> : <Layers size={14} />; }
      if (!g.has(id)) g.set(id, { title, sub, icon, items: [] });
      g.get(id)!.items.push(r);
    }
    const e = [...g.entries()];
    if (by === 'task') { const ord = (id: string) => TASK_META.findIndex((x) => x.id === id); return e.sort((a, b) => ord(a[0]) - ord(b[0])); }
    return by === 'stage' ? e.sort((a, b) => a[0].localeCompare(b[0])) : e;
  }, [shown, by, stageLabel]);
  const flat = grouped.flatMap(([, x]) => x.items);
  const cur = flat[sel];
  // LỘ TRÌNH GỢI Ý: mỗi bước làm lấy 1–2 món hợp nhất (danh sách đã xếp theo độ hợp) ⇒ "làm việc này thì dùng gì trước, gì sau".
  const roadmap = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const r of shown) { if (!r.stage || r.stage === 'other') continue; const l = m.get(r.stage) ?? []; if (l.length < 2) m.set(r.stage, [...l, r]); }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [shown]);
  useEffect(() => { list.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  useEffect(() => { setCopied(false); }, [sel]);
  useEffect(() => { setSel(0); }, [topic, more, pack, by]);
  useEffect(() => { setPack(undefined); }, [q, topic]);
  // Danh sách chỉ mang 260 ký tự mô tả; phần xem trước tải bản ĐẦY ĐỦ của món đang chọn (nhớ lại, không tải lại).
  const [full, setFull] = useState<Record<string, Detail>>({});
  useEffect(() => {
    if (!cur || full[cur.id]) return;
    const t = setTimeout(() => api.item(cur.id).then((d) => setFull((f) => ({ ...f, [cur.id]: d }))).catch(() => {}), 120);
    return () => clearTimeout(t);
  }, [cur, full]);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, flat.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
    if (e.key === 'Enter' && cur) onOpen(cur.id);
    if (e.key === 'Escape') onClose();
  };
  const pct = (r: Item) => (r.sim ? Math.round(r.sim * 100) : undefined);
  const d = cur ? full[cur.id] : undefined;
  const topics = (cat?.purposes ?? []).filter((p) => topicCounts.get(p.id));
  const icons: Record<string, React.ReactNode> = { game: <Gamepad2 size={14} />, ui: <Paintbrush size={14} />, docs: <Presentation size={14} />, code: <Bug size={14} />, research: <Telescope size={14} />, brain: <Sparkles size={14} />, plan: <List size={14} />, ops: <Network size={14} /> };
  const browsing = !q.trim() && !!topic;
  let idx = -1;
  return (
    <div className="fade-in fixed inset-0 z-40 flex items-start justify-center bg-[#211d18]/30 pt-[6vh]" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="pop-in flex h-[84vh] w-[min(1180px,95vw)] flex-col overflow-hidden rounded-[24px] border border-line-strong bg-canvas shadow-[0_30px_80px_rgba(16,24,40,.22),0_2px_6px_rgba(16,24,40,.06)]">
        <div className="flex items-center gap-3 px-6">
          <Search size={20} className="text-ink-3" />
          <input ref={inp} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} placeholder="Anh muốn làm gì? vd: làm game platformer, sửa lỗi web trắng trang…" className="h-[66px] flex-1 bg-transparent text-[18px] outline-none placeholder:text-ink-3" />
          {loading ? <RefreshCw size={16} className="animate-spin text-ink-3" /> : q && <button onClick={() => { setQ(''); inp.current?.focus(); }} aria-label="Xoá" className="text-ink-3 hover:text-ink"><X size={16} /></button>}
          {(flat.length > 0 || pack) && <Seg v={by} set={setBy} opts={[['task', 'Theo việc'], ['bundle', 'Theo bộ'], ['stage', 'Theo bước làm'], ['rank', lst ? 'A→Z' : 'Hợp nhất']]} />}
        </div>
        {/* Lọc nhanh theo chủ đề — bấm là thu hẹp; chưa gõ gì thì bấm để duyệt cả chủ đề */}
        <div className="scroll flex gap-2 overflow-x-auto border-b border-line px-6 pb-3">
          <button onClick={() => setTopic(undefined)} className={`h-8 shrink-0 rounded-full px-3.5 text-[13px] transition-colors ${!topic ? 'bg-accent text-white' : 'border border-line bg-panel text-ink-2 hover:text-ink'}`}>Tất cả</button>
          {topics.map((p) => (
            <button key={p.id} onClick={() => setTopic(topic === p.id ? undefined : p.id)} className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] transition-colors ${topic === p.id ? 'bg-accent text-white' : 'border border-line bg-panel text-ink-2 hover:text-ink'}`}>
              {icons[p.id]}{p.label}<span className={`tnum text-[11.5px] ${topic === p.id ? 'text-white/75' : 'text-ink-3'}`}>{topicCounts.get(p.id)}</span>
            </button>
          ))}
        </div>
        {packs.length > 1 && (
          <div className="scroll flex items-center gap-2 overflow-x-auto border-b border-line px-6 py-2.5">
            <span className="shrink-0 text-[12.5px] font-medium text-ink-3">Bộ đã cài:</span>
            {packs.map(({ b, n }) => (
              <button key={b.id} onClick={() => setPack(pack === b.id ? undefined : b.id)} className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] transition-colors ${pack === b.id ? 'bg-[#b07a3a] text-white' : 'border border-[#e3d3bb] bg-[#f7efe2] text-[#6b4c26] hover:border-[#c9a77a]'}`}>
                {/game/i.test(b.label) ? <Gamepad2 size={13} /> : <Layers size={13} />}{b.label}<span className={`tnum text-[11.5px] ${pack === b.id ? 'text-white/75' : 'text-[#a08460]'}`}>{n}</span>
              </button>
            ))}
          </div>
        )}
        {!q.trim() && !topic ? (
          <div className="scroll flex-1 overflow-y-auto p-6">
            <div className="pb-3 text-[13px] font-medium text-ink-3">Gõ việc anh muốn làm, hoặc bấm một chủ đề ở trên để xem hết món trong đó</div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
              {INTENTS.map(({ label: l, q: iq, icon: I }) => (
                <button key={l} onClick={() => setQ(iq)} className="lift flex items-center gap-3 rounded-[16px] border border-line bg-panel px-4 py-4 text-left hover:border-line-strong">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-accent-soft text-accent"><I size={18} /></span>
                  <span><span className="block text-[14.5px] font-medium text-ink">{l}</span><span className="block text-[12.5px] text-ink-3">{iq}</span></span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1">
            <div ref={list} className="scroll w-[54%] shrink-0 overflow-y-auto border-r border-line p-3">
              {!loading && err && <Empty icon={<AlertTriangle size={18} />} title="Không tìm được, lỗi kết nối server" body={err} />}
              {!loading && !err && !flat.length && <Empty icon={<Search size={18} />} title={topic ? 'Chủ đề này không có món nào khớp' : 'Không có món nào đã cài phù hợp'} body={topic ? 'Bấm "Tất cả" để bỏ lọc chủ đề.' : 'Atlas chỉ tìm trong những gì máy anh đang có. Thử nói theo cách khác.'} />}
              {!lst && roadmap.length >= 2 && (
                <div className="mx-1 mb-3 mt-1 rounded-[16px] border border-[#e3d3bb] bg-[#fbf6ee] p-4">
                  <div className="flex items-center gap-2 text-[13.5px] font-semibold text-ink"><Network size={15} className="text-[#8a5f2c]" />Lộ trình gợi ý{pack ? ` trong bộ ${packs.find((x) => x.b.id === pack)?.b.label ?? ''}` : ''}<span className="text-[12px] font-normal text-ink-3">· dùng theo thứ tự từ trên xuống</span></div>
                  <ol className="mt-3 space-y-2">
                    {roadmap.map(([st, its]) => (
                      <li key={st} className="flex items-start gap-3">
                        <span className="tnum mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent text-[11.5px] font-semibold text-white">{stageNo(st)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12px] text-ink-3">{stageLabel.get(st)}</span>
                          <span className="mt-0.5 flex flex-wrap gap-1.5">
                            {its.map((r) => <button key={r.id} onClick={() => onOpen(r.id)} title={r.vi || r.description} className="rounded-[8px] border border-line bg-canvas px-2 py-0.5 font-mono text-[12.5px] text-ink hover:border-accent hover:text-accent">{r.invocation}</button>)}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {!browsing && !lst && flat.length > 1 && <WorkflowPanel q={q} onOpen={onOpen} />}
              {by === 'stage' && flat.length > 0 && <div className="mx-1 mb-1 mt-2 rounded-[12px] bg-accent-soft/60 px-3.5 py-2.5 text-[12.5px] leading-[1.5] text-ink-2">Đi từ trên xuống: <b className="text-ink">ý tưởng → thiết kế → xây dựng → tài nguyên → kiểm thử → phát hành</b>. Mỗi bước là những món anh đã cài hợp với việc này.</div>}
              {lst && <div className="mx-1 mb-2 mt-1 rounded-[14px] border border-[#d9e3cf] bg-[#f1f6ec] px-4 py-3 text-[13px] text-[#3f5532]"><b className="text-[14px]">📋 Danh sách đầy đủ · {lst.total} món</b> có chữ “{q.trim()}” trong tên, bộ cài hoặc mô tả — không cắt bớt. <span className="text-[#6b7d5e]">Gõ cả câu (vd “làm animation nhân vật game”) để tìm theo nghĩa.</span></div>}
              {by === 'task' && grouped.length > 2 && (
                <div className="mx-1 mb-2 flex flex-wrap gap-1.5">
                  {grouped.map(([id, g]) => <button key={id} onClick={() => list.current?.querySelector(`[data-sec="${id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })} className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-panel px-2.5 text-[12px] text-ink-2 hover:border-accent hover:text-accent">{g.icon}{g.title}<span className="tnum text-ink-3">{g.items.length}</span></button>)}
                </div>
              )}
              {!lst && flat.length > 0 && <div className="px-2.5 pb-1 pt-2 text-[12.5px] text-ink-3">{browsing ? <>Chủ đề <b className="text-ink">{label.get(topic!)}</b> · {flat.length} món, dùng nhiều lên đầu</> : <><b className="text-ink">{strong.length} món hợp</b>{topic && <> trong chủ đề {label.get(topic)}</>}, xếp từ hợp nhất</>}</div>}
              {grouped.map(([id, g]) => (
                <div key={id} data-sec={id} className="mb-2">
                  {id && <div className="sticky top-0 z-[1] flex items-center gap-2.5 bg-canvas/95 px-2.5 pb-2 pt-3 backdrop-blur">
                    <span className={`grid h-7 w-7 place-items-center rounded-[9px] ${by === 'task' ? 'bg-[#f1f6ec]' : by === 'stage' ? 'bg-accent text-white' : 'bg-[#f7efe2] text-[#8a5f2c]'}`}>{g.icon}</span>
                    {by === 'bundle' && !pack
                      ? <button onClick={() => setPack(id)} className="text-[15px] font-semibold text-ink hover:underline" title="Chỉ xem bộ này">{g.title}</button>
                      : <span className="text-[15px] font-semibold text-ink">{g.title}</span>}
                    {g.sub && <span className="text-[11.5px] text-ink-3">{g.sub}</span>}
                    <span className="tnum ml-auto text-[12px] text-ink-3">{g.items.length}</span>
                  </div>}
                  {g.items.map((r) => {
                    idx++;
                    const i = idx;
                    return (
                      <button key={r.id} data-i={i} onMouseMove={() => setSel(i)} onClick={() => onOpen(r.id)} className={`flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors ${i === sel ? 'bg-accent-soft' : 'hover:bg-hover'}`}>
                        <KindIcon kind={r.kind} size={16} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline gap-2"><span className="truncate font-mono text-[13.5px] font-medium text-ink">{r.invocation}</span>{r.paid && <span title={r.paid} className="shrink-0 text-[12px]">💰</span>}{r.ref?.status && <span className="shrink-0 rounded-full bg-[#eeebf4] px-1.5 text-[11px] text-[#4f4470]">{r.ref.status}</span>}
                            {by !== 'bundle' && <span className="shrink-0 truncate text-[11.5px] text-ink-3">{bundleOf(r).label}</span>}</span>
                          <span className="mt-0.5 block truncate text-[12.5px] text-ink-2">{r.vi || r.description}</span>
                        </span>
                        {i === sel && <CornerDownLeft size={14} className="shrink-0 text-ink-3" />}
                      </button>
                    );
                  })}
                </div>
              ))}
              {!browsing && !topic && weak.length > 0 && (
                <button onClick={() => setMore((m) => !m)} className="mt-1 w-full rounded-[12px] border border-dashed border-line-strong py-2.5 text-[13px] text-ink-2 hover:bg-hover">
                  {more ? 'Ẩn bớt món ít liên quan' : `Xem thêm ${weak.length} món ít liên quan`}
                </button>
              )}
            </div>
            <div className="scroll min-w-0 flex-1 overflow-y-auto bg-rail/60 p-7">
              {cur ? (
                <div key={cur.id}>
                  <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-3"><KindBadge kind={cur.kind} /><span>{bundleOf(cur).label}</span>
                    {pct(cur) !== undefined && <span className="tnum rounded-full bg-canvas px-2 py-0.5">hợp {pct(cur)}%</span>}
                    {cur.status.listing === 'name-only' && <SeenPill l="name-only" />}</div>
                  <h3 className="mt-3 break-all font-mono text-[22px] text-ink">{cur.invocation}</h3>
                  {(d?.knowledge?.summary || cur.vi) && <p className="mt-3 text-[15px] leading-[1.6] text-ink">{d?.knowledge?.summary || cur.vi}</p>}
                  {cur.paid && <div className="mt-3 rounded-[12px] border border-[#ecd9a8] bg-[#fbf3de] px-3.5 py-2.5 text-[13px] text-[#6b5220]">💰 <b>Có phần cần trả phí:</b> {cur.paid}</div>}
                  {cur.ref && (
                    <div className="mt-4 space-y-2 rounded-[14px] border border-line bg-canvas p-4 text-[13px]">
                      <div className="flex gap-3"><span className="w-24 shrink-0 text-ink-3">Trạng thái</span><span className="font-medium text-ink">{cur.ref.status}</span></div>
                      {cur.ref.install && <div className="flex gap-3"><span className="w-24 shrink-0 text-ink-3">Cách dùng/cài</span><code className="font-mono text-[12.5px] text-ink-2">{cur.ref.install}</code></div>}
                      <div className="flex gap-3"><span className="w-24 shrink-0 text-ink-3">Link</span><a href={cur.ref.url} target="_blank" rel="noreferrer" className="break-all text-accent hover:underline">{cur.ref.url}</a></div>
                    </div>
                  )}
                  {d?.knowledge?.whenToUse?.length ? (
                    <div className="mt-4"><div className="text-[12.5px] font-semibold text-[#5b7a4a]">Khi nào dùng</div>
                      <ul className="mt-1.5 space-y-1 text-[13.5px] text-ink-2">{d.knowledge.whenToUse.slice(0, 4).map((x) => <li key={x} className="flex gap-2"><span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-[#5b7a4a]" />{x}</li>)}</ul></div>
                  ) : null}
                  <div className="mt-5 flex items-center gap-2 rounded-[14px] border border-line bg-canvas px-4 py-3">
                    <code className="flex-1 truncate font-mono text-[13.5px]">{cur.invocation}</code>
                    <button onClick={() => { copy(cur.invocation); setCopied(true); }} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-line-strong px-3 text-[12.5px] hover:bg-hover">{copied ? <Check size={13} /> : <Copy size={13} />}{copied ? 'Đã copy' : 'Copy'}</button>
                  </div>
                  {(d?.item?.description || cur.description) && (
                    <details className="mt-4 text-[13px] text-ink-2"><summary className="cursor-pointer text-ink-3 hover:text-ink">Mô tả gốc (tiếng Anh)</summary><p className="mt-2 leading-[1.6]">{d?.item?.description || cur.description}</p></details>
                  )}
                  <div className="mt-4 text-[12.5px] text-ink-3">{usedCount(cur) ? `Đã dùng ${usedCount(cur)} lần` : 'Chưa dùng lần nào'}{bundleOf(cur).sub ? ` · ${bundleOf(cur).sub}` : ''}</div>
                  <button onClick={() => onOpen(cur.id)} className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-accent px-5 text-[13.5px] font-medium text-white hover:bg-[#2a3449]">Xem chi tiết<CornerDownLeft size={14} /></button>
                </div>
              ) : <div className="grid h-full place-items-center text-[13px] text-ink-3">Rê chuột hoặc dùng ↑↓ để xem trước</div>}
            </div>
          </div>
        )}
        <div className="flex items-center gap-4 border-t border-line bg-rail px-6 py-2.5 text-[12px] text-ink-3">
          <span>↑↓ chọn</span><span>↵ mở chi tiết</span><span>Esc đóng</span><span>Mẹo: gõ chữ ở bất cứ đâu là mở ô tìm</span><span className="ml-auto">Tìm theo nghĩa, chạy trên máy</span>
        </div>
      </div>
    </div>
  );
}


// ───────────────────────────── CHAT ─────────────────────────────
// Ô chat ⇄ phiên Claude Code "atlas" (mod long-poll). Tên món trong câu trả lời ⇒ thẻ bấm được.
function ChatView({ cat, onOpen }: { cat: CatalogRes; onOpen: (id: string) => void }) {
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [st, setSt] = useState({ connected: false, busy: false });
  const [text, setText] = useState('');
  const [starting, setStarting] = useState<string>();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const last = useRef(0);
  useEffect(() => { const f = () => api.chatSessions().then((r) => setSessions(r.sessions)).catch(() => {}); f(); const t = setInterval(f, 3000); return () => clearInterval(t); }, []);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    const tick = () => api.chat(last.current).then((r) => {
      if (!live) return;
      if (r.items.length) last.current = r.items[r.items.length - 1].n;
      // Thêm tin mới + cập nhật trạng thái tin của anh (chờ → đang đưa → đã vào / bị giữ).
      const byN = new Map(r.statuses.map((x) => [x.n, x]));
      setMsgs((m) => [...(r.all ? [] : m), ...r.items].map((x) => (byN.has(x.n) ? { ...x, ...byN.get(x.n) } : x)));
      setSt({ connected: r.connected, busy: r.busy });
    }).catch(() => {});
    tick(); const t = setInterval(tick, 1000);
    return () => { live = false; clearInterval(t); };
  }, []);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }); }, [msgs.length, st.busy]);
  // Bảng tra tên gọi → món: /skill, @agent, mcp__x__*, và tên kho tham khảo (dài trước để khớp tham lam).
  const index = useMemo(() => {
    const m = new Map<string, Item>();
    for (const i of cat.items) if (['skill', 'command', 'agent', 'mcp', 'plugin', 'reference'].includes(i.kind)) m.set(i.invocation.toLowerCase(), i);
    const names = [...m.keys()].filter((k) => k.length >= 3).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return { m, re: names.length ? new RegExp(`(${names.join('|')})(?![\\w-])`, 'gi') : undefined };
  }, [cat]);
  const send = (t = text) => { if (!t.trim()) return; api.chatSend(t).catch(() => {}); setText(''); };
  const start = () => { setStarting('Đang mở phiên Atlas trong herdr…'); api.chatStart().then((r) => setStarting(r.ok ? undefined : `Không mở được: ${r.error}`)).catch((e) => setStarting(String(e))); };
  const SUGGEST = ['Anh muốn làm game 3D trên web, dùng những gì theo thứ tự?', 'Liệt kê các bộ Blender anh đã cài, mỗi bộ mạnh về gì?', 'Món nào cần trả phí? Có đường miễn phí thay thế không?', 'Xuất model từ Blender sang Unreal thì dùng gì?'];
  return (
    <div className="flex h-full flex-col">
      <PageHead eyebrow="Chat với Atlas" title="Hỏi tủ đồ bằng lời thường"
        sub={<>Tin anh gõ ở đây đi thẳng vào phiên Claude Code tên <b className="text-ink">atlas</b> (trong herdr). Nó tra tủ đồ rồi trả lời; tên món trong câu trả lời bấm được.</>}
        right={<div className="flex items-center gap-2">
          <span className={`inline-flex h-8 items-center gap-2 rounded-full px-3 text-[12.5px] ${st.connected ? 'bg-[#ecf1e6] text-[#4f6840]' : 'bg-[#f6e7e1] text-[#94493a]'}`}><span className={`h-2 w-2 rounded-full ${st.connected ? 'bg-[#6f8a5c]' : 'bg-[#b8664f]'}`} />{st.connected ? (st.busy ? 'Atlas đang nghĩ…' : 'Đã nối phiên atlas') : 'Chưa nối phiên atlas'}</span>
          {!st.connected && <button onClick={start} className="h-8 rounded-full bg-accent px-3.5 text-[12.5px] font-medium text-white hover:bg-[#2a3449]">Mở phiên Atlas</button>}
          {st.busy && <button onClick={() => api.chatStop()} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong px-3 text-[12.5px] hover:bg-hover"><Square size={12} />Dừng</button>}
        </div>} />
      {starting && <div className="mx-9 mb-2 rounded-[12px] bg-panel px-4 py-2.5 text-[13px] text-ink-2">{starting}</div>}
      <EnrichBar />
      {sessions.length > 0 && (
        <div className="scroll mx-9 mb-3 flex gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 self-center text-[12.5px] font-medium text-ink-3">Nói chuyện với:</span>
          {sessions.map((x) => {
            const name = x.title?.replace(/^[^\p{L}\p{N}]+/u, '').trim() || (x.cwd ?? '').split('/').pop() || x.session.slice(0, 8);
            const dot = x.status === 'working' ? '#c39a4f' : x.status === 'blocked' ? '#b8664f' : '#6f8a5c';
            return (
              <button key={x.session} onClick={() => !x.target && api.chatTarget(x.session).then(() => api.chatSessions().then((r) => setSessions(r.sessions)))}
                title={`${x.cwd ?? ''}${x.pane ? ` · herdr ${x.pane}` : ''} · phiên ${x.session}`}
                className={`flex shrink-0 items-center gap-2 rounded-[14px] border px-3 py-2 text-left transition-colors ${x.target ? 'border-accent bg-accent text-white' : 'border-line bg-panel text-ink-2 hover:border-line-strong hover:text-ink'}`}>
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: dot }} />
                <span>
                  <span className="block max-w-[220px] truncate text-[13px] font-medium">{x.atlas ? '🧭 ' : ''}{name}</span>
                  <span className={`block text-[11px] ${x.target ? 'text-white/75' : 'text-ink-3'}`}>{x.pane ? `herdr ${x.pane}` : 'ngoài herdr'} · {x.status === 'working' ? 'đang làm' : x.status === 'blocked' ? 'chờ anh' : 'rảnh'}{x.focused ? ' · đang mở' : ''}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div ref={box} className="scroll min-h-0 flex-1 overflow-y-auto px-9 pb-4">
        {!msgs.length && (
          <div className="mx-auto mt-6 max-w-[760px]">
            <div className="pb-3 text-[13px] text-ink-3">Thử hỏi:</div>
            <div className="grid gap-2.5 sm:grid-cols-2">{SUGGEST.map((s) => <button key={s} onClick={() => send(s)} className="lift rounded-[16px] border border-line bg-panel px-4 py-3.5 text-left text-[14px] text-ink-2 hover:border-line-strong hover:text-ink">{s}</button>)}</div>
          </div>
        )}
        <div className="mx-auto max-w-[860px] space-y-4">
          {msgs.map((m) => m.role === 'sys'
            ? <div key={m.n} className="text-center text-[12.5px] text-ink-3">{m.text}</div>
            : (
              <div key={m.n} className={`flex ${m.role === 'claude' ? 'justify-start' : 'justify-end'}`}>
                <div className={`max-w-[88%] rounded-[18px] px-4 py-3 text-[14px] leading-[1.6] ${m.role === 'claude' ? 'border border-line bg-canvas text-ink' : 'bg-accent text-white'}`}>
                  {m.role === 'terminal' && <div className="mb-1 text-[11px] opacity-70">gõ ở terminal</div>}
                  {m.role === 'claude' ? <Rich text={m.text} index={index} onOpen={onOpen} /> : <span className="whitespace-pre-wrap">{m.text}</span>}
                  {m.role === 'me' && <MsgStatus m={m} connected={st.connected} busy={st.busy} />}
                </div>
              </div>
            ))}
          {st.busy && <div className="flex justify-start"><div className="rounded-[18px] border border-line bg-canvas px-4 py-3 text-[13px] text-ink-3"><RefreshCw size={13} className="mr-2 inline animate-spin" />Atlas đang tra tủ đồ…</div></div>}
        </div>
      </div>
      <div className="border-t border-line px-9 py-4">
        <div className="mx-auto flex max-w-[860px] items-end gap-2 rounded-[20px] border border-line-strong bg-canvas p-2 shadow-[0_10px_30px_-20px_rgba(60,45,30,.4)]">
          <textarea value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
            rows={Math.min(6, Math.max(1, text.split('\n').length))} placeholder="Hỏi gì cũng được: anh muốn làm gì, có món nào cho việc X, bộ Y có gì…" className="max-h-40 flex-1 resize-none bg-transparent px-2 py-2 text-[14.5px] outline-none placeholder:text-ink-3" />
          <button onClick={() => send()} disabled={!text.trim()} aria-label="Gửi" className="grid h-10 w-10 place-items-center rounded-full bg-accent text-white disabled:opacity-40"><Send size={16} /></button>
        </div>
      </div>
    </div>
  );
}

/** Nút tóm tắt tiếng Việt hàng loạt — nhờ phiên Atlas trong herdr, có tiến độ. */
function EnrichBar() {
  const [b, setB] = useState<{ running: boolean; done: number; failed: number; total: number; current: string; error: string; missing?: number }>();
  useEffect(() => { const f = () => api.enrichMissing().then(setB).catch(() => {}); f(); const t = setInterval(f, 3000); return () => clearInterval(t); }, []);
  if (!b || (!b.running && !b.missing)) return null;
  return (
    <div className="mx-9 mb-3 flex items-center gap-3 rounded-[14px] border border-[#e3d3bb] bg-[#fbf6ee] px-4 py-2.5 text-[13px] text-[#6b4c26]">
      {b.running
        ? <><RefreshCw size={14} className="animate-spin" /><span>Phiên Atlas đang tóm tắt tiếng Việt: <b>{b.done}/{b.total}</b>{b.failed ? ` · lỗi ${b.failed}` : ''} · {b.current}</span></>
        : <><span><b>{b.missing}</b> món chưa có tóm tắt tiếng Việt, nên tìm bằng tiếng Việt dễ trượt.{b.error ? ` Lần trước dừng: ${b.error}` : ''}</span>
            <button onClick={() => api.enrichMissingStart().then(() => api.enrichMissing().then(setB))} className="ml-auto shrink-0 rounded-full bg-[#b07a3a] px-3.5 py-1.5 text-[12.5px] font-medium text-white">Nhờ phiên Atlas tóm tắt</button></>}
    </div>
  );
}

/** Trạng thái một tin anh gửi — đúng như server biết (khuôn plannotator: chỉ 'đã vào' khi mod báo delivered). */
function MsgStatus({ m, connected, busy }: { m: ChatMsg; connected: boolean; busy: boolean }) {
  if (m.status === 'delivered') return <div className="mt-1 text-[11px] opacity-70">✓ đã vào phiên atlas</div>;
  if (m.status === 'held') return (
    <div className="mt-1.5 rounded-[10px] bg-white/15 px-2.5 py-1.5 text-[11.5px] leading-[1.45]">
      Claude chưa nhận tin này{m.heldReason ? ` (${m.heldReason})` : ''}. Anh gõ gì đó ở terminal phiên atlas, hoặc{' '}
      <button onClick={() => m.id && api.chatRetry(m.id)} className="font-semibold underline">Gửi lại</button>
    </div>
  );
  const t = !connected ? 'chờ phiên atlas nối…' : m.status === 'lent' ? 'đang đưa vào phiên…' : busy ? 'chờ phiên xong lượt đang chạy…' : 'đang gửi…';
  return <div className="mt-1 text-[11px] opacity-70">{t}</div>;
}

/** Markdown tối giản an toàn (không chèn HTML): tiêu đề, gạch đầu dòng, **đậm**, `code`, và tên món ⇒ thẻ bấm được. */
function Rich({ text, index, onOpen }: { text: string; index: { m: Map<string, Item>; re?: RegExp }; onOpen: (id: string) => void }) {
  const inline = (s: string, key: string) => {
    const out: React.ReactNode[] = [];
    s.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g).forEach((part, k) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) { out.push(<b key={`${key}b${k}`}>{linkify(part.slice(2, -2), `${key}b${k}`)}</b>); return; }
      if (/^\*[^*\s][^*]*\*$/.test(part)) { out.push(<i key={`${key}i${k}`} className="text-ink-3">{linkify(part.slice(1, -1), `${key}i${k}`)}</i>); return; }
      if (/^`[^`]+`$/.test(part)) { const it = index.m.get(part.slice(1, -1).toLowerCase()); out.push(it ? chip(it, `${key}c${k}`) : <code key={`${key}c${k}`} className="rounded bg-panel px-1 font-mono text-[12.5px]">{part.slice(1, -1)}</code>); return; }
      out.push(...linkify(part, `${key}t${k}`));
    });
    return out;
  };
  const chip = (it: Item, key: string) => (
    <button key={key} onClick={() => onOpen(it.id)} title={it.vi || it.description} className="mx-0.5 inline-flex translate-y-[1px] items-center gap-1 rounded-[8px] border border-line bg-panel px-1.5 py-px align-baseline font-mono text-[12.5px] text-accent hover:border-accent">
      <KindIcon kind={it.kind} size={11} />{it.invocation}{it.paid ? ' 💰' : ''}
    </button>
  );
  const linkify = (s: string, key: string): React.ReactNode[] => {
    if (!index.re) return [s];
    const out: React.ReactNode[] = []; let at = 0; let k = 0;
    for (const m of s.matchAll(index.re)) {
      const it = index.m.get(m[0].toLowerCase()); if (!it || m.index === undefined) continue;
      if (m.index > at) out.push(s.slice(at, m.index));
      out.push(chip(it, `${key}-${k++}`)); at = m.index + m[0].length;
    }
    if (at < s.length) out.push(s.slice(at));
    return out;
  };
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((ln, i) => {
        const h = ln.match(/^(#{1,4})\s+(.*)/); const li = ln.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
        if (h) return <div key={i} className="pt-1.5 text-[15px] font-semibold">{inline(h[2], `h${i}`)}</div>;
        if (li) return <div key={i} className="flex gap-2 pl-1"><span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-ink-3" /><span>{inline(li[1], `l${i}`)}</span></div>;
        if (!ln.trim()) return <div key={i} className="h-1" />;
        return <div key={i}>{inline(ln, `p${i}`)}</div>;
      })}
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

/** Nút hành động trên trang chi tiết — mọi nút chỉ mở hộp xem trước, chưa ghi gì. */
function ActionsRow({ o, review }: { o: any; review: (ops: Op[]) => void }) {
  const name = String(o.invocation ?? '').replace(/^[/@]/, '');
  const btn = 'h-9 rounded-[11px] border border-line-strong bg-canvas px-3 text-[13px] font-medium text-ink hover:bg-hover';
  const cur = o.meta?.skillOverride as string | undefined;
  if ((o.kind === 'skill' || o.kind === 'command') && !(o.pluginId && !String(o.pluginId).endsWith('@skills-dir'))) return (
    <div className="mt-5 flex flex-wrap items-center gap-2">
      {cur !== 'name-only' && <button className={btn} onClick={() => review([{ type: 'skill_override', name, value: 'name-only' }])}>Chỉ hiện tên</button>}
      {cur !== 'off' && <button className={btn} onClick={() => review([{ type: 'skill_override', name, value: 'off' }])}>Tắt hẳn</button>}
      {cur && <button className={btn} onClick={() => review([{ type: 'skill_override', name, value: 'on' }])}>Bật lại như cũ</button>}
      <span className="text-[12px] text-ink-3">qua skillOverrides · xem trước rồi mới ghi</span>
    </div>
  );
  if (o.kind === 'agent') {
    const denied = o.status?.enabled === 'no';
    return <div className="mt-5 flex items-center gap-2"><button className={btn} onClick={() => review([{ type: 'agent_deny', name, deny: !denied }])}>{denied ? 'Bỏ chặn agent' : 'Chặn agent này'}</button><span className="text-[12px] text-ink-3">qua permissions.deny</span></div>;
  }
  if (o.kind === 'plugin' && o.meta?.source !== 'builtin') {
    const on = o.status?.enabled === 'yes';
    return <div className="mt-5 flex items-center gap-2"><button className={btn} onClick={() => review([{ type: 'plugin_toggle', key: o.pluginId, enabled: !on, scope: 'user' }])}>{on ? 'Tắt plugin' : 'Bật plugin'}</button><span className="text-[12px] text-ink-3">qua lệnh claude plugin chính thức</span></div>;
  }
  if ((o.kind === 'skill' || o.kind === 'command') && o.pluginId) return <p className="mt-5 text-[12.5px] text-ink-3">Skill nằm trong plugin marketplace — Claude Code không cho đổi riêng; muốn ẩn thì tắt cả plugin.</p>;
  return null;
}
