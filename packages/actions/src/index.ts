// Dọn tủ có nút bấm — đường ống ghi an toàn (PLAN §7):
// kế hoạch + diff + hash → áp dụng chỉ khi hash còn khớp → backup → ghi atomic (giữ khoá lạ, giữ quyền file)
// → nhật ký JSONL (đầu · thao tác · đuôi) → hoàn tác.
// Hoàn tác: nếu file KHÔNG đổi từ lúc áp dụng ⇒ trả lại đúng từng byte bản backup;
// nếu đã đổi (Claude Code vừa ghi) ⇒ áp thao tác NGHỊCH ĐẢO lên bản hiện tại, không chép đè.
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, chmodSync, renameSync, openSync, fsyncSync, closeSync, appendFileSync, readdirSync, copyFileSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';

export type Op =
  /** skillOverrides[name] = value; value 'on' = xoá khoá (về mặc định). file: ghi vào settings khác (vd <project>/.claude/settings.local.json — nhóm theo project) */
  | { type: 'skill_override'; name: string; value: 'on' | 'name-only' | 'user-invocable-only' | 'off'; file?: string }
  /** bật/tắt hook gợi ý skill của Atlas (UserPromptSubmit, fail-open) */
  | { type: 'atlas_hook'; enabled: boolean; command: string }
  /** permissions.deny có/không "Agent(name)" */
  | { type: 'agent_deny'; name: string; deny: boolean }
  /** bật/tắt plugin qua CLI chính thức `claude plugin enable|disable` */
  | { type: 'plugin_toggle'; key: string; enabled: boolean; scope?: 'user' | 'project' | 'local' };

export interface FileChange { file: string; beforeHash: string; afterText: string; beforeText: string; diff: string[]; ops?: Op[] }
export interface Plan { id: string; createdAt: string; ops: Op[]; files: FileChange[]; cli: string[][]; warnings: string[] }

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);
export const configDir = () => process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
export const atlasHome = () => process.env.ATLAS_HOME || join(homedir(), '.claude-atlas');

function readText(f: string) { return existsSync(f) ? readFileSync(f, 'utf8') : ''; }
function indentOf(text: string) { const m = text.match(/\n([ \t]+)"/); return m ? m[1] : '  '; }

/** Áp một thao tác lên object settings (thuần, không I/O). Trả về thao tác nghịch đảo. */
export function applyOp(settings: any, op: Op): Op | undefined {
  if (op.type === 'skill_override') {
    const prev = settings.skillOverrides?.[op.name] as Op extends never ? never : any;
    if (op.value === 'on') { if (settings.skillOverrides) { delete settings.skillOverrides[op.name]; if (!Object.keys(settings.skillOverrides).length) delete settings.skillOverrides; } }
    else (settings.skillOverrides ??= {})[op.name] = op.value;
    return { type: 'skill_override', name: op.name, value: prev ?? 'on' };
  }
  if (op.type === 'atlas_hook') {
    const groups: any[] = settings.hooks?.UserPromptSubmit ?? [];
    const has = groups.some((g) => (g?.hooks ?? []).some((h: any) => String(h?.command ?? '').includes('atlas-suggest')));
    if (op.enabled && !has) { settings.hooks ??= {}; settings.hooks.UserPromptSubmit = [...groups, { hooks: [{ type: 'command', command: op.command, timeout: 3 }] }]; }
    if (!op.enabled && has) {
      const rest = groups.map((g) => ({ ...g, hooks: (g.hooks ?? []).filter((h: any) => !String(h?.command ?? '').includes('atlas-suggest')) })).filter((g) => g.hooks.length);
      if (rest.length) settings.hooks.UserPromptSubmit = rest; else { delete settings.hooks.UserPromptSubmit; if (!Object.keys(settings.hooks).length) delete settings.hooks; }
    }
    return { type: 'atlas_hook', enabled: has, command: op.command };
  }
  if (op.type === 'agent_deny') {
    const rule = `Agent(${op.name})`;
    const deny: string[] = settings.permissions?.deny ?? [];
    const had = deny.includes(rule);
    if (op.deny && !had) { settings.permissions ??= {}; settings.permissions.deny = [...deny, rule]; }
    if (!op.deny && had) { settings.permissions.deny = deny.filter((r) => r !== rule); if (!settings.permissions.deny.length) delete settings.permissions.deny; }
    return { type: 'agent_deny', name: op.name, deny: had };
  }
  return undefined;
}

/** So theo từng khoá JSON (không theo dòng) — chỉ hiện đúng thứ thật sự đổi, không lẫn dấu phẩy. */
function flatten(v: any, path = '', out = new Map<string, string>()): Map<string, string> {
  if (Array.isArray(v)) v.forEach((x) => out.set(`${path}[] ${JSON.stringify(x)}`, ''));
  else if (v && typeof v === 'object') { if (!Object.keys(v).length && path) out.set(path, '{}'); for (const [k, x] of Object.entries(v)) flatten(x, path ? `${path}.${k}` : k, out); }
  else out.set(path, JSON.stringify(v));
  return out;
}
function jsonDiff(a: string, b: string): string[] {
  const A = flatten(a.trim() ? JSON.parse(a) : {}), B = flatten(b.trim() ? JSON.parse(b) : {});
  const out: string[] = [];
  for (const [k, v] of A) if (!B.has(k)) out.push(`- ${k}${v ? ` = ${v}` : ''}`);
  for (const [k, v] of B) { if (!A.has(k)) out.push(`+ ${k}${v ? ` = ${v}` : ''}`); else if (A.get(k) !== v) out.push(`~ ${k} = ${A.get(k)} → ${v}`); }
  return out;
}

/** Bước 1: lập kế hoạch — chưa ghi gì. */
export function plan(ops: Op[], opts: { settingsFile?: string } = {}): Plan {
  const userFile = opts.settingsFile ?? join(configDir(), 'settings.json');
  const warnings: string[] = [];
  const files: FileChange[] = [];
  const byFile = new Map<string, Op[]>();
  for (const o of ops) if (o.type !== 'plugin_toggle') { const f = (o.type === 'skill_override' && o.file) || userFile; byFile.set(f, [...(byFile.get(f) ?? []), o]); }
  for (const [file, fileOps] of byFile) {
    const before = readText(file);
    let data: any = {};
    try { data = before.trim() ? JSON.parse(before) : {}; } catch (e) { throw new Error(`${file} không phải JSON hợp lệ — dừng, không ghi: ${(e as Error).message}`); }
    for (const op of fileOps) applyOp(data, op);
    const after = JSON.stringify(data, null, indentOf(before)) + (before.endsWith('\n') || !before ? '\n' : '');
    if (after !== before) files.push({ file, beforeHash: sha(before), beforeText: before, afterText: after, diff: jsonDiff(before, after), ops: fileOps } as FileChange);
  }
  if (byFile.size && !files.length) warnings.push('cấu hình đã đúng như yêu cầu — không có gì để ghi');
  const cli = ops.filter((o): o is Extract<Op, { type: 'plugin_toggle' }> => o.type === 'plugin_toggle')
    .map((o) => ['claude', 'plugin', o.enabled ? 'enable' : 'disable', o.key, ...(o.scope ? ['-s', o.scope] : [])]);
  return { id: `${Date.now()}-${randomBytes(3).toString('hex')}`, createdAt: new Date().toISOString(), ops, files, cli, warnings };
}

function atomicWrite(file: string, text: string) {
  mkdirSync(dirname(file), { recursive: true });
  const mode = existsSync(file) ? statSync(file).mode & 0o777 : 0o600;
  const tmp = join(dirname(file), `.atlas-${randomBytes(4).toString('hex')}.tmp`);
  writeFileSync(tmp, text, { mode });
  const fd = openSync(tmp, 'r+'); fsyncSync(fd); closeSync(fd);
  chmodSync(tmp, mode);
  renameSync(tmp, file);
}

function journalFile() { const d = join(atlasHome(), 'journal'); mkdirSync(d, { recursive: true }); return d; }
function jAppend(f: string, rec: object) {
  appendFileSync(f, JSON.stringify(rec) + '\n');
  const fd = openSync(f, 'r+'); fsyncSync(fd); closeSync(fd);
}

export interface ApplyResult { journalId: string; written: string[]; cli: Array<{ cmd: string; ok: boolean; out: string }> }

/** Bước 2: áp dụng — chỉ khi file vẫn đúng như lúc lập kế hoạch. */
export function apply(p: Plan, opts: { runCli?: (cmd: string[]) => string } = {}): ApplyResult {
  for (const f of p.files) {
    const now = readText(f.file);
    if (sha(now) !== f.beforeHash) throw new Error(`${f.file} đã thay đổi kể từ lúc xem trước — lập kế hoạch lại rồi thử lại (không ghi gì).`);
  }
  const jf = join(journalFile(), `${p.id}.jsonl`);
  const backupDir = join(atlasHome(), 'backups', p.id);
  jAppend(jf, { kind: 'header', id: p.id, at: new Date().toISOString(), ops: p.ops, files: p.files.map((f) => ({ file: f.file, beforeHash: f.beforeHash })) });
  const written: string[] = [];
  for (const [k, f] of p.files.entries()) {
    mkdirSync(backupDir, { recursive: true });
    const bak = join(backupDir, `${k}-${f.file.split('/').pop()}`);
    if (existsSync(f.file)) copyFileSync(f.file, bak);
    // Thao tác nghịch đảo tính trên đúng bản trước khi ghi.
    const data = f.beforeText.trim() ? JSON.parse(f.beforeText) : {};
    const inverse = (f.ops ?? p.ops.filter((o) => o.type !== 'plugin_toggle')).map((o) => applyOp(data, o)).filter(Boolean).reverse();
    atomicWrite(f.file, f.afterText);
    written.push(f.file);
    jAppend(jf, { kind: 'op', file: f.file, backup: existsSync(bak) ? bak : null, existedBefore: f.beforeText !== '', afterHash: sha(f.afterText), inverse });
  }
  const run = opts.runCli ?? ((cmd: string[]) => execFileSync(cmd[0], cmd.slice(1), { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] }));
  const cli: ApplyResult['cli'] = [];
  for (const cmd of p.cli) {
    try { cli.push({ cmd: cmd.join(' '), ok: true, out: run(cmd).trim().slice(0, 300) }); }
    catch (e: any) { cli.push({ cmd: cmd.join(' '), ok: false, out: String(e.stderr ?? e.message).trim().slice(0, 300) }); }
    jAppend(jf, { kind: 'cli', cmd, ok: cli[cli.length - 1].ok, out: cli[cli.length - 1].out, inverse: cmd.map((x) => (x === 'enable' ? 'disable' : x === 'disable' ? 'enable' : x)) });
  }
  jAppend(jf, { kind: 'footer', at: new Date().toISOString(), ok: cli.every((c) => c.ok) });
  return { journalId: p.id, written, cli };
}

export interface JournalEntry { id: string; at: string; ops: Op[]; complete: boolean; undone: boolean; undoOf?: string }

export function journal(): JournalEntry[] {
  const d = journalFile();
  const out: JournalEntry[] = [];
  for (const f of readdirSync(d).filter((n) => n.endsWith('.jsonl')).sort().reverse()) {
    const recs = readFileSync(join(d, f), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
    const h = recs.find((r: any) => r.kind === 'header');
    if (!h) continue;
    out.push({ id: h.id, at: h.at, ops: h.ops, complete: recs.some((r: any) => r.kind === 'footer'), undone: recs.some((r: any) => r.kind === 'undone'), undoOf: h.undoOf });
  }
  return out;
}

/** Hoàn tác một lần áp dụng. */
export function undo(id: string, opts: { runCli?: (cmd: string[]) => string } = {}): { restored: string[]; mode: Record<string, 'byte-identical' | 'inverse'>; cli: Array<{ cmd: string; ok: boolean }> } {
  const jf = join(journalFile(), `${id}.jsonl`);
  if (!existsSync(jf)) throw new Error(`không có nhật ký ${id}`);
  const recs = readFileSync(jf, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  if (recs.some((r) => r.kind === 'undone')) throw new Error('lần áp dụng này đã được hoàn tác rồi');
  const restored: string[] = [];
  const mode: Record<string, 'byte-identical' | 'inverse'> = {};
  for (const r of recs.filter((x) => x.kind === 'op').reverse()) {
    const now = readText(r.file);
    if (sha(now) === r.afterHash) {
      // Không ai đụng vào file kể từ lúc Atlas ghi ⇒ trả lại nguyên bản, từng byte.
      if (r.backup && existsSync(r.backup)) atomicWrite(r.file, readFileSync(r.backup, 'utf8'));
      else if (!r.existedBefore) unlinkSync(r.file); // file vốn không có ⇒ xoá, không để lại file rỗng (JSON hỏng)
      mode[r.file] = 'byte-identical';
    } else {
      // File đã đổi (vd Claude Code vừa ghi) ⇒ chỉ đảo đúng những gì Atlas đã làm.
      const data = now.trim() ? JSON.parse(now) : {};
      for (const inv of r.inverse as Op[]) applyOp(data, inv);
      atomicWrite(r.file, JSON.stringify(data, null, indentOf(now)) + '\n');
      mode[r.file] = 'inverse';
    }
    restored.push(r.file);
  }
  const run = opts.runCli ?? ((cmd: string[]) => execFileSync(cmd[0], cmd.slice(1), { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] }));
  const cli: Array<{ cmd: string; ok: boolean }> = [];
  for (const r of recs.filter((x) => x.kind === 'cli' && x.ok).reverse()) {
    try { run(r.inverse); cli.push({ cmd: r.inverse.join(' '), ok: true }); } catch { cli.push({ cmd: r.inverse.join(' '), ok: false }); }
  }
  jAppend(jf, { kind: 'undone', at: new Date().toISOString(), mode, cli });
  return { restored, mode, cli };
}
