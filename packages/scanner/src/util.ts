import { readFileSync, readdirSync, statSync, lstatSync, realpathSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative, isAbsolute, sep } from 'node:path';
import { parse as parseYaml } from 'yaml';

export type JsonResult = { ok: true; value: any } | { ok: false; error: string; missing: boolean };

/** Đọc JSON an toàn: thiếu file ≠ hỏng file (GPT: "không nhầm missing với disabled"). */
export function readJson(path: string): JsonResult {
  if (!existsSync(path)) return { ok: false, error: 'missing', missing: true };
  try {
    const text = readFileSync(path, 'utf8');
    if (!text.trim()) return { ok: true, value: {} };
    return { ok: true, value: JSON.parse(text) };
  } catch (e) {
    return { ok: false, error: (e as Error).message, missing: false };
  }
}

export function readText(path: string): string | undefined {
  try { return readFileSync(path, 'utf8'); } catch { return undefined; }
}

export function isDir(p: string): boolean {
  try { return statSync(p).isDirectory(); } catch { return false; }
}
export function isFile(p: string): boolean {
  try { return statSync(p).isFile(); } catch { return false; }
}
export function isBrokenLink(p: string): boolean {
  try { return lstatSync(p).isSymbolicLink() && !existsSync(p); } catch { return false; }
}

export function listDir(p: string): string[] {
  try { return readdirSync(p).filter((n) => !n.startsWith('.')).sort(); } catch { return []; }
}

export function real(p: string): string {
  try { return realpathSync(p); } catch { return p; }
}

/** true nếu `child` nằm trong `root` (sau khi resolve) — chặn đường dẫn plugin thoát ra ngoài. */
export function inside(root: string, child: string): boolean {
  const rel = relative(resolve(root), resolve(child));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

export interface Frontmatter { meta: Record<string, unknown>; body: string; error?: string }

export function parseFrontmatter(text: string): Frontmatter {
  const t = text.replace(/^﻿/, '');
  if (!t.startsWith('---')) return { meta: {}, body: t };
  const end = t.indexOf('\n---', 3);
  if (end === -1) return { meta: {}, body: t, error: 'frontmatter không có dòng đóng ---' };
  const raw = t.slice(3, end);
  const body = t.slice(end + 4).replace(/^\r?\n/, '');
  try {
    const meta = parseYaml(raw) ?? {};
    return { meta: typeof meta === 'object' && !Array.isArray(meta) ? meta : {}, body };
  } catch (e) {
    // Claude Code cũng nạp skill với metadata rỗng khi YAML hỏng — ghi lại, không ném lỗi.
    return { meta: {}, body, error: `YAML hỏng: ${(e as Error).message.split('\n')[0]}` };
  }
}

export const str = (v: unknown): string | undefined =>
  typeof v === 'string' ? v.trim() || undefined : Array.isArray(v) ? v.join(', ') : v == null ? undefined : String(v);

/** Ước lượng token thô (~3,6 ký tự/token). Luôn gắn nhãn 'estimate' khi dùng. */
export const estTokens = (text: string | undefined) => (text ? Math.ceil(text.length / 3.6) : 0);

/** Che giá trị bí mật: giữ TÊN khoá của env/headers, bỏ giá trị. */
export function maskServer(cfg: any): Record<string, unknown> {
  if (!cfg || typeof cfg !== 'object') return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(cfg)) {
    if ((k === 'env' || k === 'headers') && v && typeof v === 'object') out[`${k}Keys`] = Object.keys(v);
    else if (k === 'args' && Array.isArray(v)) out.args = v.map((a) => (typeof a === 'string' && looksSecret(a) ? '•••' : a));
    else if (typeof v === 'string' && looksSecret(v)) out[k] = '•••';
    else out[k] = v;
  }
  return out;
}

function looksSecret(s: string): boolean {
  return /(sk-[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{20,}|xox[bp]-|AIza[0-9A-Za-z_-]{20,}|Bearer\s+\S{10,}|[A-Za-z0-9+/]{40,}={0,2})/.test(s)
    || /(token|secret|password|apikey|api_key)=/i.test(s);
}

/** Danh sách file trong thư mục (tương đối), giới hạn để không đi lạc vào node_modules. */
export function listFiles(root: string, limit = 60): string[] {
  const out: string[] = [];
  const walk = (d: string, depth: number) => {
    if (out.length >= limit || depth > 3) return;
    for (const n of listDir(d)) {
      if (n === 'node_modules' || n === '.git') continue;
      const p = join(d, n);
      if (isDir(p)) walk(p, depth + 1);
      else out.push(relative(root, p));
      if (out.length >= limit) return;
    }
  };
  walk(root, 0);
  return out;
}

/** Remote git của repo chứa đường dẫn (đi ngược lên tìm .git/config). */
export function gitRemote(p: string): string | undefined {
  let d = isDir(p) ? p : dirname(p);
  for (let i = 0; i < 8; i++) {
    const cfg = readText(join(d, '.git', 'config'));
    if (cfg) return cfg.match(/url\s*=\s*(\S+)/)?.[1];
    const up = dirname(d);
    if (up === d) break;
    d = up;
  }
  return undefined;
}

export const toPosix = (p: string) => p.split(sep).join('/');
