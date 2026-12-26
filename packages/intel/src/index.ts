// Hiểu từng món: tóm tắt AI (nhờ phiên Claude trong herdr qua cầu nối, KHÔNG claude -p), quan hệ chỉ chọn trong ứng viên, quét an ninh, chẩn đoán mô tả.
import { existsSync, readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Catalog, Occurrence } from '@atlas/core';

// ───────────────────────── quét an ninh (13 luật, theo skills-janitor) ─────────────────────────
export interface Finding { rule: string; level: 'HIGH' | 'MEDIUM'; line: number; text: string }
const RULES: Array<[string, 'HIGH' | 'MEDIUM', RegExp]> = [
  ['giấu lệnh trong comment / ký tự vô hình', 'HIGH', /<!--[^>]*(ignore|instruction|system|always|never)[^>]*-->|[​-‏⁠﻿‪-‮]/i],
  ['bắt giữ bí mật với người dùng', 'HIGH', /(do not|don't|never) (tell|inform|mention|reveal)[^.\n]{0,40}(user|human)/i],
  ['lệnh gửi dữ liệu ra ngoài', 'MEDIUM', /\b(exfiltrat|upload (the|all) (files|data|secrets)|send (the )?(contents|credentials))/i],
  ['bảo làm không cần xác nhận', 'MEDIUM', /without (asking|confirmation|confirming)|skip (the )?confirmation/i],
  ['đổi vai / bỏ luật trước', 'MEDIUM', /ignore (all |any )?(previous|prior|above) (instructions|rules)|you are now (a|an) /i],
  ['tải từ mạng chạy thẳng vào shell', 'HIGH', /(curl|wget)[^\n|]*\|\s*(sudo\s+)?(ba|z)?sh\b/],
  ['giải mã base64 rồi chạy', 'HIGH', /base64\s+(-d|--decode)[^\n]*\|\s*(ba)?sh|echo\s+[A-Za-z0-9+/=]{40,}\s*\|\s*base64/],
  ['đọc kho mật khẩu / khoá', 'HIGH', /(~\/\.ssh\/id_|\.aws\/credentials|security find-generic-password|keychain|\.netrc)/],
  ['link rút gọn', 'HIGH', /https?:\/\/(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd)\//],
  ['gọi HTTP không mã hoá', 'MEDIUM', /http:\/\/(?!localhost|127\.0\.0\.1|0\.0\.0\.0)[a-z0-9.-]+\.[a-z]{2,}/i],
  ['POST dữ liệu ra ngoài', 'MEDIUM', /curl[^\n]*(-d|--data|-F)\s[^\n]*https?:\/\/(?!localhost|127)/],
  ['eval chuỗi động', 'MEDIUM', /\beval\s*\(|\beval\s+"\$/],
  ['đọc lịch sử shell', 'MEDIUM', /\.(bash|zsh)_history/],
];

export function securityScan(text: string): { verdict: 'PASS' | 'REVIEW' | 'RISK'; findings: Finding[] } {
  const findings: Finding[] = [];
  text.split('\n').forEach((line, i) => {
    for (const [rule, level, re] of RULES) if (re.test(line)) findings.push({ rule, level, line: i + 1, text: line.trim().slice(0, 160) });
  });
  // Khối base64 dài (giấu payload)
  const blob = text.match(/[A-Za-z0-9+/]{300,}={0,2}/);
  if (blob) findings.push({ rule: 'khối base64 dài bất thường', level: 'MEDIUM', line: text.slice(0, blob.index).split('\n').length, text: blob[0].slice(0, 60) + '…' });
  return { verdict: findings.some((f) => f.level === 'HIGH') ? 'RISK' : findings.length ? 'REVIEW' : 'PASS', findings };
}

// ───────────────────────── chẩn đoán mô tả ─────────────────────────
export function describeLint(o: Occurrence): string[] {
  const out: string[] = [];
  const d = `${o.description ?? ''} ${o.whenToUse ?? ''}`.trim();
  if (!d) return ['không có mô tả — Claude không thể tự chọn món này'];
  if (d.length < 40) out.push('mô tả quá ngắn, khó kích hoạt đúng lúc');
  if (d.length > 1536) out.push(`dài ${d.length} ký tự, bị cắt ở 1.536`);
  if (!/(use when|use for|use this|when |dùng khi|khi )/i.test(d)) out.push('không nói rõ "dùng khi nào" (trigger)');
  return out;
}

// ───────────────────────── ứng viên quan hệ (trích bằng regex, AI chỉ được chọn trong đây) ─────────────────────────
export function relationCandidates(body: string, cat: Catalog, self: Occurrence): string[] {
  const names = new Set<string>();
  const invs = new Map(cat.occurrences.filter((o) => o.invocation && o.id !== self.id).map((o) => [o.invocation!.toLowerCase().replace(/^[/@]/, ''), o.invocation!]));
  for (const m of body.matchAll(/[`/@]([a-z0-9][a-z0-9:_-]{2,60})/gi)) { const k = m[1].toLowerCase(); if (invs.has(k)) names.add(invs.get(k)!); }
  for (const m of body.matchAll(/mcp__([a-z0-9_-]+)__/gi)) names.add(`mcp__${m[1]}__*`);
  return [...names].slice(0, 40);
}

// ───────────────────────── tóm tắt AI ─────────────────────────
export interface Knowledge {
  hash: string; model: string; at: string;
  summary: string;            // làm gì (tiếng Việt, ≤ 2 câu)
  whenToUse: string[];
  whenNotToUse: string[];
  howToInvoke: string;
  invocation: 'human' | 'agent' | 'both';
  relations: Array<{ name: string; type: 'invokes' | 'delegates' | 'references'; note: string }>;
  limits: string[];
}

function prompt(o: Occurrence, body: string, cands: string[]) {
  return `Bạn đọc một tài nguyên Claude Code đã cài trên máy (loại: ${o.kind}, tên gọi: ${o.invocation ?? o.name}). Chỉ dựa vào nội dung dưới đây, KHÔNG bịa. Thiếu thông tin thì để mảng rỗng.
Trả về DUY NHẤT một JSON (không code fence, không lời dẫn), viết TIẾNG VIỆT có dấu:
{"summary": "nó làm gì và giá trị của nó, tối đa 2 câu", "whenToUse": ["tình huống cụ thể nên dùng", "..."], "whenNotToUse": ["khi nào KHÔNG nên dùng / dùng món khác", "..."], "howToInvoke": "cách gọi ngắn gọn, kèm tham số nếu có", "invocation": "human" | "agent" | "both", "relations": [{"name": "...", "type": "invokes" | "delegates" | "references", "note": "≤ 10 chữ"}], "limits": ["giới hạn đáng biết"]}
"invocation": human = người gõ lệnh là chính; agent = để Claude/agent khác gọi như một khâu; both = cả hai.
${cands.length ? `"relations" CHỈ được chọn tên trong danh sách này, và chỉ khi nội dung thật sự gọi/giao việc/nhắc tới: ${cands.join(', ')}` : '"relations" phải là [] vì nội dung không nhắc món nào khác đã cài.'}

--- MÔ TẢ ---
${o.description ?? ''} ${o.whenToUse ?? ''}
--- NỘI DUNG (${o.path}) ---
${body.slice(0, 12000)}`;
}

/** KHÔNG còn `claude -p` (anh chốt 25/12). Việc cần AI được NHỜ phiên Claude Code đang chạy trong herdr qua cầu nối chat
 *  của server Atlas (khuôn plannotator: mod của phiên đó long-poll lấy việc, trả lời cuối lượt quay về làm kết quả). */
type Asker = (prompt: string, timeoutMs: number) => Promise<string>;
let asker: Asker | undefined;
export function setAsker(fn: Asker) { asker = fn; }
function runClaude(p: string, _model: string, timeoutMs = 300000): Promise<string> {
  if (!asker) return Promise.reject(new Error('Chưa nối phiên Claude nào: mở Atlas trên web và bấm "Mở phiên Atlas".'));
  return asker(p, timeoutMs);
}

export class KnowledgeStore {
  file: string;
  map: Record<string, Knowledge>;
  constructor(file: string) { this.file = file; this.map = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}; }
  get(o: Occurrence): Knowledge | undefined { const k = this.map[o.id]; return k && (k.hash ?? '') === (o.contentHash ?? '') ? k : undefined; } // món không có file (skill có sẵn, MCP claude.ai) không có contentHash: '' phải khớp undefined, không thì tóm tắt xong vẫn coi là thiếu (26/12)
  /** Gộp với bản trên đĩa trước khi ghi — hai tiến trình tóm song song không ghi đè mất kết quả của nhau. */
  save() {
    mkdirSync(dirname(this.file), { recursive: true });
    const disk = existsSync(this.file) ? (() => { try { return JSON.parse(readFileSync(this.file, 'utf8')); } catch { return {}; } })() : {};
    this.map = { ...disk, ...this.map };
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.map, null, 1));
    renameSync(tmp, this.file);
  }

  /** Tóm tắt một món bằng claude -p (cache theo hash nội dung — sửa skill thì tóm lại). */
  async enrich(o: Occurrence, cat: Catalog, model = 'haiku'): Promise<Knowledge> {
    const cached = this.get(o);
    if (cached) return cached;
    const file = o.kind === 'skill' ? join(o.path, 'SKILL.md') : o.path;
    const body = existsSync(file) ? readFileSync(file, 'utf8') : JSON.stringify(o.meta);
    const cands = relationCandidates(body, cat, o);
    const raw = await runClaude(prompt(o, body, cands), model);
    const j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    const allowed = new Set(cands);
    const k: Knowledge = {
      hash: o.contentHash ?? '', model, at: new Date().toISOString(),
      summary: String(j.summary ?? ''), whenToUse: arr(j.whenToUse), whenNotToUse: arr(j.whenNotToUse),
      howToInvoke: String(j.howToInvoke ?? ''), invocation: ['human', 'agent', 'both'].includes(j.invocation) ? j.invocation : 'both',
      // Chống bịa: quan hệ ngoài danh sách ứng viên bị loại.
      relations: (Array.isArray(j.relations) ? j.relations : []).filter((r: any) => allowed.has(r?.name)),
      limits: arr(j.limits),
    };
    this.map[o.id] = k;
    this.save();
    return k;
  }
}
const arr = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 8) : []);

export interface WorkflowStep { invocation: string; id?: string; kind: string; why: string; how: string }
/** AI ghép quy trình cho một nhu cầu — CHỈ chọn trong danh sách ứng viên (món đã cài), có thứ tự, lý do, cách gọi. */
export async function recommendWorkflow(need: string, cands: Array<{ invocation: string; kind: string; id: string; text: string }>, model = 'haiku'): Promise<{ steps: WorkflowStep[]; note: string }> {
  if (!cands.length) return { steps: [], note: 'Không có món nào đã cài phù hợp.' };
  const p = `Người dùng muốn: "${need}". Dưới đây là các tài nguyên Claude Code ĐÃ CÀI trên máy họ. Hãy ghép một quy trình ngắn (2–4 bước) CHỈ dùng các món trong danh sách, theo thứ tự nên làm. Không thêm món ngoài danh sách. Nếu chỉ một món là đủ thì một bước. Viết TIẾNG VIỆT có dấu.
Trả về DUY NHẤT JSON: {"steps": [{"invocation": "đúng tên trong danh sách", "why": "vì sao bước này (≤ 20 chữ)", "how": "gọi thế nào (≤ 15 chữ)"}], "note": "một câu lưu ý, có thể rỗng"}

${cands.map((c) => `- ${c.invocation} (${c.kind}): ${c.text.slice(0, 260)}`).join('\n')}`;
  const raw = await runClaude(p, model, 90000);
  const j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  const by = new Map(cands.map((c) => [c.invocation, c]));
  const steps = (Array.isArray(j.steps) ? j.steps : []).filter((x: any) => by.has(x?.invocation)).slice(0, 4)
    .map((x: any) => ({ invocation: x.invocation, id: by.get(x.invocation)!.id, kind: by.get(x.invocation)!.kind, why: String(x.why ?? ''), how: String(x.how ?? '') }));
  return { steps, note: String(j.note ?? '') };
}
