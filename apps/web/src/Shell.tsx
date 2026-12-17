// Khung app + đầu trang + phần tử dùng chung — tông ấm be · kem · navy · vàng đồng.
import type { ReactNode } from 'react';
import { Search, Command } from 'lucide-react';

export function NavItem({ children, icon, active, onClick, count }: { children: ReactNode; icon: ReactNode; active?: boolean; onClick: () => void; count?: number }) {
  return (
    <button onClick={onClick} className={`flex h-10 w-full items-center gap-3 rounded-full px-3.5 text-[14px] transition-all duration-150 ${active ? 'bg-accent font-medium text-white shadow-[0_8px_18px_-10px_rgba(52,64,90,.7)]' : 'text-ink-2 hover:bg-panel hover:text-ink'}`}>
      <span className={`grid w-5 place-items-center ${active ? 'text-white' : 'text-ink-3'}`}>{icon}</span>
      <span className="min-w-0 flex-1 truncate text-left">{children}</span>
      {count != null && <span className={`tnum text-[12px] ${active ? 'text-white/75' : 'text-ink-3'}`}>{count}</span>}
    </button>
  );
}

/** Đầu trang: tiêu đề serif lớn + một câu tóm tắt có số + hành động bên phải. Nằm thẳng trên nền, không kẻ khung. */
export function PageHead({ title, sub, right, eyebrow }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 px-9 pb-2 pt-8">
      <div className="min-w-0">
        {eyebrow && <div className="mb-2 text-[12px] font-medium uppercase tracking-[0.14em] text-ink-3">{eyebrow}</div>}
        <h1 className="text-[36px] leading-[1.05] tracking-[-0.02em]">{title}</h1>
        {sub && <p className="mt-2 max-w-[760px] text-[14.5px] leading-[1.55] text-ink-2">{sub}</p>}
      </div>
      {right}
    </header>
  );
}

export function SearchPill({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex h-12 w-[340px] items-center gap-3 rounded-full border border-line-strong bg-canvas/80 px-5 text-[14px] text-ink-3 shadow-[0_8px_24px_-16px_rgba(60,45,30,.35)] backdrop-blur transition-colors hover:border-[#cbbfae] hover:text-ink-2">
      <Search size={17} /><span className="flex-1 text-left">Anh muốn làm gì?</span>
      <kbd className="flex items-center gap-0.5 rounded-full border border-line bg-panel px-2 py-0.5 text-[11px]"><Command size={11} />K</kbd>
    </button>
  );
}

export function CardHead({ title, hint, right }: { title: ReactNode; hint?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div><h3 className="text-[20px] leading-tight">{title}</h3>{hint && <p className="mt-1 text-[12.5px] text-ink-3">{hint}</p>}</div>
      {right}
    </div>
  );
}

export const Delta = ({ good, children }: { good: boolean; children: ReactNode }) => (
  <span className={`tnum inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold ${good ? 'bg-[#ecf1e6] text-[#4f6840]' : 'bg-[#f6e7e1] text-[#94493a]'}`}>{children}</span>
);
