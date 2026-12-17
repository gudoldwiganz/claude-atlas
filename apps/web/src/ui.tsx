import type { ReactNode } from 'react';
import type { Item, Kind } from './api';

export const KIND: Record<string, { label: string; dot: string; chip: string }> = {
  skill: { label: 'skill', dot: 'bg-violet-400', chip: 'text-violet-300 bg-violet-400/10 ring-violet-400/20' },
  command: { label: 'command', dot: 'bg-indigo-400', chip: 'text-indigo-300 bg-indigo-400/10 ring-indigo-400/20' },
  agent: { label: 'agent', dot: 'bg-amber-400', chip: 'text-amber-300 bg-amber-400/10 ring-amber-400/20' },
  hook: { label: 'hook', dot: 'bg-rose-400', chip: 'text-rose-300 bg-rose-400/10 ring-rose-400/20' },
  mcp: { label: 'MCP', dot: 'bg-cyan-400', chip: 'text-cyan-300 bg-cyan-400/10 ring-cyan-400/20' },
  plugin: { label: 'plugin', dot: 'bg-emerald-400', chip: 'text-emerald-300 bg-emerald-400/10 ring-emerald-400/20' },
  output_style: { label: 'output style', dot: 'bg-slate-400', chip: 'text-slate-300 bg-slate-400/10 ring-slate-400/20' },
  lsp: { label: 'LSP', dot: 'bg-slate-400', chip: 'text-slate-300 bg-slate-400/10 ring-slate-400/20' },
  instruction: { label: 'CLAUDE.md', dot: 'bg-sky-400', chip: 'text-sky-300 bg-sky-400/10 ring-sky-400/20' },
  rule: { label: 'rule', dot: 'bg-sky-400', chip: 'text-sky-300 bg-sky-400/10 ring-sky-400/20' },
};

export const Chip = ({ kind }: { kind: Kind | string }) => {
  const k = KIND[kind] ?? KIND.output_style;
  return <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${k.chip}`}>{k.label}</span>;
};

export const Tag = ({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'green' | 'amber' | 'red' | 'violet' }) => {
  const t = { slate: 'text-zinc-400 bg-white/5', green: 'text-emerald-300 bg-emerald-400/10', amber: 'text-amber-300 bg-amber-400/10', red: 'text-rose-300 bg-rose-400/10', violet: 'text-violet-300 bg-violet-400/10' }[tone];
  return <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] ${t}`}>{children}</span>;
};

/** Claude thấy món này thế nào trong danh sách skill thật. */
export const Seen = ({ l }: { l: string }) => {
  const m: Record<string, [string, string, string]> = {
    full: ['●', 'text-emerald-400', 'Claude thấy đủ mô tả'],
    'name-only': ['◐', 'text-amber-400', 'Claude chỉ thấy tên — vô hình'],
    hidden: ['○', 'text-rose-400', 'Không có trong danh sách của Claude'],
    unknown: ['·', 'text-zinc-600', 'Chưa rõ'],
  };
  const [c, cls, title] = m[l] ?? m.unknown;
  return <span title={title} className={`${cls} w-3 inline-block text-center`}>{c}</span>;
};

export const where = (i: Pick<Item, 'pluginId' | 'projectRoot' | 'scope'>) =>
  i.pluginId ? i.pluginId.replace(/@.*/, '') : i.projectRoot ? i.projectRoot.split('/').slice(-1)[0] : i.scope === 'claude_ai' ? 'claude.ai' : i.scope;

export const usedCount = (i: Item) => (i.usage ? i.usage.typed + i.usage.auto + (i.usage.lifetime ?? 0) : 0);

export const ago = (iso?: string) => {
  if (!iso) return '';
  const d = Math.round((Date.now() - Date.parse(iso)) / 86400000);
  return d <= 0 ? 'hôm nay' : d === 1 ? 'hôm qua' : d < 30 ? `${d} ngày trước` : d < 365 ? `${Math.round(d / 30)} tháng trước` : `${Math.round(d / 365)} năm trước`;
};

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) =>
  <div className={`rounded-xl border border-white/[.06] bg-white/[.02] ${className}`}>{children}</div>;

export const Section = ({ title, hint, children, right }: { title: ReactNode; hint?: ReactNode; children: ReactNode; right?: ReactNode }) => (
  <section className="mb-6">
    <div className="mb-2 flex items-baseline justify-between gap-4">
      <h3 className="text-[13px] font-semibold tracking-wide text-zinc-300">{title} {hint && <span className="ml-1 font-normal text-zinc-500">{hint}</span>}</h3>
      {right}
    </div>
    {children}
  </section>
);

export function copy(text: string) { navigator.clipboard?.writeText(text); }
