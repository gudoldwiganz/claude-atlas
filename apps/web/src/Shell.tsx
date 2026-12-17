// Khung app + đầu trang + phần tử dùng chung kiểu dashboard thẻ bo tròn.
import type { ReactNode } from 'react';
import { Search, Command } from 'lucide-react';

export function NavItem({ children, icon, active, onClick, count }: { children: ReactNode; icon: ReactNode; active?: boolean; onClick: () => void; count?: number }) {
  return (
    <button onClick={onClick} className={`flex h-10 w-full items-center gap-3 rounded-[12px] px-3 text-[14px] transition-colors duration-150 ${active ? 'bg-panel font-semibold text-ink' : 'text-ink-2 hover:bg-panel/70 hover:text-ink'}`}>
      <span className={`grid w-5 place-items-center ${active ? 'text-accent' : 'text-ink-3'}`}>{icon}</span>
      <span className="min-w-0 flex-1 truncate text-left">{children}</span>
      {count != null && <span className="tnum text-[12.5px] text-ink-3">{count}</span>}
    </button>
  );
}

/** Đầu trang kiểu "Welcome, …": tiêu đề lớn + một câu tóm tắt có số + hành động bên phải. */
export function PageHead({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-white px-8 py-6">
      <div><h1 className="text-[26px] font-semibold tracking-[-0.025em]">{title}</h1>{sub && <p className="mt-1 text-[14px] text-ink-2">{sub}</p>}</div>
      {right}
    </header>
  );
}

export function SearchPill({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex h-11 w-[320px] items-center gap-3 rounded-[14px] border border-line-strong bg-white px-4 text-[14px] text-ink-3 transition-colors hover:border-[#cfd2d8] hover:text-ink-2">
      <Search size={17} /><span className="flex-1 text-left">Anh muốn làm gì?</span>
      <kbd className="flex items-center gap-0.5 rounded-md border border-line bg-panel px-1.5 py-0.5 text-[11px]"><Command size={11} />K</kbd>
    </button>
  );
}

export function CardHead({ title, hint, right }: { title: ReactNode; hint?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div><h3 className="text-[17px] font-semibold tracking-[-0.02em]">{title}</h3>{hint && <p className="mt-0.5 text-[12.5px] text-ink-3">{hint}</p>}</div>
      {right}
    </div>
  );
}

export const Delta = ({ good, children }: { good: boolean; children: ReactNode }) => (
  <span className={`tnum inline-flex h-6 items-center gap-1 rounded-[8px] px-2 text-[12.5px] font-semibold ${good ? 'bg-[#e7f6ee] text-[#2f8f63]' : 'bg-[#fdeded] text-[#c93c3c]'}`}>{children}</span>
);
