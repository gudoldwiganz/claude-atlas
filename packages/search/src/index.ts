// Tìm theo nhu cầu: nghĩa (EmbeddingGemma, đa ngôn ngữ) + chữ (BM25), trộn RRF. Kèm "vì sao".
import type { Catalog, Occurrence } from '@atlas/core';
import { BM25 } from './bm25.ts';
import { VectorCache, embed, available, cosine, docText, Q_PREFIX } from './embed.ts';

export { available as embeddingsAvailable } from './embed.ts';
export type Mode = 'hybrid' | 'embed' | 'bm25';

const SEARCHABLE = new Set(['skill', 'command', 'agent', 'mcp', 'plugin', 'output_style', 'hook']);

export interface Hit {
  item: Occurrence;
  score: number;
  /** độ gần nghĩa 0–1 (cosine) nếu có */
  sim?: number;
  /** chữ trùng (BM25) */
  matched: string[];
  /** các bản khác cùng tên gọi (bị che / cài trùng) */
  alsoAt: Occurrence[];
  why: string;
}

export interface FindOptions { k?: number; mode?: Mode; kinds?: string[]; minSim?: number }

/** Nhận diện loại trong câu hỏi — lọc nhẹ, không gọi AI. */
export function kindIntent(q: string): string[] | undefined {
  const s = q.toLowerCase();
  if (/\b(sub-?agents?|agents?)\b/.test(s)) return ['agent'];
  if (/\bmcp\b|connector|server mcp/.test(s)) return ['mcp'];
  if (/\bhooks?\b/.test(s)) return ['hook'];
  if (/\bplugins?\b/.test(s)) return ['plugin'];
  if (/\b(commands?|lệnh)\b/.test(s)) return ['skill', 'command'];
  return undefined;
}

export function searchText(o: Occurrence): string {
  const outline = Array.isArray(o.meta.outline) ? (o.meta.outline as string[]).join(' · ') : '';
  const extra = o.kind === 'mcp' && Array.isArray(o.meta.tools) ? (o.meta.tools as string[]).join(' ') : '';
  return [o.description, o.whenToUse, outline, extra].filter(Boolean).join(' — ').slice(0, 1400);
}

export class Searcher {
  items: Occurrence[];
  bm: BM25;
  vecs?: number[][];
  cache?: VectorCache;
  /** extra(o): văn bản bổ sung (vd tóm tắt AI tiếng Việt) để nhúng cùng. */
  extra?: (o: Occurrence) => string | undefined;
  constructor(cat: Catalog, cacheFile?: string, extra?: (o: Occurrence) => string | undefined) {
    this.extra = extra;
    // Gom theo khoá: mỗi tài nguyên một dòng, bản đại diện = bản đang có hiệu lực.
    const byKey = new Map<string, Occurrence[]>();
    for (const o of cat.occurrences) if (SEARCHABLE.has(o.kind)) byKey.set(o.key, [...(byKey.get(o.key) ?? []), o]);
    this.items = [...byKey.values()].map((g) => [...g].sort((a, b) => score(b) - score(a))[0]);
    this.alsoAt = new Map([...byKey.values()].map((g) => [g[0].key, g]));
    this.bm = new BM25(this.items.map((o) => `${o.invocation ?? o.name} ${o.name} ${o.name} ${o.pluginId ?? ''} ${searchText(o)} ${this.extra?.(o) ?? ''}`));
    if (cacheFile) this.cache = new VectorCache(cacheFile);
  }
  alsoAt: Map<string, Occurrence[]>;

  /** Nhúng mọi món (chỉ món mới/đổi tốn thời gian). */
  index(onProgress?: (d: number, t: number) => void): boolean {
    if (!this.cache || !available()) return false;
    this.vecs = this.cache.get(this.items.map((o) => docText(o.invocation ?? o.name, [searchText(o) || o.name, this.extra?.(o)].filter(Boolean).join(' — ').slice(0, 1800))), onProgress);
    this.cache.save();
    return true;
  }

  find(query: string, opts: FindOptions = {}, qvec?: number[]): Hit[] {
    const k = opts.k ?? 10;
    // Đo 17/12 trên bộ đề: chỉ-nghĩa top-3 84% > lai 48% > chữ 12% (câu tiếng Việt, mô tả tiếng Anh).
    // Nên mặc định = nghĩa; chỉ trộn chữ khi câu trông như một TÊN (có / : @ hoặc chỉ một từ).
    const nameLike = /[\/@:]/.test(query) || !/\s/.test(query.trim());
    const mode = opts.mode ?? (!this.vecs ? 'bm25' : nameLike ? 'hybrid' : 'embed');
    const kinds = opts.kinds ?? kindIntent(query);
    const allow = (i: number) => !kinds || kinds.includes(this.items[i].kind);
    const bmRes = this.bm.score(query).filter((r) => allow(r.i));
    const bmRank = new Map(bmRes.map((r, rank) => [r.i, { rank, matched: r.matched }]));
    let embRes: Array<{ i: number; sim: number }> = [];
    if (mode !== 'bm25' && this.vecs) {
      const qv = qvec ?? embed([Q_PREFIX + query])[0];
      embRes = this.vecs.map((v, i) => ({ i, sim: cosine(v, qv) })).filter((r) => allow(r.i)).sort((a, b) => b.sim - a.sim);
    }
    const embRank = new Map(embRes.map((r, rank) => [r.i, { rank, sim: r.sim }]));
    const minSim = opts.minSim ?? 0.3;
    const cand = new Set<number>([...bmRes.slice(0, 60).map((r) => r.i), ...embRes.slice(0, 60).map((r) => r.i)]);
    const out: Hit[] = [];
    for (const i of cand) {
      const b = bmRank.get(i), e = embRank.get(i);
      let s = 0;
      if (mode === 'bm25') s = b ? 1 / (1 + b.rank) : 0;
      else if (mode === 'embed') s = e && e.sim >= minSim ? e.sim : 0;
      else s = (b ? 1 / (60 + b.rank) : 0) + (e && e.sim >= minSim ? 1 / (60 + e.rank) : 0);
      if (s <= 0) continue;
      const o = this.items[i];
      const why = [e ? `gần nghĩa ${Math.round(e.sim * 100)}%` : '', b?.matched.length ? `trùng chữ: ${b.matched.join(', ')}` : '',
        o.usage && (o.usage.typed + o.usage.auto + (o.usage.lifetime ?? 0)) ? `đã dùng ${o.usage.typed + o.usage.auto + (o.usage.lifetime ?? 0)} lần` : 'chưa từng dùng',
        o.status.listing === 'name-only' ? '👻 Claude chỉ thấy tên' : o.status.listing === 'hidden' ? '👻 Claude không thấy' : '',
        o.status.enabled === 'no' ? '⛔ đang tắt' : ''].filter(Boolean).join(' · ');
      out.push({ item: o, score: s, sim: e?.sim, matched: b?.matched ?? [], alsoAt: (this.alsoAt.get(o.key) ?? []).filter((x) => x.id !== o.id), why });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, k);
  }
}

/** Bản đại diện: đang bật > đang hiệu lực > được dùng nhiều. */
function score(o: Occurrence) {
  return (o.status.enabled === 'yes' ? 4 : o.status.enabled === 'unknown' ? 2 : 0) + (o.status.effective === 'yes' ? 2 : 0) + Math.min(1, ((o.usage?.lifetime ?? 0) + (o.usage?.auto ?? 0)) / 100);
}
