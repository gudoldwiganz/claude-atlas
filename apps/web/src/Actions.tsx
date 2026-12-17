// Dọn tủ có nút bấm: hộp xem trước (diff) → Áp dụng → lịch sử có Hoàn tác.
import { useEffect, useState } from 'react';
import { ShieldCheck, RotateCcw, X, FileDiff, TerminalSquare, Check, AlertTriangle } from 'lucide-react';
import { api, type JournalEntry, type Op, type PlanRes } from './api';
import { ago } from './ui';

export const opLabel = (o: Op) =>
  o.type === 'skill_override' ? `/${o.name} → ${({ on: 'bật lại (mặc định)', 'name-only': 'chỉ hiện tên', 'user-invocable-only': 'chỉ gọi tay', off: 'tắt hẳn' } as const)[o.value]}${o.file ? ` (trong ${o.file.replace(/\/\.claude\/settings\.local\.json$/, '').split('/').pop()})` : ''}`
  : o.type === 'atlas_hook' ? `Hook gợi ý của Atlas → ${o.enabled ? 'bật' : 'tắt'}`
  : o.type === 'agent_deny' ? `@${o.name} → ${o.deny ? 'chặn' : 'bỏ chặn'}`
  : `${o.key} → ${o.enabled ? 'bật plugin' : 'tắt plugin'}`;

export function ReviewDialog({ ops, onClose, onDone }: { ops: Op[]; onClose: () => void; onDone: () => void }) {
  const [p, setP] = useState<PlanRes>();
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string>();
  const [copied, setCopied] = useState(false);
  useEffect(() => { api.plan(ops).then(setP).catch((e) => setErr(e.message)); }, [ops]);
  const go = async () => {
    if (!p) return;
    setBusy(true); setErr(undefined);
    try { const r = await api.apply(p.id); const bad = r.cli.filter((c) => !c.ok); setDone(bad.length ? `Đã ghi, nhưng ${bad.length} lệnh plugin lỗi: ${bad[0].out}` : 'Đã áp dụng. Có thể hoàn tác trong Lịch sử.'); onDone(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const nothing = p && !p.files.length && !p.cli.length;
  return (
    <div className="fade-in fixed inset-0 z-50 grid place-items-center bg-[#211d18]/30 p-6" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="pop-in w-[min(620px,100%)] overflow-hidden rounded-[22px] bg-canvas shadow-[0_30px_80px_-20px_rgba(22,24,29,.35)]">
        <div className="flex items-start gap-3 border-b border-line px-6 py-5">
          <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-accent-soft text-accent"><ShieldCheck size={20} /></span>
          <div className="flex-1"><h3 className="text-[17px] font-semibold tracking-[-0.02em]">Xem trước thay đổi</h3><p className="mt-0.5 text-[13px] text-ink-2">Chưa ghi gì cả. Bấm Áp dụng thì Atlas mới ghi — có backup và hoàn tác được.</p></div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-ink-3 hover:bg-hover hover:text-ink" aria-label="Đóng"><X size={16} /></button>
        </div>
        <div className="scroll max-h-[52vh] space-y-4 overflow-y-auto px-6 py-5 text-[13.5px]">
          <div>
            <div className="mb-1.5 text-[12.5px] font-medium text-ink-3">{ops.length} thay đổi</div>
            <ul className="space-y-1">{ops.map((o, k) => <li key={k} className="font-mono text-[12.5px]">{opLabel(o)}</li>)}</ul>
          </div>
          {!p && !err && <div className="h-16 animate-pulse rounded-xl bg-hover" />}
          {p?.files.map((f) => (
            <div key={f.file}>
              <div className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-ink-3"><FileDiff size={14} />Sửa file <code className="font-mono text-ink-2">{f.file}</code></div>
              <pre className="overflow-x-auto rounded-xl border border-line bg-panel p-3 font-mono text-[12px] leading-[1.7]">{f.diff.map((l, k) => <div key={k} className={l.startsWith('+') ? 'text-[#4c6a4f]' : l.startsWith('~') ? 'text-[#a8740f]' : 'text-[#94493a]'}>{l}</div>)}</pre>
            </div>
          ))}
          {p && p.cli.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-ink-3"><TerminalSquare size={14} />Chạy lệnh chính thức của Claude Code</div>
              <pre className="rounded-xl border border-line bg-panel p-3 font-mono text-[12px] leading-[1.7]">{p.cli.join('\n')}</pre>
            </div>
          )}
          {p?.warnings.map((w) => <p key={w} className="text-[13px] text-ink-2">{w}</p>)}
          <p className="text-[12.5px] leading-[1.55] text-ink-3">Claude Code đọc thay đổi từ phiên mới. Skill đặt <b className="font-medium text-ink-2">chỉ hiện tên</b> vẫn gọi được bằng <code className="font-mono">/tên</code>, chỉ nhường chỗ mô tả cho món khác. Skill của plugin marketplace không đổi được bằng cách này — tắt cả plugin nếu cần.</p>
          {err && <p className="flex gap-2 text-[13px] text-[#94493a]"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{err}</p>}
          {done && <p className="flex gap-2 text-[13px] text-[#4c6a4f]"><Check size={15} className="mt-0.5 shrink-0" />{done}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line bg-panel px-6 py-4">
          <button onClick={onClose} className="h-10 rounded-[12px] border border-line-strong bg-canvas px-4 text-[13.5px] font-medium hover:bg-hover">{done ? 'Đóng' : 'Huỷ'}</button>
          {!done && p && <button onClick={() => { navigator.clipboard?.writeText(promptFor(ops)); setCopied(true); }} className="mr-auto h-10 rounded-[12px] px-3 text-[13px] font-medium text-ink-2 hover:bg-hover">{copied ? 'Đã copy prompt ✓' : 'Hoặc: copy prompt cho Claude tự sửa'}</button>}
          {!done && <button disabled={!p || busy || !!nothing} onClick={go} className="h-10 rounded-[12px] bg-accent px-5 text-[13.5px] font-medium text-white shadow-[0_6px_16px_-8px_rgba(52,64,90,.55)] hover:bg-[#2a3449] disabled:opacity-50">{busy ? 'Đang áp dụng…' : 'Áp dụng'}</button>}
        </div>
      </div>
    </div>
  );
}

export function History({ refreshKey, onUndone }: { refreshKey: number; onUndone: () => void }) {
  const [list, setList] = useState<JournalEntry[]>([]);
  const [busy, setBusy] = useState<string>();
  const [err, setErr] = useState<string>();
  useEffect(() => { api.journal().then(setList).catch(() => {}); }, [refreshKey]);
  if (!list.length) return null;
  const undo = async (id: string) => { setBusy(id); setErr(undefined); try { await api.undo(id); setList(await api.journal()); onUndone(); } catch (e: any) { setErr(e.message); } finally { setBusy(undefined); } };
  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center gap-2"><RotateCcw size={16} className="text-accent" /><h3 className="text-[15px] font-semibold">Lịch sử thay đổi</h3><span className="text-[12.5px] text-ink-3">mọi lần áp dụng đều hoàn tác được</span></div>
      {err && <p className="mb-2 text-[13px] text-[#94493a]">{err}</p>}
      <div className="divide-y divide-line">
        {list.slice(0, 8).map((j) => (
          <div key={j.id} className="flex items-center gap-3 py-2.5 text-[13px]">
            <span className="w-24 shrink-0 text-ink-3">{ago(j.at)}</span>
            <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]">{j.ops.map(opLabel).join(' · ')}</span>
            {j.undone ? <span className="rounded-[8px] bg-panel px-2 py-1 text-[12px] text-ink-3">Đã hoàn tác</span>
              : <button disabled={busy === j.id} onClick={() => undo(j.id)} className="h-8 rounded-[10px] border border-line-strong bg-canvas px-3 text-[12.5px] font-medium hover:bg-hover disabled:opacity-50">{busy === j.id ? 'Đang hoàn tác…' : 'Hoàn tác'}</button>}
          </div>
        ))}
      </div>
    </section>
  );
}

/** Chế độ "đưa prompt cho Claude tự làm" (agent-hud · skills-viewer): Atlas không ghi, anh dán vào Claude Code. */
export function promptFor(ops: Op[]): string {
  return `Hãy sửa cấu hình Claude Code của tôi đúng như sau, không đổi gì khác, giữ nguyên các khoá đang có, và cho tôi xem diff trước khi lưu:\n${ops.map((o) =>
    o.type === 'skill_override' ? `- Trong ${o.file ?? '~/.claude/settings.json'}: skillOverrides["${o.name}"] = ${o.value === 'on' ? '(xoá khoá này)' : `"${o.value}"`}`
    : o.type === 'agent_deny' ? `- Trong ~/.claude/settings.json: ${o.deny ? 'thêm' : 'bỏ'} "Agent(${o.name})" ${o.deny ? 'vào' : 'khỏi'} permissions.deny`
    : o.type === 'atlas_hook' ? `- Trong ~/.claude/settings.json: ${o.enabled ? 'thêm' : 'bỏ'} hook UserPromptSubmit chạy lệnh: ${o.command}`
    : `- Chạy: claude plugin ${o.enabled ? 'enable' : 'disable'} ${o.key}${o.scope ? ` -s ${o.scope}` : ''}`).join('\n')}`;
}
