#!/usr/bin/env node
// Atlas server: API + giao diện web. CHỈ mở trên 127.0.0.1, có token cục bộ, CSP chặt (claude-dashboard · GPT §11).
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { randomBytes } from 'node:crypto';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
import type { Catalog, Occurrence } from '@atlas/core';
import { scan } from '@atlas/scanner';
import { Store, atlasHome } from '@atlas/store';
import { Searcher, embeddingsAvailable, queryVector } from '@atlas/search';
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { KnowledgeStore, securityScan, describeLint, recommendWorkflow } from '@atlas/intel';
import { plan as makePlan, apply as applyPlan, undo as undoJournal, journal as readJournal, type Op, type Plan } from '@atlas/actions';

const PORT = Number(process.env.ATLAS_PORT ?? 4747);
const TOKEN = randomBytes(16).toString('hex');
// Hook gợi ý đọc token ở đây (chỉ chủ máy đọc được: 0600).
mkdirSync(atlasHome(), { recursive: true });
writeFileSync(join(atlasHome(), 'token'), TOKEN, { mode: 0o600 });
const WEB = join(dirname(fileURLToPath(import.meta.url)), '../../web/dist');

// Model nhúng ấm: một llama-server chạy kèm server Atlas (chỉ 127.0.0.1), tắt cùng lúc.
const EMBED_PORT = Number(process.env.ATLAS_EMBED_PORT ?? 4748);
const MODEL = process.env.ATLAS_EMBED_MODEL || join(homedir(), '.cache/llama-embed/gemma-embed.gguf');
if (existsSync(MODEL) && !process.env.ATLAS_EMBED_URL) {
  const llama = spawn('llama-server', ['-m', MODEL, '--embedding', '--pooling', 'mean', '--host', '127.0.0.1', '--port', String(EMBED_PORT), '-c', '2048', '-ub', '2048', '-b', '2048', '--log-disable'], { stdio: 'ignore' });
  llama.on('error', () => {});
  process.env.ATLAS_EMBED_URL = `http://127.0.0.1:${EMBED_PORT}`;
  const stop = () => { try { llama.kill(); } catch {} process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop); process.on('exit', () => { try { llama.kill(); } catch {} });
}

const store = new Store();
let cat: Catalog = (() => { const l = store.latest(); return l ? withRefs(l) : rescan(false); })();
const PURPOSES = [
  { id: 'ui', label: 'Thiết kế giao diện', text: 'UI design, frontend, visual design, CSS, components, animation, accessibility, design systems' },
  { id: 'docs', label: 'Tài liệu & trình chiếu', text: 'documents, PDF, Word, Excel spreadsheets, PowerPoint slides, presentations, writing' },
  { id: 'code', label: 'Code & sửa lỗi', text: 'coding, debugging, testing, code review, refactoring, git, software architecture' },
  { id: 'plan', label: 'Kế hoạch & quy trình', text: 'planning, brainstorming, implementation plans, workflow, task management, orchestrating agents' },
  { id: 'research', label: 'Nghiên cứu & web', text: 'research, web search, browsing websites, summarizing sources, watching videos, data analysis' },
  { id: 'game', label: 'Làm game', text: 'game development, Godot, Unity, Unreal, Roblox, game design, levels, gameplay' },
  { id: 'brain', label: 'Ghi nhớ & tri thức', text: 'memory, notes, knowledge base, second brain, ingest, recall past sessions' },
  { id: 'ops', label: 'Hệ thống & tích hợp', text: 'integrations, MCP servers, deployment, automation, hooks, configuration, security, plugins' },
];
// BƯỚC trong một quy trình làm việc (chung cho mọi loại việc) — để xem kết quả theo thứ tự làm: ý tưởng → … → phát hành.
const STAGES = [
  { id: '1-idea', label: 'Lên ý tưởng & kế hoạch', text: 'brainstorming ideas, concept, scoping, planning, requirements, writing a brief or spec, deciding what to build, choosing next step' },
  { id: '2-design', label: 'Thiết kế', text: 'designing systems and mechanics, architecture decisions, UX flows, level design, game design document, art direction and visual style' },
  { id: '3-build', label: 'Xây dựng', text: 'implementing code, programming features, engine and project setup, gameplay code, UI components, networking, integration' },
  { id: '4-assets', label: 'Nội dung & tài nguyên', text: 'creating content and assets: art, sprites, 3D models, textures, audio, sound effects, music, animation, dialogue and narrative text, localization' },
  { id: '5-test', label: 'Kiểm thử & sửa lỗi', text: 'testing, QA, debugging, fixing bugs, code review, performance profiling, balancing, playtesting, security audit' },
  { id: '6-ship', label: 'Phát hành & vận hành', text: 'shipping and release: packaging builds for platforms, publishing to store, deploy, patch notes, changelog, live operations, community' },
];
let searcher = buildSearcher();
let purposeOf = searcher.classify(PURPOSES);
let stageOf = searcher.classify(STAGES, 0);
const knowledge = new KnowledgeStore(join(atlasHome(), 'knowledge.json'));
// Ghim ⭐: lựa chọn của anh, lưu riêng, không đụng cấu hình Claude Code.
const PINS = join(atlasHome(), 'pins.json');
const pins = new Set<string>(existsSync(PINS) ? JSON.parse(readFileSync(PINS, 'utf8')) : []);

function rescan(useCli = true): Catalog {
  const c = scan({ useCli, usage: true, cacheDir: atlasHome() });
  store.save(c);
  return withRefs(c);
}
// KHO THAM KHẢO: ~/.claude-atlas/references.json — engine, thư viện, addon Blender, món trả phí… không phải đồ của Claude
// nhưng anh cần biết là có. Ghép vào catalog TRONG BỘ NHỚ (không lưu vào lịch sử quét) để tìm, gom nhóm như mọi món.
interface RefFile { categories?: Record<string, string>; items?: Array<{ name: string; url: string; category: string; status?: string; vi?: string; install?: string }>; paidParts?: Record<string, string> }
var paidParts: Record<string, string> = {}; // var: withRefs chạy ngay lúc nạp catalog, trước dòng này
function withRefs(c: Catalog): Catalog {
  const f = join(atlasHome(), 'references.json');
  let r: RefFile = {};
  try { if (existsSync(f)) r = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { c.warnings = [...(c.warnings ?? []), `references.json lỗi: ${(e as Error).message}`]; }
  paidParts = r.paidParts ?? {};
  const refs: Occurrence[] = (r.items ?? []).map((x) => {
    const on = /đã cài/.test(x.status ?? '') ? 'yes' : 'no';
    return {
      id: 'ref' + Buffer.from(x.url + x.name).toString('base64url').slice(-13), kind: 'reference', name: x.name, key: `reference:${x.name}`, invocation: x.name,
      description: x.vi, whenToUse: `${x.name} — ${r.categories?.[x.category] ?? x.category} — ${x.url.replace(/^https?:\/\/(www\.)?/, '')}`, scope: 'user', path: x.url, origin: x.url, contentHash: String(x.vi?.length ?? 0),
      meta: { category: x.category, categoryLabel: r.categories?.[x.category] ?? x.category, refStatus: x.status, install: x.install, url: x.url },
      status: { installed: on, enabled: on, listing: 'unknown', effective: on, evidence: {} }, warnings: [],
    } as unknown as Occurrence;
  });
  return { ...c, occurrences: [...c.occurrences.filter((o) => o.kind !== 'reference'), ...refs] };
}
function buildSearcher() {
  const s = new Searcher(cat, join(atlasHome(), 'vectors.json'), aiText);
  if (embeddingsAvailable()) s.index();
  return s;
}

/** Câu đầu của bản tóm tắt tiếng Việt đã có sẵn (cache) — để danh sách đọc một dòng là hiểu. */
const viLine = (s?: string) => { if (!s) return undefined; const m = s.match(/^.+?[.!?](?=\s|$)/); return (m ? m[0] : s).slice(0, 180); };

/** Bản gọn cho danh sách (không kéo cả meta). */
const slim = (o: Occurrence) => ({
  id: o.id, kind: o.kind, name: o.name, invocation: o.invocation ?? o.name, description: o.description?.slice(0, 260),
  scope: o.scope, pluginId: o.pluginId, projectRoot: o.projectRoot, origin: o.pluginId ? undefined : o.origin, status: { enabled: o.status.enabled, effective: o.status.effective, listing: o.status.listing },
  usage: o.usage ? { typed: o.usage.typed, auto: o.usage.auto, lifetime: o.usage.lifetime, lastUsed: o.usage.lastUsed, verdict: o.usage.verdict, weekly: o.usage.weekly } : undefined,
  tokens: o.tokens, warnings: o.warnings.length, override: o.meta.skillOverride as string | undefined, purpose: purposeOf?.get(o.key), stage: stageOf?.get(o.key), version: o.version, hasKnowledge: !!knowledge.get(o), vi: o.kind === 'reference' ? o.description : viLine(knowledge.get(o)?.summary), paid: paidParts[(o.invocation ?? o.name).replace(/^\//, '')],
  ref: o.kind === 'reference' ? { category: o.meta.category, label: o.meta.categoryLabel, status: o.meta.refStatus, install: o.meta.install, url: o.meta.url } : undefined,
});

/** Đọc nội dung gốc — chỉ những file thuộc catalog (không có đường đọc file tuỳ ý). */
function bodyOf(o: Occurrence): string | undefined {
  const f = o.kind === 'skill' ? join(o.path, 'SKILL.md') : o.kind === 'plugin' ? join(o.path, '.claude-plugin', 'plugin.json') : o.path;
  if (!existsSync(f) || o.kind === 'mcp' || o.kind === 'hook') return undefined;
  try { return readFileSync(f, 'utf8').slice(0, 60000); } catch { return undefined; }
}

const app = new Hono();

app.use('*', async (c, next) => {
  await next();
  c.header('X-Frame-Options', 'DENY');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'");
});
// Mọi /api đều cần token (chặn trang web lạ gọi vào localhost).
app.use('/api/*', async (c, next) => {
  if (c.req.header('x-atlas-token') !== TOKEN) return c.json({ error: 'token sai' }, 401);
  await next();
});

app.get('/api/catalog', (c) => c.json({
  scannedAt: cat.scannedAt, claudeVersion: cat.claudeVersion, listing: cat.listing, warnings: cat.warnings,
  items: cat.occurrences.map(slim),
  rels: cat.relationships.filter((r) => r.type !== 'contains').map((r) => ({ from: r.from, to: r.to, type: r.type })),
  contains: cat.relationships.filter((r) => r.type === 'contains').map((r) => [r.from, r.to]),
  diff: store.lastDiff(), embeddings: !!searcher.vecs, pins: [...pins], hookCommand: `node ${JSON.stringify(join(dirname(fileURLToPath(import.meta.url)), '../../../hook/atlas-suggest.mjs'))}`,
  projects: [...new Set(cat.occurrences.map((o) => o.projectRoot).filter((p): p is string => !!p && p.startsWith('/')))].sort(),
  hookOn: (cat.occurrences.some((o) => o.kind === 'hook' && String(o.meta.target ?? '').includes('atlas-suggest'))), purposes: PURPOSES.map(({ id, label }) => ({ id, label })), stages: STAGES.map(({ id, label }) => ({ id, label })),
}));

app.get('/api/item/:id', (c) => {
  const o = cat.occurrences.find((x) => x.id === c.req.param('id'));
  if (!o) return c.json({ error: 'không thấy' }, 404);
  const body = bodyOf(o);
  const rel = cat.relationships.filter((r) => r.from === o.id || r.to === o.id);
  const ref = (id: string) => { const x = cat.occurrences.find((y) => y.id === id); return x ? slim(x) : { id }; };
  return c.json({
    item: o, body,
    knowledge: knowledge.get(o),
    security: body ? securityScan(body) : undefined,
    lint: o.kind === 'skill' || o.kind === 'agent' || o.kind === 'command' ? describeLint(o) : [],
    relations: rel.map((r) => ({ type: r.type, dir: r.from === o.id ? 'out' : 'in', other: ref(r.from === o.id ? r.to : r.from) })),
    files: o.files?.map((f) => ({ path: f })) ?? [],
  });
});

app.get('/api/find', async (c) => {
  const q = c.req.query('q') ?? '';
  const kind = c.req.query('kind');
  if (!q.trim()) return c.json([]);
  const qv = await queryVector(q);
  const hits = searcher.find(q, { k: Number(c.req.query('k') ?? 20), pinned: pins, kinds: kind ? (kind === 'skill' ? ['skill', 'command'] : [kind]) : undefined }, qv);
  return c.json(hits.map((h) => ({ ...slim(h.item), sim: h.sim, why: h.why, alsoAt: h.alsoAt.length })));
});

// Cho hook: chỉ trả món THẬT SỰ gần (ngưỡng cao), tối đa 3, bỏ món đang tắt — im lặng là kết quả bình thường.
app.get('/api/suggest', async (c) => {
  const q = c.req.query('q') ?? '';
  if (q.trim().length < 12) return c.json([]);
  const qv = await queryVector(q);
  const hits = searcher.find(q, { k: 6, pinned: pins, mode: 'embed', minSim: 0.5 }, qv)
    .filter((h) => h.item.status.enabled !== 'no' && (h.item.kind === 'skill' || h.item.kind === 'command' || h.item.kind === 'agent')).slice(0, 3);
  return c.json(hits.map((h) => ({ invocation: h.item.invocation, kind: h.item.kind, description: h.item.description, summary: knowledge.get(h.item)?.summary })));
});

// AI ghép quy trình: chỉ được chọn trong các món tìm thấy (không bịa món chưa cài).
app.get('/api/recommend', async (c) => {
  const q = c.req.query('q') ?? '';
  if (!q.trim()) return c.json({ steps: [] });
  const qv = await queryVector(q);
  const hits = searcher.find(q, { k: 10, pinned: pins }, qv).filter((h) => h.item.kind !== 'hook' && h.item.kind !== 'plugin');
  try { return c.json(await recommendWorkflow(q, hits.map((h) => ({ invocation: h.item.invocation ?? h.item.name, kind: h.item.kind, id: h.item.id, text: knowledge.get(h.item)?.summary ?? h.item.description ?? '' })))); }
  catch (e) { return c.json({ error: (e as Error).message }, 500); }
});

app.post('/api/enrich/:id', async (c) => {
  const o = cat.occurrences.find((x) => x.id === c.req.param('id'));
  if (!o) return c.json({ error: 'không thấy' }, 404);
  try { return c.json(await knowledge.enrich(o, cat)); }
  catch (e) { return c.json({ error: (e as Error).message }, 500); }
});

// Mở file trong Finder — chỉ đường dẫn của món có trong catalog (không có đường mở file tuỳ ý).
app.post('/api/open/:id', (c) => {
  const o = cat.occurrences.find((x) => x.id === c.req.param('id'));
  if (!o || !o.path.startsWith('/') || !existsSync(o.path)) return c.json({ error: 'không có file để mở' }, 404);
  exec(`open -R ${JSON.stringify(o.realPath && existsSync(o.realPath) ? o.realPath : o.path)}`);
  return c.json({ ok: true });
});

app.post('/api/pin/:id', (c) => {
  const id = c.req.param('id');
  if (!cat.occurrences.some((o) => o.id === id)) return c.json({ error: 'không thấy' }, 404);
  pins.has(id) ? pins.delete(id) : pins.add(id);
  writeFileSync(PINS, JSON.stringify([...pins]));
  return c.json({ pinned: pins.has(id), pins: [...pins] });
});

// ── Dọn tủ có nút bấm: xem trước → áp dụng → hoàn tác. Chỉ chạy khi người dùng bấm.
const plans = new Map<string, Plan>();
app.post('/api/plan', async (c) => {
  const { ops } = await c.req.json<{ ops: Op[] }>();
  try {
    const p = makePlan(ops);
    plans.set(p.id, p);
    return c.json({ id: p.id, ops: p.ops, warnings: p.warnings, cli: p.cli.map((x) => x.join(' ')), files: p.files.map((f) => ({ file: f.file.replace(/^\/Users\/[^/]+/, '~'), diff: f.diff })) });
  } catch (e) { return c.json({ error: (e as Error).message }, 400); }
});
app.post('/api/apply/:id', (c) => {
  const p = plans.get(c.req.param('id'));
  if (!p) return c.json({ error: 'kế hoạch hết hạn — xem trước lại' }, 404);
  try {
    const r = applyPlan(p);
    plans.delete(p.id);
    cat = rescan(p.cli.length > 0);
    searcher = buildSearcher();
    return c.json(r);
  } catch (e) { return c.json({ error: (e as Error).message }, 409); }
});
app.get('/api/journal', (c) => c.json(readJournal()));
app.post('/api/undo/:id', (c) => {
  try {
    const r = undoJournal(c.req.param('id'));
    cat = rescan(true);
    searcher = buildSearcher();
    return c.json(r);
  } catch (e) { return c.json({ error: (e as Error).message }, 409); }
});

app.post('/api/scan', (c) => {
  cat = rescan(true);
  searcher = buildSearcher();
  purposeOf = searcher.classify(PURPOSES);
  stageOf = searcher.classify(STAGES, 0);
  return c.json({ ok: true, n: cat.occurrences.length, diff: store.lastDiff() });
});

// ─────────────── CHAT: ô chat web ⇄ phiên Claude Code "atlas" (khuôn Mochi HQ) ───────────────
// Server KHÔNG gọi vào CLI: mod trong phiên tự long-poll /bridge/poll lấy tin, báo ngược qua /bridge/event.
// Cầu nối có mã khoá RIÊNG, bền qua các lần khởi động (mod đọc file một lần): ~/.claude-atlas/bridge-token.
const BRIDGE_FILE = join(atlasHome(), 'bridge-token');
const BRIDGE = existsSync(BRIDGE_FILE) ? readFileSync(BRIDGE_FILE, 'utf8').trim() : (() => { const t = randomBytes(16).toString('hex'); writeFileSync(BRIDGE_FILE, t, { mode: 0o600 }); return t; })();
type ChatMsg = { n: number; role: 'me' | 'terminal' | 'claude' | 'sys'; text: string; at: string; id?: string; delivered?: boolean };
const chat = { log: [] as ChatMsg[], queue: [] as Array<{ type: 'ask' | 'interrupt'; id?: string; text?: string }>, waiter: undefined as undefined | (() => void), lastPoll: 0, busy: false, n: 0 };
const pushLog = (m: Omit<ChatMsg, 'n' | 'at'>) => { const x = { ...m, n: ++chat.n, at: new Date().toISOString() }; chat.log.push(x); if (chat.log.length > 400) chat.log.shift(); return x; };
const wake = () => { const w = chat.waiter; chat.waiter = undefined; w?.(); };
const bridgeOk = (c: { req: { header: (k: string) => string | undefined } }) => c.req.header('authorization') === `Bearer ${BRIDGE}`;

app.post('/bridge/poll', async (c) => {
  if (!bridgeOk(c)) return c.json({ error: 'bridge token sai' }, 401);
  chat.lastPoll = Date.now();
  if (!chat.queue.length) await new Promise<void>((res) => { chat.waiter = res; setTimeout(res, 25_000); });
  chat.lastPoll = Date.now();
  return c.json(chat.queue.shift() ?? { type: 'none' });
});
app.post('/bridge/event', async (c) => {
  if (!bridgeOk(c)) return c.json({ error: 'bridge token sai' }, 401);
  const e = await c.req.json<{ type: string; id?: string; text?: string }>();
  if (e.type === 'busy') chat.busy = true;
  else if (e.type === 'idle') chat.busy = false;
  else if (e.type === 'reply') { chat.busy = false; pushLog({ role: 'claude', text: e.text ?? '' }); }
  else if (e.type === 'user' && e.text) pushLog({ role: 'terminal', text: e.text });
  else if (e.type === 'delivered') { const m = chat.log.find((x) => x.id === e.id); if (m) m.delivered = true; }
  return c.json({ ok: true });
});
const connected = () => Date.now() - chat.lastPoll < 32_000;
app.get('/api/chat', (c) => {
  const since = Number(c.req.query('since') ?? 0);
  return c.json({ items: chat.log.filter((m) => m.n > since), connected: connected(), busy: chat.busy, queued: chat.queue.filter((q) => q.type === 'ask').length });
});
app.post('/api/chat/send', async (c) => {
  const { text } = await c.req.json<{ text: string }>();
  if (!text?.trim()) return c.json({ error: 'trống' }, 400);
  const id = randomBytes(6).toString('hex');
  pushLog({ role: 'me', text: text.trim(), id });
  chat.queue.push({ type: 'ask', id, text: text.trim() });
  wake();
  return c.json({ ok: true, id, connected: connected() });
});
app.post('/api/chat/stop', (c) => { chat.queue = chat.queue.filter((q) => q.type !== 'ask'); chat.queue.push({ type: 'interrupt' }); wake(); return c.json({ ok: true }); });
app.post('/api/chat/start', async (c) => {
  const script = join(dirname(fileURLToPath(import.meta.url)), '../../../bin/atlas-chat-session.sh');
  const out = await new Promise<string>((res) => exec(`bash ${JSON.stringify(script)}`, { timeout: 180_000, env: { ...process.env, ATLAS_PORT: String(PORT) } }, (_e, so, se) => res((so || se || '').trim().split('\n').pop() ?? '')));
  try { const j = JSON.parse(out); if (j.ok) pushLog({ role: 'sys', text: j.step === 'exists' ? 'Phiên Atlas đã mở sẵn.' : 'Đã mở phiên Atlas trong herdr — chờ vài giây cho nó nối.' }); return c.json(j); }
  catch { return c.json({ ok: false, error: out || 'script không trả gì' }); }
});

// Giao diện: chèn token vào index.html (chỉ trang của chính Atlas đọc được).
app.get('/', (c) => {
  const f = join(WEB, 'index.html');
  if (!existsSync(f)) return c.text('Chưa build giao diện: npm run build -w @atlas/web', 500);
  return c.html(readFileSync(f, 'utf8').replace('</head>', `<meta name="atlas-token" content="${TOKEN}"></head>`));
});
app.use('/*', serveStatic({ root: relative(process.cwd(), WEB) }));

serve({ fetch: app.fetch, port: PORT, hostname: '127.0.0.1' }, () => {
  const url = `http://127.0.0.1:${PORT}`;
  console.log(`🧭 Claude Atlas đang chạy: ${url}  (chỉ trên máy này · ${cat.occurrences.length} món)`);
  if (!process.argv.includes('--no-open')) exec(`open ${url}`);
});

function aiText(o: Occurrence) {
  const k = (globalThis as any).__atlasKS ??= new KnowledgeStore(join(atlasHome(), 'knowledge.json'));
  const x = k.get(o);
  return x ? `${x.summary} ${x.whenToUse.join('. ')}` : undefined;
}
