// Nhúng văn bản bằng EmbeddingGemma chạy trên máy (llama.cpp) — cùng cách gọi với bin/brain-embed.py của brain.
// Không gì rời máy. Thiếu model/binary ⇒ trả undefined, tầng trên tự lùi về BM25.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';

export const MODEL = process.env.ATLAS_EMBED_MODEL || join(homedir(), '.cache/llama-embed/gemma-embed.gguf');
export const BIN = process.env.ATLAS_EMBED_BIN || 'llama-embedding';
export const Q_PREFIX = 'task: search result | query: ';
export const docText = (title: string, text: string) => `title: ${title} | text: ${text}`;

// Ký tự điều khiển + ký tự xuống dòng Unicode làm llama-embedding tách thành nhiều dòng (bài học 14/09 của brain).
const CTRL = /[\u0000-\u001f\u007f\u0085\u2028\u2029]/g;
const BATCH = 200;

/** Model ấm: llama-server chạy nền (server Atlas bật lúc khởi động). Có thì gọi HTTP, khỏi nạp model mỗi lần (~1,2 s → ~50 ms). */
export const WARM_URL = () => process.env.ATLAS_EMBED_URL;

export async function embedWarm(lines: string[]): Promise<number[][] | undefined> {
  const url = WARM_URL();
  if (!url) return undefined;
  try {
    const r = await fetch(`${url}/embedding`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: lines.map((l) => l.replace(CTRL, ' ')) }), signal: AbortSignal.timeout(4000) });
    if (!r.ok) return undefined;
    const j: any = await r.json();
    const arr = Array.isArray(j) ? j : [j];
    return arr.map((x: any) => { const v = Array.isArray(x.embedding?.[0]) ? x.embedding[0] : x.embedding; const n = Math.hypot(...v) || 1; return v.map((y: number) => y / n); });
  } catch { return undefined; }
}

export function available(): boolean {
  if (!existsSync(MODEL)) return false;
  const r = spawnSync('which', [BIN], { encoding: 'utf8' });
  return r.status === 0;
}

function raw(lines: string[]): number[][] {
  const input = lines.map((l) => l.replace(CTRL, ' ').trim() || ' ').join('\n') + '\n';
  const r = spawnSync(BIN, ['-m', MODEL, '-f', '/dev/stdin', '--pooling', 'mean', '--embd-normalize', '2', '--embd-output-format', 'array',
    '-c', '2048', '-b', '2048', '--ubatch-size', '2048', '--no-warmup'], { input, encoding: 'utf8', maxBuffer: 1 << 30 });
  try { return JSON.parse(r.stdout); } catch { throw new Error(`llama-embedding lỗi: ${(r.stderr ?? '').slice(-400)}`); }
}

/** Nhúng một danh sách dòng; số vector lệch thì chia đôi mà tìm (tự lành, như brain-embed). */
export function embed(lines: string[]): number[][] {
  if (!lines.length) return [];
  if (lines.length > BATCH) {
    const out: number[][] = [];
    for (let i = 0; i < lines.length; i += BATCH) out.push(...embed(lines.slice(i, i + BATCH)));
    return out;
  }
  const v = raw(lines);
  if (v.length === lines.length) return v;
  if (lines.length === 1) {
    const n = v[0].length, m = new Array(n).fill(0);
    for (const x of v) for (let i = 0; i < n; i++) m[i] += x[i] / v.length;
    const norm = Math.hypot(...m) || 1;
    return [m.map((x) => x / norm)];
  }
  const mid = lines.length >> 1;
  return [...embed(lines.slice(0, mid)), ...embed(lines.slice(mid))];
}

const h = (s: string) => createHash('sha1').update(s).digest('hex').slice(0, 20);

/** Kho vector theo hash của CHÍNH văn bản đem nhúng ⇒ chỉ nhúng lại món đã đổi. */
export class VectorCache {
  file: string;
  map: Record<string, number[]>;
  dirty = false;
  constructor(file: string) {
    this.file = file;
    this.map = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  }
  /** Trả vector cho mọi văn bản, nhúng phần còn thiếu. onProgress báo số đã xong. */
  get(texts: string[], onProgress?: (done: number, total: number) => void): number[][] {
    const keys = texts.map(h);
    const missing = [...new Set(texts.filter((_, i) => !this.map[keys[i]]))];
    for (let i = 0; i < missing.length; i += BATCH) {
      const part = missing.slice(i, i + BATCH);
      embed(part).forEach((v, j) => { this.map[h(part[j])] = v.map((x) => Math.round(x * 1e5) / 1e5); });
      this.dirty = true;
      onProgress?.(Math.min(i + BATCH, missing.length), missing.length);
    }
    return keys.map((k) => this.map[k]);
  }
  save(keep?: Set<string>) {
    if (!this.dirty) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.map));
    this.dirty = false;
  }
}

export const cosine = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
