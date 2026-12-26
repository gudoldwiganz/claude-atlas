// Tìm theo nhu cầu: nghĩa (EmbeddingGemma, đa ngôn ngữ) + chữ (BM25), trộn RRF. Kèm "vì sao".
import type { Catalog, Occurrence } from '@atlas/core';
import { BM25 } from './bm25.ts';
import { VectorCache, embed, embedWarm, available, cosine, docText, Q_PREFIX } from './embed.ts';
import { expandQuery } from './expand.ts';
import { fold } from './bm25.ts';
import { taskOf } from './topics.ts';
export { TASKS, OTHER, TASK_ORDER, taskOf, taskInfo } from './topics.ts';

export { available as embeddingsAvailable } from './embed.ts';

/** Vector câu hỏi: ưu tiên model ấm (HTTP), không có thì nạp model một lần. */
export async function queryVector(q: string): Promise<number[] | undefined> {
  const text = Q_PREFIX + expandQuery(q);
  return (await embedWarm([text]))?.[0] ?? (available() ? embed([text])[0] : undefined);
}
export type Mode = 'hybrid' | 'embed' | 'bm25';

const SEARCHABLE = new Set(['skill', 'command', 'agent', 'mcp', 'plugin', 'output_style', 'hook', 'reference']);

export interface Hit {
  item: Occurrence;
  score: number;
  /** độ gần nghĩa 0–1 (cosine) nếu có */
  sim?: number;
  /** độ hợp dùng để XẾP và CẮT: gần nghĩa + điểm khớp chữ */
  rel?: number;
  /** chữ trùng (BM25) */
  matched: string[];
  /** các bản khác cùng tên gọi (bị che / cài trùng) */
  alsoAt: Occurrence[];
  why: string;
}

export interface FindOptions { k?: number; mode?: Mode; kinds?: string[]; minSim?: number; /** id món anh ghim ⭐ — được ưu tiên */ pinned?: Set<string> }

/** Nhận diện loại trong câu hỏi — lọc nhẹ, không gọi AI. */
export function kindIntent(q: string): string[] | undefined {
  const s = q.toLowerCase();
  // Chỉ lọc agent khi người hỏi MUỐN một agent ("agent nào…", "có agent…", mở đầu bằng agent). "kế hoạch CỦA agent" là nói VỀ agent,
  // không phải xin agent (26/12: câu duyệt plan của agent bị lọc mất /plannotator).
  if (/\bsub-?agents?\b/.test(s) || /^agents?\b/.test(s) || /\b(có|dùng|gọi|tìm|những|cần|một) (sub-?)?agents?\b/.test(s) || /\bagents? (nào|gì|để|cho|giúp|chuyên)\b/.test(s)) return ['agent'];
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

/** Điểm cộng tối đa cho món khớp chữ hạng 1 (đo trên eval/*.jsonl, 25/12). */
export const KEYWORD_BOOST = Number(process.env.ATLAS_KEYWORD_BOOST ?? 0); // ĐO 25/12 trên 55 câu: 0 → hit@3 89% · 0.05/0.08 → 85% (kéo mục tham khảo chung chung lên). Giữ 0.

export class Searcher {
  items: Occurrence[];
  bm: BM25;
  vecs?: number[][];
  /** vector thứ hai: bản tóm AI tiếng Việt (nếu có) — câu tiếng Việt khớp thẳng, không bị mô tả gốc dài làm loãng */
  vecs2?: Array<number[] | undefined>;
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
    this.vecs = this.cache.get(this.items.map((o) => docText(o.invocation ?? o.name, searchText(o) || o.name)), onProgress);
    const extras = this.items.map((o) => this.extra?.(o));
    const idx = extras.map((e, i) => (e ? i : -1)).filter((i) => i >= 0);
    const v2 = this.cache.get(idx.map((i) => docText(this.items[i].invocation ?? this.items[i].name, extras[i]!)));
    this.vecs2 = this.items.map(() => undefined);
    idx.forEach((i, j) => { this.vecs2![i] = v2[j]; });
    this.cache.save();
    return true;
  }

  /** Gán mỗi món vào một MỤC ĐÍCH (theo nghĩa, không theo tên). Trả về key → id mục đích ('other' khi không đủ gần). */
  classify(purposes: Array<{ id: string; text: string }>, minSim = 0.32): Map<string, string> {
    const out = new Map<string, string>();
    if (!this.vecs || !this.cache) return out;
    const pv = this.cache.get(purposes.map((p) => Q_PREFIX + p.text));
    this.cache.save();
    this.items.forEach((o, i) => {
      let best = 'other', bs = minSim;
      pv.forEach((v, k) => { const sim = Math.max(cosine(this.vecs![i], v), this.vecs2?.[i] ? cosine(this.vecs2[i]!, v) : -1); if (sim > bs) { bs = sim; best = purposes[k].id; } });
      out.set(o.key, best);
    });
    return out;
  }

  /** LIỆT KÊ ĐỦ (26/12): mọi món có chữ đó trong TÊN / bộ cài, hoặc nguyên chữ trong MÔ TẢ — không cắt top-k, không xếp theo nghĩa.
   *  Dùng khi câu trông như tên/tiền tố ("blender-", "bl-", "rig", "godot") hoặc người hỏi muốn "toàn bộ". */
  list(query: string, opts: { kinds?: string[] } = {}): Array<{ item: Occurrence; inName: boolean; task: string }> {
    const terms = fold(query).split(/[^a-z0-9]+/).filter(Boolean);
    if (!terms.length) return [];
    const word = (t: string) => new RegExp(`(^|[^a-z0-9])${t}`);
    const res: Array<{ item: Occurrence; inName: boolean; task: string }> = [];
    const seen = new Set<string>();
    for (const o of this.items) {
      if (o.kind === 'plugin' && !opts.kinds?.includes('plugin')) continue;
      if (opts.kinds && !opts.kinds.includes(o.kind)) continue;
      const nameT = fold(`${o.invocation ?? ''} ${o.name} ${o.pluginId ?? ''} ${o.origin ?? ''}`);
      const descT = fold(`${o.description ?? ''} ${o.whenToUse ?? ''}`);
      const inName = terms.every((t) => word(t).test(nameT));
      if (!inName && !terms.every((t) => word(t).test(descT) || word(t).test(nameT))) continue;
      const base = `${o.kind === 'command' ? 'skill' : o.kind}:${(o.invocation ?? o.name).split(':').pop()!.replace(/^[/@]/, '').toLowerCase()}`;
      if (seen.has(base)) continue; seen.add(base);
      res.push({ item: o, inName, task: taskOf(o.invocation ?? o.name, o.description ?? '') });
    }
    return res.sort((a, b) => Number(b.inName) - Number(a.inName) || (a.item.invocation ?? a.item.name).localeCompare(b.item.invocation ?? b.item.name));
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
      const qv = qvec ?? embed([Q_PREFIX + expandQuery(query)])[0];
      embRes = this.vecs.map((v, i) => ({ i, sim: Math.max(cosine(v, qv), this.vecs2?.[i] ? cosine(this.vecs2[i]!, qv) : -1) })).filter((r) => allow(r.i)).sort((a, b) => b.sim - a.sim);
    }
    const embRank = new Map(embRes.map((r, rank) => [r.i, { rank, sim: r.sim }]));
    const minSim = opts.minSim ?? 0.3;
    const cand = new Set<number>([...bmRes.slice(0, 60).map((r) => r.i), ...embRes.slice(0, 60).map((r) => r.i)]);
    const out: Hit[] = [];
    for (const i of cand) {
      const b = bmRank.get(i), e = embRank.get(i);
      let s = 0;
      if (mode === 'bm25') s = b ? 1 / (1 + b.rank) : 0;
      // 25/12: tìm theo nghĩa làm nền + cộng nhỏ khi KHỚP CHỮ (tên kỹ thuật: glb, unreal, retopology…) — câu tiếng Việt
      // nhiều chữ trước đây chỉ tìm theo nghĩa nên bỏ sót từ khoá. Cộng tối đa 0.08, giảm dần theo hạng khớp chữ.
      else if (mode === 'embed') s = (e && e.sim >= minSim ? e.sim : 0) + (b ? KEYWORD_BOOST / (1 + b.rank / 3) : 0);
      else s = (b ? 1 / (60 + b.rank) : 0) + (e && e.sim >= minSim ? 1 / (60 + e.rank) : 0);
      if (s <= 0) continue;
      const o = this.items[i];
      const why = [e ? `gần nghĩa ${Math.round(e.sim * 100)}%` : '', b?.matched.length ? `trùng chữ: ${b.matched.join(', ')}` : '',
        o.usage && (o.usage.typed + o.usage.auto + (o.usage.lifetime ?? 0)) ? `đã dùng ${o.usage.typed + o.usage.auto + (o.usage.lifetime ?? 0)} lần` : 'chưa từng dùng',
        o.status.listing === 'hidden' ? 'Claude không thấy' : '', ''].filter(Boolean).join(' · ');
      out.push({ item: o, score: s, rel: mode === 'embed' ? s : e?.sim, sim: e?.sim, matched: b?.matched ?? [], alsoAt: (this.alsoAt.get(o.key) ?? []).filter((x) => x.id !== o.id), why });
    }
    // Ưu tiên nhẹ món anh từng dùng (tối đa +4% điểm) — dữ kiện thật, không đoán.
    for (const h of out) { const n = (h.item.usage?.typed ?? 0) + (h.item.usage?.auto ?? 0) + (h.item.usage?.lifetime ?? 0); if (n) h.score *= 1 + Math.min(0.04, Math.log10(1 + n) * 0.02); }
    // Món anh ghim ⭐: ưu tiên rõ (+25%) — đây là lựa chọn của anh, không phải đoán.
    if (opts.pinned) for (const h of out) if (opts.pinned.has(h.item.id)) h.score *= 1.25;
    // "ngoài X" / "không phải X" / "other than X" ⇒ món mang tên X xuống dưới (26/12: "engine 3D cho web ngoài three.js" ra toàn three.js).
    const not = [...fold(query).matchAll(/\b(?:ngoai|khong phai|tru|other than|except|besides)\s+([a-z0-9.\-]+)/g)].map((m) => m[1].replace(/[^a-z0-9]/g, '')).filter((t) => t.length > 1);
    if (not.length) for (const h of out) { const n = fold(`${h.item.invocation ?? ''} ${h.item.name}`).replace(/[^a-z0-9]/g, ''); if (not.some((t) => n.includes(t))) h.score *= 0.5; }
    out.sort((a, b) => b.score - a.score);
    // Gộp các bản cùng tên ngắn (vd frontend-design nằm trong 3 plugin) thành một dòng "còn N bản khác".
    const seen = new Map<string, Hit>();
    for (const h of [...out]) {
      const base = `${h.item.kind === 'command' ? 'skill' : h.item.kind}:${(h.item.invocation ?? h.item.name).split(':').pop()!.replace(/^[/@]/, '').toLowerCase()}`;
      const first = seen.get(base);
      // Trùng tên: bản ĐANG BẬT làm đại diện (26/12: example-skills đang tắt mà bản xlsx của nó che mất document-skills:xlsx đang bật).
      if (first && h.item.kind !== 'plugin' && first.item.status.enabled === 'no' && h.item.status.enabled !== 'no') {
        const at = out.indexOf(first); out[at] = { ...h, score: first.score, alsoAt: [first.item, ...first.alsoAt, ...h.alsoAt] }; out.splice(out.indexOf(h), 1); seen.set(base, out[at]);
      } else if (first && h.item.kind !== 'plugin') { first.alsoAt.push(h.item, ...h.alsoAt); out.splice(out.indexOf(h), 1); }
      else seen.set(base, h);
    }
    // Plugin không chiếm chỗ của chính skill bên trong nó (trừ khi hỏi về plugin).
    // Plugin là GÓI — món bên trong nó đã đại diện. Chỉ hiện plugin khi câu hỏi nói tới plugin.
    return out.filter((h) => h.item.kind !== 'plugin' || kinds?.includes('plugin')).slice(0, k);
  }
}

/** Bản đại diện: đang bật > đang hiệu lực > được dùng nhiều. */
function score(o: Occurrence) {
  return (o.status.enabled === 'yes' ? 4 : o.status.enabled === 'unknown' ? 2 : 0) + (o.status.effective === 'yes' ? 2 : 0) + Math.min(1, ((o.usage?.lifetime ?? 0) + (o.usage?.auto ?? 0)) / 100);
}
