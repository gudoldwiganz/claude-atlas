import type { ReactNode } from 'react';
import { Sparkles, Terminal, Bot, Webhook, Plug, Package, Palette, FileText, ScrollText, Code2, type LucideIcon } from 'lucide-react';
import type { Item, Kind } from './api';

// Mỗi loại một màu dịu (không tím) — dùng cho chấm + nhãn, không phủ nền to.
export const KIND: Record<string, { label: string; icon: LucideIcon; dot: string; text: string; bg: string }> = {
  skill:        { label: 'Skill',        icon: Sparkles,   dot: '#2f7de1', text: '#1f5fb5', bg: '#eef4fd' },
  command:      { label: 'Command',      icon: Terminal,   dot: '#0e8a9a', text: '#0b6e7a', bg: '#eaf6f7' },
  agent:        { label: 'Agent',        icon: Bot,        dot: '#d08a12', text: '#8f5c06', bg: '#fdf4e4' },
  hook:         { label: 'Hook',         icon: Webhook,    dot: '#d9485f', text: '#a8293e', bg: '#fdecef' },
  mcp:          { label: 'MCP',          icon: Plug,       dot: '#0f9d6b', text: '#0a7550', bg: '#e8f6f0' },
  plugin:       { label: 'Plugin',       icon: Package,    dot: '#5b6b7f', text: '#3f4c5c', bg: '#eff2f5' },
  output_style: { label: 'Output style', icon: Palette,    dot: '#8a8a82', text: '#55554f', bg: '#f3f3f1' },
  lsp:          { label: 'LSP',          icon: Code2,      dot: '#8a8a82', text: '#55554f', bg: '#f3f3f1' },
  instruction:  { label: 'CLAUDE.md',    icon: FileText,   dot: '#8a8a82', text: '#55554f', bg: '#f3f3f1' },
  rule:         { label: 'Rule',         icon: ScrollText, dot: '#8a8a82', text: '#55554f', bg: '#f3f3f1' },
};

export function KindBadge({ kind }: { kind: Kind | string }) {
  const k = KIND[kind] ?? KIND.output_style;
  const I = k.icon;
  return (
    <span className="inline-flex h-5 items-center gap-1 rounded-[5px] px-1.5 text-[11.5px] font-medium" style={{ color: k.text, background: k.bg }}>
      <I size={12} strokeWidth={2} />{k.label}
    </span>
  );
}

export const KindIcon = ({ kind, size = 15 }: { kind: string; size?: number }) => {
  const k = KIND[kind] ?? KIND.output_style;
  const I = k.icon;
  return <I size={size} strokeWidth={1.9} style={{ color: k.dot }} />;
};

/** Claude thấy món này thế nào trong danh sách skill thật. Luôn kèm chữ — màu không đứng một mình. */
export const SEEN: Record<string, { label: string; short: string; color: string; bg: string }> = {
  full:        { label: 'Claude thấy đủ mô tả', short: 'Thấy rõ',  color: '#0a7550', bg: '#e8f6f0' },
  truncated:   { label: 'Mô tả bị Claude Code cắt cụt còn vài chữ — khó tự gọi đúng lúc', short: 'Bị cắt', color: '#8f5c06', bg: '#fdf4e4' },
  'name-only': { label: 'Claude chỉ thấy tên — gần như không tự gọi', short: 'Chỉ tên', color: '#8f5c06', bg: '#fdf4e4' },
  hidden:      { label: 'Không có trong danh sách của Claude', short: 'Không thấy', color: '#a8293e', bg: '#fdecef' },
  unknown:     { label: 'Chưa rõ', short: '—', color: '#74746d', bg: 'transparent' },
};
export function SeenPill({ l }: { l: string }) {
  const s = SEEN[l] ?? SEEN.unknown;
  if (l === 'unknown') return <span className="text-[12px] text-ink-3">—</span>;
  return <span title={s.label} className="inline-flex h-5 items-center rounded-full px-2 text-[11.5px] font-medium" style={{ color: s.color, background: s.bg }}>{s.short}</span>;
}

export const where = (i: Pick<Item, 'pluginId' | 'projectRoot' | 'scope'>) =>
  i.pluginId ? i.pluginId.replace(/@.*/, '') : i.projectRoot ? i.projectRoot.split('/').slice(-1)[0] : i.scope === 'claude_ai' ? 'claude.ai' : i.scope === 'user' ? 'Của anh' : i.scope;

export const usedCount = (i: Item) => (i.usage ? i.usage.typed + i.usage.auto + (i.usage.lifetime ?? 0) : 0);

export const ago = (iso?: string) => {
  if (!iso) return '';
  const d = Math.round((Date.now() - Date.parse(iso)) / 86400000);
  return d <= 0 ? 'hôm nay' : d === 1 ? 'hôm qua' : d < 30 ? `${d} ngày trước` : d < 365 ? `${Math.round(d / 30)} tháng trước` : `${Math.round(d / 365)} năm trước`;
};

export function Button({ children, onClick, variant = 'secondary', disabled, title, className = '' }: { children: ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost'; disabled?: boolean; title?: string; className?: string }) {
  const v = {
    primary: 'bg-accent text-white hover:bg-[#1d55d4] active:bg-[#1a4bbd] shadow-[0_1px_2px_rgba(16,24,40,.12)]',
    secondary: 'border border-line-strong bg-white text-ink hover:bg-hover active:bg-[#ececea] shadow-[0_1px_1px_rgba(16,24,40,.04)]',
    ghost: 'text-ink-2 hover:bg-hover hover:text-ink',
  }[variant];
  return <button title={title} disabled={disabled} onClick={onClick} className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[13px] font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${v} ${className}`}>{children}</button>;
}

export function copy(text: string) { navigator.clipboard?.writeText(text); }
