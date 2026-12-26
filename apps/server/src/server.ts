#!/usr/bin/env node
// Atlas server: API + giao diện web. CHỈ mở trên 127.0.0.1, có token cục bộ, CSP chặt (claude-dashboard · GPT §11).
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, existsSync, writeFileSync, mkdirSync, renameSync, lstatSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
import type { Catalog, Occurrence } from '@atlas/core';
import { scan } from '@atlas/scanner';
import { Store, atlasHome } from '@atlas/store';
import { Searcher, embeddingsAvailable, queryVector, taskOf, taskInfo, TASK_ORDER } from '@atlas/search';
import { spawn, spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { KnowledgeStore, securityScan, describeLint, recommendWorkflow, setAsker } from '@atlas/intel';
import { createConnection } from 'node:net';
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
// 26/12: một llama-server MỒ CÔI (cha đã chết, 17 giờ) giữ cổng 4748, /health trả 200 nhưng /embedding treo ⇒ server mới không
// bật được model riêng, mọi lần tìm chờ hết 4 s timeout rồi mới nạp model nguội (4,7 s/lần). Khởi động: thử nhúng thật một câu;
// treo ⇒ tắt đúng tiến trình llama-server đang giữ cổng, rồi bật cái mới.
async function warmOk(url: string) {
  try { const r = await fetch(`${url}/embedding`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"content":["ok"]}', signal: AbortSignal.timeout(3000) }); return r.ok; } catch { return false; }
}
let reuseWarm = false;
if (existsSync(MODEL) && !process.env.ATLAS_EMBED_URL) {
  const holders = spawnSync('lsof', ['-t', `-iTCP:${EMBED_PORT}`, '-sTCP:LISTEN'], { encoding: 'utf8' }).stdout.trim().split('\n').filter(Boolean);
  if (holders.length) {
    if (await warmOk(`http://127.0.0.1:${EMBED_PORT}`)) reuseWarm = true;
    else for (const pid of holders) {
      const cmd = spawnSync('ps', ['-o', 'command=', '-p', pid], { encoding: 'utf8' }).stdout;
      if (/llama-server/.test(cmd)) { try { process.kill(Number(pid)); console.log(`🧹 tắt llama-server treo (pid ${pid}) đang giữ cổng ${EMBED_PORT}`); } catch {} }
    }
    if (!reuseWarm) await new Promise((r) => setTimeout(r, 800));
  }
}
if (reuseWarm) process.env.ATLAS_EMBED_URL = `http://127.0.0.1:${EMBED_PORT}`;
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
// var KHÔNG khởi tạo: withRefs gán nó lúc nạp catalog, TRƯỚC dòng này. Có "= {}" thì dòng này chạy sau và xoá trắng
// ⇒ 💰 chưa bao giờ hiện từ 25/12 tới 26/12 (phiên atlas "quên" blender-car-film vì không có dữ liệu).
var paidParts: Record<string, string> | undefined;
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
  tokens: o.tokens, warnings: o.warnings.length, override: o.meta.skillOverride as string | undefined, purpose: purposeOf?.get(o.key), stage: stageOf?.get(o.key), version: o.version, hasKnowledge: !!knowledge.get(o), vi: o.kind === 'reference' ? o.description : viLine(knowledge.get(o)?.summary), paid: paidParts?.[(o.invocation ?? o.name).replace(/^\//, '')],
  task: taskOf(o.invocation ?? o.name, o.description ?? ''),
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
  return c.json(hits.map((h) => ({ ...slim(h.item), sim: h.sim, rel: h.rel, why: h.why, alsoAt: h.alsoAt.length })));
});

// LIỆT KÊ ĐỦ: mọi món có chữ q trong tên/bộ/mô tả, gom theo VIỆC. Không top-k — đây là câu trả lời cho "toàn bộ X".
app.get('/api/list', (c) => {
  const q = c.req.query('q') ?? '';
  const kind = c.req.query('kind');
  if (!q.trim()) return c.json({ total: 0, groups: [] });
  const rows = searcher.list(q, { kinds: kind ? (kind === 'skill' ? ['skill', 'command'] : [kind]) : undefined });
  const groups = TASK_ORDER.map((id) => ({ ...taskInfo(id), items: rows.filter((r) => r.task === id).map((r) => ({ ...slim(r.item), inName: r.inName })) })).filter((g) => g.items.length);
  return c.json({ total: rows.length, inName: rows.filter((r) => r.inName).length, groups });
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

// ─────────────── CHAT: ô chat web ⇄ phiên Claude Code "atlas" (khuôn plannotator Inbox 0.29.36, đọc 25/12) ───────────────
// Server KHÔNG gọi vào CLI. Mod trong phiên tự long-poll /bridge/poll (gửi id phiên của nó), nhận tin CHỈ của phiên đó;
// tin nằm chờ tới khi mod báo `delivered` (trao rồi 60 s chưa báo ⇒ trao lại); Claude từ chối (`dropped`) ⇒ giữ, chờ anh.
// Route của mod: Host loopback đúng cổng + KHÔNG Origin + Bearer so an toàn thời gian (như /api/inbox/bridge/*).
// Lịch sử ghi xuống ~/.claude-atlas/chat.json ⇒ khởi động lại không mất.
const BRIDGE_FILE = join(atlasHome(), 'bridge-token');
const BRIDGE = existsSync(BRIDGE_FILE) ? readFileSync(BRIDGE_FILE, 'utf8').trim() : (() => { const t = randomBytes(16).toString('hex'); writeFileSync(BRIDGE_FILE, t, { mode: 0o600 }); return t; })();
const SERVER_SESSION = randomBytes(8).toString('hex');
writeFileSync(join(atlasHome(), 'server.json'), JSON.stringify({ port: PORT, serverSession: SERVER_SESSION, pid: process.pid }), { mode: 0o600 });
type ChatStatus = 'waiting' | 'lent' | 'delivered' | 'held';
type HerdrPlace = { pane: string; workspace?: string; tab?: string; socket?: string };
type SessionRec = { lastPoll: number; polling: number; busy: boolean; cwd?: string; place?: HerdrPlace; startedAt: number };
type TaskRec = { id: string; text: string; to?: string; status: ChatStatus; lentAt?: number; at: number };
const TARGET_FILE = join(atlasHome(), 'chat-target.json');
const chosenSession = () => { try { return JSON.parse(readFileSync(TARGET_FILE, 'utf8')).session as string; } catch { return undefined; } };
type ChatMsg = { n: number; role: 'me' | 'terminal' | 'claude' | 'sys'; text: string; at: string; id?: string; to?: string; status?: ChatStatus; lentAt?: number; heldReason?: string };
const CHAT_FILE = join(atlasHome(), 'chat.json');
const chat = (() => {
  let log: ChatMsg[] = [];
  try { if (existsSync(CHAT_FILE)) log = JSON.parse(readFileSync(CHAT_FILE, 'utf8')).log ?? []; } catch { /* hỏng thì bắt đầu lại */ }
  return { log, n: log.reduce((m, x) => Math.max(m, x.n), 0), rev: 0, sessions: new Map<string, SessionRec>(), tasks: [] as TaskRec[], taskWait: new Map<string, { resolve: (t: string) => void; reject: (e: Error) => void }>(), waiters: new Set<() => void>(), commands: new Map<string, Array<{ type: 'interrupt' | 'unhold' }>>() };
})();
const saveChat = () => { chat.rev++; try { writeFileSync(CHAT_FILE + '.tmp', JSON.stringify({ log: chat.log.slice(-400) }), { mode: 0o600 }); renameSync(CHAT_FILE + '.tmp', CHAT_FILE); } catch { /* đĩa lỗi: vẫn chạy trong bộ nhớ */ } };
const pushLog = (m: Omit<ChatMsg, 'n' | 'at'>) => { const x = { ...m, n: ++chat.n, at: new Date().toISOString() }; chat.log.push(x); if (chat.log.length > 400) chat.log.shift(); saveChat(); return x; };
const wakeAll = () => { const w = [...chat.waiters]; chat.waiters.clear(); w.forEach((f) => f()); };
const isLive = (sid: string) => { const x = chat.sessions.get(sid); return !!x && (x.polling > 0 || Date.now() - x.lastPoll < 30_000); };
const launchedSession = () => { try { return JSON.parse(readFileSync(join(atlasHome(), 'chat-session.json'), 'utf8')).session as string; } catch { return undefined; } };
/** Phiên nhận tin mới: phiên đang sống hỏi gần nhất; không có thì phiên Atlas đã mở; không nữa thì để trống (phiên đầu tiên hỏi sẽ nhận). */
const recentLive = () => [...chat.sessions.entries()].filter(([sid]) => isLive(sid)).sort((a, b) => b[1].startedAt - a[1].startedAt)[0]?.[0];
/** Phiên ô chat nói chuyện: phiên anh CHỌN trên web (kể cả phiên đang làm việc với anh) → phiên Atlas đã mở → phiên sống mới nhất. */
const targetSession = () => { const c = chosenSession(); if (c && isLive(c)) return c; const l = launchedSession(); if (l && isLive(l)) return l; return c ?? l ?? recentLive(); };
/** Việc nền (tóm tắt, gợi ý quy trình) ưu tiên phiên Atlas riêng, để không chen vào cuộc trò chuyện đang dở. */
const taskSession = () => { const l = launchedSession(); return l && isLive(l) ? l : targetSession(); };
/** Hỏi herdr qua socket đúng kiểu plannotator (pane.get, 3 s, chỉ socket của user này). */
const require_lstat = (p: string) => lstatSync(p);
const herdrPane = (pl: HerdrPlace): Promise<Record<string, unknown> | null> => new Promise((res) => {
  const path = pl.socket ?? join(homedir(), '.config', 'herdr', 'herdr.sock');
  try { const st = require_lstat(path); if (!st || st.uid !== process.getuid?.()) return res(null); } catch { return res(null); }
  let buf = ''; let done = false; const end = (v: Record<string, unknown> | null) => { if (done) return; done = true; clearTimeout(t); sock.destroy(); res(v); };
  const t = setTimeout(() => end(null), 3000);
  const sock = createConnection({ path });
  sock.on('connect', () => sock.write(JSON.stringify({ id: 'claude-atlas', method: 'pane.get', params: { pane_id: pl.pane } }) + '\n'));
  sock.on('data', (d) => { buf += d.toString('utf8'); const i = buf.indexOf('\n'); if (i < 0) return; try { end(((JSON.parse(buf.slice(0, i)) as { result?: { pane?: Record<string, unknown> } }).result?.pane) ?? null); } catch { end(null); } });
  sock.on('error', () => end(null)); sock.on('close', () => end(null));
});
/** Tin chờ của phiên `sid`: đang chờ · đang giữ (mod tự quyết khi nào đưa) · trao rồi mà 60 s chưa báo. */
const pendingTasks = (sid: string) => chat.tasks.filter((t) => t.to === sid && (t.status === 'waiting' || (t.status === 'lent' && Date.now() - (t.lentAt ?? 0) > 120_000)));
const pendingFor = (sid: string) => chat.log.filter((m) => m.role === 'me' && (m.to === sid || !m.to) && (m.status === 'waiting' || m.status === 'held' || (m.status === 'lent' && Date.now() - (m.lentAt ?? 0) > 60_000)));
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);
const bridgeGuard = (c: { req: { header: (k: string) => string | undefined } }): { code: number; error: string } | null => {
  const host = c.req.header('host') ?? '';
  const [h, p] = host.startsWith('[') ? [host.slice(0, host.indexOf(']') + 1), host.split(']:')[1]] : host.split(':');
  if (!LOOPBACK.has(h) || Number(p) !== PORT) return { code: 403, error: 'forbidden_host' };
  if (c.req.header('origin') !== undefined) return { code: 403, error: 'origin_not_allowed' };
  const m = /^Bearer\s+(\S+)$/i.exec((c.req.header('authorization') ?? '').trim());
  const a = Buffer.from(m?.[1] ?? ''), b = Buffer.from(BRIDGE);
  if (!m || a.length !== b.length || !timingSafeEqual(a, b)) return { code: 401, error: 'unauthorized' };
  return null;
};

app.get('/bridge/health', (c) => { const g = bridgeGuard(c); return g ? c.json({ error: g.error }, g.code as 401) : c.json({ serverSession: SERVER_SESSION, app: 'claude-atlas' }); });
app.post('/bridge/poll', async (c) => {
  const g = bridgeGuard(c); if (g) return c.json({ error: g.error }, g.code as 401);
  type PollBody = { session?: string; busy?: boolean; waitMs?: number; cwd?: string; place?: HerdrPlace };
  const body = await c.req.json<PollBody>().catch(() => ({} as PollBody));
  const sid = String(body.session ?? '');
  if (!/^[A-Za-z0-9-]{8,80}$/.test(sid)) return c.json({ error: 'session_invalid' }, 422);
  const st = chat.sessions.get(sid) ?? { lastPoll: 0, polling: 0, busy: false, startedAt: Date.now() };
  st.lastPoll = Date.now(); st.polling++; if (typeof body.busy === 'boolean') st.busy = body.busy;
  if (typeof body.cwd === 'string') st.cwd = body.cwd.slice(0, 400);
  if (body.place && typeof body.place.pane === 'string' && /^[A-Za-z0-9][A-Za-z0-9:_.-]{0,79}$/.test(body.place.pane)) st.place = { pane: body.place.pane, workspace: body.place.workspace, tab: body.place.tab, socket: body.place.socket };
  chat.sessions.set(sid, st);
  try {
    const linked = () => targetSession() === sid;
    const take = () => (linked() ? pendingFor(sid) : []);
    if (!take().length && !pendingTasks(sid).length && !(chat.commands.get(sid)?.length)) {
      await new Promise<void>((res) => { const done = () => { chat.waiters.delete(done); res(); }; chat.waiters.add(done); setTimeout(done, Math.min(Math.max(Number(body.waitMs) || 20_000, 1_000), 25_000)); });
    }
    const items = take();
    for (const m of items) { if (m.status !== 'held') { m.status = 'lent'; m.lentAt = Date.now(); } m.to = sid; }
    if (items.length) saveChat();
    const tasks = pendingTasks(sid); for (const t of tasks) { t.status = 'lent'; t.lentAt = Date.now(); }
    const cmds = chat.commands.get(sid) ?? []; chat.commands.delete(sid);
    return c.json({ linked: linked(), commands: [...cmds, ...items.map((m) => ({ type: 'ask', id: m.id, text: m.text, held: m.status === 'held' })), ...tasks.map((t) => ({ type: 'task', id: t.id, text: t.text }))] });
  } finally { st.polling--; st.lastPoll = Date.now(); }
});
app.post('/bridge/event', async (c) => {
  const g = bridgeGuard(c); if (g) return c.json({ error: g.error }, g.code as 401);
  const e = await c.req.json<{ session?: string; type: string; id?: string; text?: string; reason?: string; busy?: boolean; task?: string }>();
  const sid = String(e.session ?? '');
  const st = chat.sessions.get(sid);
  if (e.type === 'state' && st) { st.busy = !!e.busy; chat.rev++; }
  else if (e.type === 'reply' && e.task) {
    if (st) st.busy = false;
    const t = chat.tasks.find((x) => x.id === e.task); if (t) t.status = 'delivered';
    chat.taskWait.get(e.task)?.resolve(e.text ?? ''); chat.taskWait.delete(e.task);
    chat.tasks = chat.tasks.filter((x) => x.status !== 'delivered' || Date.now() - x.at < 600_000);
  }
  else if (e.type === 'task-dropped' && e.task) { const t = chat.tasks.find((x) => x.id === e.task); if (t) t.status = 'waiting'; }
  else if (e.type === 'reply') { if (st) st.busy = false; if (targetSession() === sid) pushLog({ role: 'claude', text: e.text ?? '' }); }
  else if (e.type === 'user' && e.text && targetSession() === sid) pushLog({ role: 'terminal', text: e.text });
  else if (e.type === 'delivered' || e.type === 'dropped') {
    const m = chat.log.find((x) => x.id === e.id && x.role === 'me');
    if (!m) return c.json({ error: 'unknown_id' }, 404);
    if (m.to && m.to !== sid) return c.json({ error: 'not_yours' }, 422);
    if (e.type === 'delivered') { m.status = 'delivered'; m.heldReason = undefined; } else if (m.status !== 'delivered') { m.status = 'held'; m.heldReason = e.reason; }
    saveChat();
  }
  return c.json({ ok: true });
});
const anyLive = () => [...chat.sessions.keys()].some(isLive);
app.get('/api/chat', (c) => {
  const since = Number(c.req.query('since') ?? 0);
  const t = targetSession();
  return c.json({ items: chat.log.filter((m) => m.n > since), all: since === 0, statuses: chat.log.filter((m) => m.role === 'me').slice(-60).map((m) => ({ n: m.n, status: m.status, heldReason: m.heldReason })), connected: anyLive(), busy: !!(t && isLive(t) && chat.sessions.get(t)?.busy), session: t && isLive(t) ? t : null });
});
app.get('/api/chat/sessions', async (c) => {
  const t = targetSession(); const launched = launchedSession();
  const live = [...chat.sessions.entries()].filter(([sid]) => isLive(sid));
  const out = await Promise.all(live.map(async ([sid, x]) => {
    const pane = x.place ? await herdrPane(x.place) : null;
    return { session: sid, cwd: x.cwd, busy: x.busy, pane: x.place?.pane, workspace: x.place?.workspace, title: (pane?.terminal_title_stripped as string | undefined) ?? undefined,
      status: (pane?.agent_status as string | undefined) ?? (x.busy ? 'working' : 'idle'), focused: pane?.focused === true, atlas: sid === launched, target: sid === t };
  }));
  return c.json({ sessions: out.sort((a, b) => Number(b.target) - Number(a.target) || Number(b.atlas) - Number(a.atlas)), target: t ?? null });
});
app.post('/api/chat/target', async (c) => {
  const { session } = await c.req.json<{ session: string }>();
  if (!chat.sessions.has(session)) return c.json({ error: 'không thấy phiên' }, 404);
  writeFileSync(TARGET_FILE, JSON.stringify({ session, at: Date.now() }), { mode: 0o600 });
  for (const m of chat.log) if (m.role === 'me' && (m.status === 'waiting' || m.status === 'held')) m.to = session;
  saveChat(); pushLog({ role: 'sys', text: 'Đã nối ô chat với phiên khác.' }); wakeAll();
  return c.json({ ok: true });
});
// Việc cần AI của Atlas (tóm tắt, gợi ý quy trình): NHỜ phiên Claude trong herdr, không claude -p.
setAsker((prompt, timeoutMs) => new Promise<string>((resolve, reject) => {
  const to = taskSession();
  if (!to || !isLive(to)) return reject(new Error('Chưa có phiên Claude nào nối với Atlas. Bấm "Mở phiên Atlas" trong trang Chat.'));
  const id = 't' + randomBytes(6).toString('hex');
  chat.tasks.push({ id, text: prompt, to, status: 'waiting', at: Date.now() });
  const timer = setTimeout(() => { chat.taskWait.delete(id); reject(new Error('Phiên Claude chưa trả lời kịp (hết giờ).')); }, timeoutMs);
  chat.taskWait.set(id, { resolve: (t) => { clearTimeout(timer); resolve(t); }, reject });
  wakeAll();
}));
// Tóm tắt tiếng Việt HÀNG LOẠT cho món chưa có — nhờ phiên Claude trong herdr, từng món một (không claude -p).
const bulk = { running: false, done: 0, failed: 0, total: 0, current: '' as string, error: '' as string };
const missingVi = () => cat.occurrences.filter((o) => ['skill', 'command', 'agent', 'mcp'].includes(o.kind) && !knowledge.get(o));
app.get('/api/enrich-missing', (c) => c.json({ ...bulk, missing: missingVi().length }));
app.post('/api/enrich-missing', (c) => {
  if (bulk.running) return c.json(bulk);
  const list = missingVi();
  Object.assign(bulk, { running: true, done: 0, failed: 0, total: list.length, current: '', error: '' });
  void (async () => {
    for (const o of list) {
      if (!bulk.running) break;
      bulk.current = o.invocation ?? o.name;
      try { await knowledge.enrich(o, cat); bulk.done++; } catch (e) { bulk.failed++; bulk.error = (e as Error).message; if (/Chưa có phiên|Chưa nối/.test(bulk.error)) break; }
    }
    bulk.running = false; bulk.current = '';
    searcher = buildSearcher(); // nhúng lại bản tóm tắt mới để tìm bằng tiếng Việt trúng hơn
  })();
  return c.json(bulk);
});
app.delete('/api/enrich-missing', (c) => { bulk.running = false; return c.json(bulk); });
app.post('/api/chat/send', async (c) => {
  const { text } = await c.req.json<{ text: string }>();
  if (!text?.trim()) return c.json({ error: 'trống' }, 400);
  const id = randomBytes(6).toString('hex');
  pushLog({ role: 'me', text: text.trim(), id, to: targetSession(), status: 'waiting' });
  wakeAll();
  return c.json({ ok: true, id, connected: anyLive() });
});
app.post('/api/chat/retry', async (c) => {
  const { id } = await c.req.json<{ id: string }>();
  const m = chat.log.find((x) => x.id === id && x.role === 'me');
  if (!m || m.status === 'delivered') return c.json({ ok: false });
  m.status = 'waiting'; m.heldReason = undefined; m.to = targetSession(); saveChat();
  if (m.to) chat.commands.set(m.to, [...(chat.commands.get(m.to) ?? []), { type: 'unhold' }]);
  wakeAll();
  return c.json({ ok: true });
});
app.post('/api/chat/stop', (c) => {
  for (const sid of chat.sessions.keys()) if (isLive(sid)) chat.commands.set(sid, [...(chat.commands.get(sid) ?? []), { type: 'interrupt' }]);
  wakeAll();
  return c.json({ ok: true });
});
app.post('/api/chat/start', async (c) => {
  const script = join(dirname(fileURLToPath(import.meta.url)), '../../../bin/atlas-chat-session.sh');
  const out = await new Promise<string>((res) => exec(`bash ${JSON.stringify(script)}`, { timeout: 180_000, env: { ...process.env, ATLAS_PORT: String(PORT) } }, (_e, so, se) => res((so || se || '').trim().split('\n').pop() ?? '')));
  try { const j = JSON.parse(out); if (j.ok) pushLog({ role: 'sys', text: j.step === 'exists' ? 'Phiên Atlas đã mở sẵn.' : 'Đã mở phiên Atlas trong herdr. Chờ vài giây để nó nối.' }); return c.json(j); }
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
