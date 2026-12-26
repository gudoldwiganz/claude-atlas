import type { ReactNode } from 'react';
import { Sparkles, Terminal, Bot, Webhook, Plug, Package, Palette, FileText, ScrollText, Code2, BookMarked, type LucideIcon } from 'lucide-react';
import type { Item, Kind } from './api';

// Mỗi loại một màu dịu (không tím) — dùng cho chấm + nhãn, không phủ nền to.
export const KIND: Record<string, { label: string; icon: LucideIcon; dot: string; text: string; bg: string }> = {
  skill:        { label: 'Skill',        icon: Sparkles,   dot: '#4c5f86', text: '#34405a', bg: '#eceef3' },
  command:      { label: 'Command',      icon: Terminal,   dot: '#5b8580', text: '#3f6460', bg: '#e9f0ee' },
  agent:        { label: 'Agent',        icon: Bot,        dot: '#c39a4f', text: '#86642a', bg: '#f7efdf' },
  hook:         { label: 'Hook',         icon: Webhook,    dot: '#b8664f', text: '#94493a', bg: '#f6e7e1' },
  mcp:          { label: 'MCP',          icon: Plug,       dot: '#6f8a5c', text: '#4f6840', bg: '#ecf1e6' },
  plugin:       { label: 'Plugin',       icon: Package,    dot: '#8c7b66', text: '#64553f', bg: '#f1ebe2' },
  output_style: { label: 'Output style', icon: Palette,    dot: '#9a8f82', text: '#5c554c', bg: '#f3efe9' },
  lsp:          { label: 'LSP',          icon: Code2,      dot: '#9a8f82', text: '#5c554c', bg: '#f3efe9' },
  instruction:  { label: 'CLAUDE.md',    icon: FileText,   dot: '#9a8f82', text: '#5c554c', bg: '#f3efe9' },
  rule:         { label: 'Rule',         icon: ScrollText, dot: '#9a8f82', text: '#5c554c', bg: '#f3efe9' },
  reference:    { label: 'Tham khảo',    icon: BookMarked, dot: '#7a6a9a', text: '#4f4470', bg: '#eeebf4' },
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
  full:        { label: 'Claude thấy đủ mô tả', short: 'Thấy rõ',  color: '#4f6840', bg: '#ecf1e6' },
  truncated:   { label: 'Mô tả bị Claude Code cắt cụt còn vài chữ — khó tự gọi đúng lúc', short: 'Bị cắt', color: '#86642a', bg: '#f7efdf' },
  'name-only': { label: 'Claude chỉ thấy tên — gần như không tự gọi', short: 'Chỉ tên', color: '#94493a', bg: '#f6e7e1' },
  hidden:      { label: 'Không có trong danh sách của Claude', short: 'Không thấy', color: '#94493a', bg: '#f6e7e1' },
  unknown:     { label: 'Chưa rõ', short: '—', color: '#786f64', bg: 'transparent' },
};
export function SeenPill({ l }: { l: string }) {
  const s = SEEN[l] ?? SEEN.unknown;
  if (l === 'unknown') return <span className="text-[12px] text-ink-3">—</span>;
  return <span title={s.label} className="inline-flex h-5 items-center rounded-full px-2 text-[11.5px] font-medium" style={{ color: s.color, background: s.bg }}>{s.short}</span>;
}

export const where = (i: Pick<Item, 'pluginId' | 'projectRoot' | 'scope'>) =>
  i.pluginId ? i.pluginId.replace(/@.*/, '') : i.projectRoot ? i.projectRoot.split('/').slice(-1)[0] : i.scope === 'claude_ai' ? 'claude.ai' : i.scope === 'user' ? 'Của anh' : i.scope;

/** "Bộ" của một món: plugin, repo GitHub nó được clone về (skill/agent cài rời), project, hay món lẻ của anh. */
export interface Bundle { id: string; label: string; sub?: string; type: 'plugin' | 'repo' | 'project' | 'own' | 'claude_ai' | 'ref'; url?: string; order: number }
const pretty = (s: string) => s.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
/** "Theo việc" — khớp packages/search/src/topics.ts (thứ tự = thứ tự hiện). */
export const TASK_META: Array<{ id: string; emoji: string; label: string }> = [
  { id: 'motion', emoji: '🏃', label: 'Rig & chuyển động' }, { id: 'sim', emoji: '🌊', label: 'Mô phỏng · vải · tóc' },
  { id: 'export', emoji: '📤', label: 'Xuất sang game / engine / web' }, { id: 'optimize', emoji: '🧹', label: 'Tối ưu & kiểm tra' },
  { id: 'camera', emoji: '🎬', label: 'Camera · phim · video' }, { id: 'env', emoji: '🌲', label: 'Môi trường & cảnh' },
  { id: 'look', emoji: '💡', label: 'Chất liệu · ánh sáng · render' }, { id: 'model', emoji: '🧱', label: 'Dựng hình' },
  { id: 'style', emoji: '🖌️', label: 'Phong cách & art direction' }, { id: 'core', emoji: '⚙️', label: 'Nền tảng & tự động hoá' },
  { id: 'other', emoji: '📦', label: 'Khác' },
];
export function bundleOf(i: Pick<Item, 'pluginId' | 'projectRoot' | 'scope' | 'origin'> & { ref?: Item['ref'] }): Bundle {
  if (i.ref) return { id: `ref:${i.ref.category}`, label: `Kho tham khảo · ${i.ref.label}`, sub: 'Không phải đồ của Claude — để biết là có', type: 'ref', order: 5 };
  if (i.pluginId) { const n = i.pluginId.replace(/@.*/, ''); return { id: `plugin:${n}`, label: pretty(n), sub: 'Plugin', type: 'plugin', order: 2 }; }
  if (i.projectRoot) { const n = i.projectRoot.split('/').slice(-1)[0]; return { id: `project:${i.projectRoot}`, label: n, sub: 'Project', type: 'project', order: 3 }; }
  if (i.origin) {
    const m = i.origin.replace(/\.git$/, '').match(/[:/]([^/:]+)\/([^/]+)$/);
    if (m) {
      const url = `https://github.com/${m[1]}/${m[2]}`;
      return { id: `repo:${m[1]}/${m[2]}`, label: `${pretty(m[2])} · ${m[1]}`, sub: `Bộ cài rời · ${m[1]}/${m[2]}`, type: 'repo', url, order: 1 };
    }
  }
  if (i.scope === 'claude_ai') return { id: 'claude_ai', label: 'claude.ai', sub: 'Kết nối từ claude.ai', type: 'claude_ai', order: 4 };
  return { id: 'own', label: 'Món lẻ của anh', sub: 'Tự viết hoặc cài tay, không thuộc bộ nào', type: 'own', order: 0 };
}

/** Tách kết quả tìm: "hợp" = gần nghĩa ≥ max(0.36, điểm đầu − 0.1), luôn giữ ít nhất 3 món; phần còn lại là "ít liên quan". */
export function splitRelevant<T extends { sim?: number; rel?: number }>(hits: T[]): { strong: T[]; weak: T[] } {
  const v = (h: T) => h.rel ?? h.sim;
  const top = hits.map(v).find((x) => x !== undefined);
  if (top === undefined) return { strong: hits, weak: [] };
  // 26/12: trần 0.44 — trước đây một món điểm cao (MCP 58%) kéo ngưỡng lên 48%, đẩy cả trăm món 45% xuống "ít liên quan".
  const cut = Math.max(0.36, Math.min(top - 0.1, 0.44));
  const strong = hits.filter((h, n) => n < 3 || (v(h) ?? 0) >= cut);
  return { strong, weak: hits.filter((h) => !strong.includes(h)) };
}

export const usedCount = (i: Item) => (i.usage ? i.usage.typed + i.usage.auto + (i.usage.lifetime ?? 0) : 0);

export const ago = (iso?: string) => {
  if (!iso) return '';
  const d = Math.round((Date.now() - Date.parse(iso)) / 86400000);
  return d <= 0 ? 'hôm nay' : d === 1 ? 'hôm qua' : d < 30 ? `${d} ngày trước` : d < 365 ? `${Math.round(d / 30)} tháng trước` : `${Math.round(d / 365)} năm trước`;
};

export function Button({ children, onClick, variant = 'secondary', disabled, title, className = '' }: { children: ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost'; disabled?: boolean; title?: string; className?: string }) {
  const v = {
    primary: 'bg-accent text-white hover:bg-[#2a3449] active:bg-[#232b3d] shadow-[0_6px_16px_-8px_rgba(52,64,90,.55)]',
    secondary: 'border border-line-strong bg-canvas text-ink hover:bg-hover active:bg-[#ebe3d8]',
    ghost: 'text-ink-2 hover:bg-hover hover:text-ink',
  }[variant];
  return <button title={title} disabled={disabled} onClick={onClick} className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-[13px] font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${v} ${className}`}>{children}</button>;
}

export function copy(text: string) { navigator.clipboard?.writeText(text); }
