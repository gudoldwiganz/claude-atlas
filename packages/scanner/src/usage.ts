// Mức dùng từ transcript + skillUsage. CHỈ lấy thông tin phụ (tên tool, giờ, loại gọi) — không lưu nội dung chat.
import { join } from 'node:path';
import { readdirSync, statSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { readJson } from './util.ts';

export type HitKind = 'skill' | 'agent' | 'mcp' | 'hook';
export interface Agg { typed: number; auto: number; first?: string; last?: string; weeks: Record<string, number> }
export interface ListingSnap { at: string; cwd?: string; names: string[]; withDesc: string[]; truncated: string[]; chars: number; descs?: Record<string, string> }
interface FileScan { size: number; mtime: number; hits: Record<string, Agg>; listing?: ListingSnap; mcpTools: string[] }

export interface UsageResult {
  /** khoá: "skill:/tên", "agent:@tên", "mcp:server", "hook:Event" */
  hits: Map<string, Agg>;
  listing?: ListingSnap;
  /** tên tool mcp__* thấy được (từ lời gọi + deferred_tools_delta) — kiểm kê MCP/connector không cần chạy server */
  mcpTools: Set<string>;
  files: number;
  lifetime: Map<string, { count: number; last?: string }>;
}

const isoWeek = (iso: string) => {
  const d = new Date(iso);
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
};

function bump(h: Record<string, Agg>, key: string, via: 'typed' | 'auto', ts?: string) {
  const a = (h[key] ??= { typed: 0, auto: 0, weeks: {} });
  a[via]++;
  if (ts) {
    if (!a.first || ts < a.first) a.first = ts;
    if (!a.last || ts > a.last) a.last = ts;
    const w = isoWeek(ts);
    a.weeks[w] = (a.weeks[w] ?? 0) + 1;
  }
}

/** Quét một transcript: kiểm chuỗi trước, chỉ parse JSON dòng nào có dấu hiệu (skills-viewer). */
export function scanTranscript(text: string): Omit<FileScan, 'size' | 'mtime'> {
  const hits: Record<string, Agg> = {};
  const mcpTools = new Set<string>();
  let listing: ListingSnap | undefined;
  for (const line of text.split('\n')) {
    if (!line) continue;
    const cmd = line.includes('<command-name>');
    const skill = line.includes('"name":"Skill"');
    const agent = line.includes('"subagent_type"');
    const mcp = line.includes('"name":"mcp__');
    const hook = line.includes('"hook_success"');
    const list = line.includes('"skill_listing"');
    const defer = line.includes('"deferred_tools_delta"');
    if (!(cmd || skill || agent || mcp || hook || list || defer)) continue;
    const ts = line.match(/"timestamp":"([^"]+)"/)?.[1];
    if (cmd) for (const m of line.matchAll(/<command-name>\/?([^<\s]+)<\/command-name>/g)) bump(hits, `skill:/${m[1].toLowerCase()}`, 'typed', ts);
    if (skill) for (const m of line.matchAll(/"name":"Skill","input":\{"skill":"([^"]+)"/g)) bump(hits, `skill:/${m[1].toLowerCase()}`, 'auto', ts);
    if (agent) for (const m of line.matchAll(/"subagent_type":"([^"]+)"/g)) bump(hits, `agent:@${m[1].toLowerCase()}`, 'auto', ts);
    if (mcp) for (const m of line.matchAll(/"name":"(mcp__[^"]+)","input"/g)) {
      mcpTools.add(m[1]);
      bump(hits, `mcp:${m[1].split('__')[1]?.toLowerCase()}`, 'auto', ts);
    }
    if (hook) for (const m of line.matchAll(/"hookEvent":"([^"]+)"/g)) bump(hits, `hook:${m[1]}`, 'auto', ts);
    if (defer || list) {
      let d: any;
      try { d = JSON.parse(line); } catch { continue; }
      const a = d?.attachment;
      if (a?.type === 'deferred_tools_delta') for (const n of a.addedNames ?? []) if (String(n).startsWith('mcp__')) mcpTools.add(n);
      // Chỉ danh sách ĐẦY ĐỦ (isInitial) — bản cập nhật vài dòng không phản ánh toàn bộ.
      if (a?.type === 'skill_listing' && typeof a.content === 'string' && a.isInitial !== false) {
        const rows = a.content.split('\n').filter((l: string) => l.startsWith('- '));
        const names: string[] = [], withDesc: string[] = [], truncated: string[] = []; const descs: Record<string, string> = {};
        for (const r of rows) {
          // Tên có thể chứa ':' (plugin:skill) nên tách ở ": " (hai chấm + khoảng trắng) đầu tiên.
          const body = r.slice(2);
          const cut = body.indexOf(': ');
          // "gd-platformer (platformer)" → tên gọi là phần trước ngoặc.
          const name = (cut === -1 ? body : body.slice(0, cut)).replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
          if (!name) continue;
          names.push(name);
          const desc = cut !== -1 ? body.slice(cut + 2).trim() : '';
          if (desc) { withDesc.push(name); descs[name] = desc.slice(0, 600); }
          if (desc.endsWith('…')) truncated.push(name);
        }
        // Chỉ giữ bản danh sách đầy đủ mới nhất (bản delta không phản ánh toàn bộ).
        if (!listing || (ts && ts > listing.at)) listing = { at: ts ?? '', cwd: d.cwd, names, withDesc, truncated, chars: a.content.length, descs };
      }
    }
  }
  return { hits, listing, mcpTools: [...mcpTools] };
}

function walk(dir: string, out: string[]) {
  let ents: import('node:fs').Dirent[] = [];
  try { ents = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.jsonl')) out.push(p);
  }
}

/** Quét mọi transcript, cache theo (size, mtime) để lần sau chỉ đọc file đổi. */
export function scanUsage(configDir: string, claudeJson: any, cacheDir?: string): UsageResult {
  const files: string[] = [];
  walk(join(configDir, 'projects'), files);
  const cacheFile = cacheDir ? join(cacheDir, 'usage-cache.json') : undefined;
  const cache: Record<string, FileScan> = cacheFile ? ((readJson(cacheFile) as any).value ?? {}) : {};
  const fresh: Record<string, FileScan> = {};
  for (const f of files) {
    let st;
    try { st = statSync(f); } catch { continue; }
    const c = cache[f];
    if (c && c.size === st.size && c.mtime === st.mtimeMs) { fresh[f] = c; continue; }
    let text = '';
    try { text = readFileSync(f, 'utf8'); } catch { continue; }
    fresh[f] = { size: st.size, mtime: st.mtimeMs, ...scanTranscript(text) };
  }
  if (cacheFile && cacheDir) { mkdirSync(cacheDir, { recursive: true }); writeFileSync(cacheFile, JSON.stringify(fresh)); }

  const hits = new Map<string, Agg>();
  const mcpTools = new Set<string>();
  let listing: ListingSnap | undefined;
  for (const s of Object.values(fresh)) {
    for (const [k, a] of Object.entries(s.hits)) {
      const t = hits.get(k) ?? { typed: 0, auto: 0, weeks: {} };
      t.typed += a.typed; t.auto += a.auto;
      if (a.first && (!t.first || a.first < t.first)) t.first = a.first;
      if (a.last && (!t.last || a.last > t.last)) t.last = a.last;
      for (const [w, n] of Object.entries(a.weeks)) t.weeks[w] = (t.weeks[w] ?? 0) + n;
      hits.set(k, t);
    }
    for (const n of s.mcpTools) mcpTools.add(n);
    if (s.listing && (!listing || s.listing.at > listing.at)) listing = s.listing;
  }
  const lifetime = new Map<string, { count: number; last?: string }>();
  for (const [name, v] of Object.entries<any>(claudeJson?.skillUsage ?? {}))
    lifetime.set(name.toLowerCase(), { count: Number(v?.usageCount ?? 0), last: v?.lastUsedAt ? new Date(v.lastUsedAt).toISOString() : undefined });
  return { hits, listing, mcpTools, files: files.length, lifetime };
}

/** Phán giữ / xem lại / bỏ / mới (claude-usage): 30 · 90 ngày, ân hạn 14 ngày, món ruột ≥ 20 lần. */
export function verdict(count: number, lastUsed: string | undefined, installedAt: string | undefined, now = Date.now()): 'keep' | 'review' | 'drop' | 'new' {
  const days = (iso?: string) => (iso ? (now - Date.parse(iso)) / 86400000 : Infinity);
  if (count === 0) return days(installedAt) < 14 ? 'new' : 'drop';
  const idle = days(lastUsed);
  if (idle <= 30) return 'keep';
  if (idle <= 90) return count >= 20 ? 'keep' : 'review';
  return 'drop';
}

export function lastWeeks(weeks: Record<string, number>, n = 12, now = new Date()): number[] {
  const out: number[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(weeks[isoWeek(new Date(now.getTime() - i * 7 * 86400000).toISOString())] ?? 0);
  return out;
}
