import type { Engine, Register } from 'claude-code'

// Cầu nối chat Claude Atlas — chép CƠ CHẾ của plannotator Inbox 0.29.36 (apps/hook/hooks/mod/inbox.ts, đọc 25/12/2026):
//  • long-poll POST /bridge/poll mang id phiên ($.session.id()); chỉ nhận tin của CHÍNH phiên này
//  • không chồng poll (`!polling && now >= retryAt`); xin giữ 20 s (< 25 s server < 30 s của $.http.fetch);
//    hỏng thì lùi 5 s → nhân đôi → tối đa 60 s, không bao giờ bỏ
//  • đọc lại ~/.claude-atlas/server.json + bridge-token MỖI lần; kiểm /bridge/health đúng serverSession
//    (cổng 4747 có thể là Mochi HQ: không đúng thì không gửi gì)
//  • chỉ đưa tin khi phiên RẢNH ≥ 2 nhịp (lời anh gõ ở terminal, /clear đi trước); prompt.submit không rút lại được
//  • {drop} (anh bấm Esc, giới hạn lượt…) ⇒ KHÔNG báo đã giao, báo `dropped`, giữ tin tới khi anh gõ ở phiên này
//    (hoặc bấm "Gửi lại" trên web ⇒ lệnh `unhold`)
//  • `delivered` báo lặp mỗi nhịp tới khi server nhận
const TICK_MS = 1_000
const POLL_WAIT_MS = 20_000
const RETRY = { first: 5_000, max: 60_000 }

type Ask = { id: string; text: string }
const st = {
  session: '' as string,
  polling: false,
  retryAt: 0,
  retryMs: RETRY.first,
  verified: '' as string, // serverSession đã kiểm qua /bridge/health
  pending: new Map<string, Ask>(),
  delivered: new Set<string>(),
  unacked: new Set<string>(),
  dropped: new Map<string, string>(), // id → lý do, chờ báo
  held: false,
  delivering: false,
  idleTicks: 0,
  runningTurn: undefined as string | undefined,
  silenceUntil: 0,
  linked: false, // anh đã chọn phiên này trên web ⇒ mới gửi lời trao đổi lên (phiên khác chỉ điểm danh)
  tasks: [] as Ask[], // việc nền Atlas nhờ (thay claude -p)
  currentTask: undefined as string | undefined,
  place: undefined as Record<string, string> | undefined,
  cwd: '',
}

async function conn($: Engine) {
  const home = await $.env.get('HOME')
  const server = JSON.parse(await $.fs.read(`${home}/.claude-atlas/server.json`)) as { port: number; serverSession: string }
  const token = (await $.fs.read(`${home}/.claude-atlas/bridge-token`)).trim()
  return { base: `http://127.0.0.1:${server.port}`, serverSession: server.serverSession, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } }
}

async function call($: Engine, path: string, body: Record<string, unknown>, timeoutMs = 5_000) {
  const c = await conn($)
  if (st.verified !== c.serverSession) {
    const h = await $.http.fetch(`${c.base}/bridge/health`, { method: 'GET', headers: c.headers, timeoutMs: 3_000 })
    if (!h.ok || (JSON.parse(h.text) as { serverSession?: string }).serverSession !== c.serverSession) throw new Error('not atlas')
    st.verified = c.serverSession
  }
  const r = await $.http.fetch(`${c.base}${path}`, { method: 'POST', headers: c.headers, body: JSON.stringify({ session: st.session, ...body }), timeoutMs })
  if (r.status === 401 || r.status === 403) st.verified = ''
  return r
}

async function report($: Engine, body: Record<string, unknown>) {
  try { return (await call($, '/bridge/event', body)).ok } catch { return false }
}

const busy = () => st.runningTurn !== undefined

async function poll($: Engine) {
  st.polling = true
  try {
    const r = await call($, '/bridge/poll', { busy: busy(), waitMs: POLL_WAIT_MS, cwd: st.cwd, place: st.place }, 30_000)
    if (!r.ok) throw new Error(`poll ${r.status}`)
    st.retryMs = RETRY.first
    const { commands, linked } = JSON.parse(r.text) as { linked?: boolean; commands: Array<{ type: string; id?: string; text?: string; held?: boolean }> }
    st.linked = linked === true
    for (const c of commands ?? []) {
      if (c.type === 'interrupt') await interrupt($)
      else if (c.type === 'unhold') st.held = false
      else if (c.type === 'ask' && c.id && c.text && !st.delivered.has(c.id)) st.pending.set(c.id, { id: c.id, text: c.text })
      else if (c.type === 'task' && c.id && c.text && !st.tasks.some((t) => t.id === c.id) && st.currentTask !== c.id) st.tasks.push({ id: c.id, text: c.text })
    }
    startDelivery($)
  } catch {
    st.retryAt = Date.now() + st.retryMs
    st.retryMs = Math.min(st.retryMs * 2, RETRY.max)
  } finally {
    st.polling = false
  }
}

function startDelivery($: Engine) {
  if (st.delivering || busy() || st.idleTicks < 2) return
  if (st.pending.size === 0 || st.held) {
    // Không có lời anh chờ: làm việc nền (mỗi việc một lượt riêng; câu trả lời cuối lượt là kết quả).
    const t = st.tasks[0]
    if (!t) return
    st.delivering = true
    void runTask($, t).finally(() => { st.delivering = false })
    return
  }
  st.delivering = true
  void deliver($).finally(() => { st.delivering = false })
}

async function deliver($: Engine) {
  const group = [...st.pending.values()] // cũ trước; nhiều tin chờ thì vào chung một lượt
  const text = group.length === 1
    ? `[Atlas] Anh nhắn từ ô chat web:\n\n${group[0].text}`
    : `[Atlas] Anh nhắn ${group.length} tin từ ô chat web:\n\n${group.map((g, i) => `${i + 1}. ${g.text}`).join('\n\n')}`
  let res: { drop?: string } | undefined
  try {
    res = (await $.prompt.submit({ text })) as { drop?: string }
  } catch (e) {
    res = { drop: e instanceof Error ? e.message : String(e) }
  }
  if (res?.drop) {
    // Claude Code không nhận: không gì đi vào. Giữ tin, chờ anh gõ ở phiên này (0.29.36: heldForInput).
    st.held = true
    for (const g of group) st.dropped.set(g.id, res.drop)
    return
  }
  for (const g of group) { st.pending.delete(g.id); st.delivered.add(g.id); st.unacked.add(g.id) }
}

async function runTask($: Engine, t: Ask) {
  st.currentTask = t.id
  let res: { drop?: string } | undefined
  try { res = (await $.prompt.submit({ text: `[Atlas · việc nền] Atlas (tủ đồ Claude Code) nhờ một việc. Làm đúng yêu cầu, chỉ trả kết quả, không dùng công cụ nào.\n\n${t.text}` })) as { drop?: string } }
  catch (e) { res = { drop: e instanceof Error ? e.message : String(e) } }
  st.tasks = st.tasks.filter((x) => x.id !== t.id)
  if (res?.drop) { st.currentTask = undefined; await report($, { type: 'task-dropped', task: t.id }) }
}

async function flushAcks($: Engine) {
  for (const id of [...st.unacked]) if (await report($, { type: 'delivered', id })) st.unacked.delete(id)
  for (const [id, reason] of [...st.dropped]) if (await report($, { type: 'dropped', id, reason })) st.dropped.delete(id)
}

async function interrupt($: Engine) {
  st.silenceUntil = Date.now() + 10_000
  const turnId = st.runningTurn
  if (turnId) { try { await $.turn.abort({ turnId }) } catch { /* lượt đã xong */ } }
}

async function tick($: Engine) {
  if (!st.session) {
    st.session = String(await $.session.id())
    // Chỗ phiên này ở trong herdr — tự khai như plannotator (inboxPlaceFromEnv): HERDR_ENV=1 + HERDR_PANE_ID, không phải tmux.
    const env = await $.env.get('HERDR_ENV')
    const pane = await $.env.get('HERDR_PANE_ID')
    const ws = await $.env.get('HERDR_WORKSPACE_ID')
    const tab = await $.env.get('HERDR_TAB_ID')
    const sock = await $.env.get('HERDR_SOCKET_PATH')
    const term = await $.env.get('TERM_PROGRAM')
    const pwd = await $.env.get('PWD')
    if (env === '1' && pane && term !== 'tmux') st.place = { pane, ...(ws ? { workspace: ws } : {}), ...(tab ? { tab } : {}), ...(sock ? { socket: sock } : {}) }
    st.cwd = pwd ?? ''
  }
  st.idleTicks = busy() ? 0 : st.idleTicks + 1
  await flushAcks($)
  if (!st.polling && Date.now() >= st.retryAt) void poll($)
  startDelivery($)
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    $.clock.every(TICK_MS, () => { void tick($) })
    $.ui.status('🧭 Atlas chat')
    return r
  })
  on('prompt.submit', ($, e, next) => {
    if (e.origin.kind === 'task-notification' && Date.now() < st.silenceUntil) return { drop: 'Atlas: anh đã bấm Dừng.' }
    if (e.origin.kind === 'composer' && !e.isMeta) {
      st.held = false // anh đã gõ ở phiên: tin bị giữ được đi ở lúc rảnh kế tiếp
      if (!e.command && st.linked) void report($, { type: 'user', text: e.text })
    }
    return next(e)
  })
  on('turn.start', ($, e, next) => {
    if (!e.agentId) { st.runningTurn = e.turnId; st.idleTicks = 0; void report($, { type: 'state', busy: true }) }
    return next(e)
  })
  on('turn.complete', ($, e, next) => {
    if (!e.agentId) {
      if (st.runningTurn === e.turnId) st.runningTurn = undefined
      const task = st.currentTask
      st.currentTask = undefined
      if (task) void report($, { type: 'reply', task, text: e.isAborted ? '' : (e.answer ?? '') })
      else if (st.linked && !e.isAborted && e.answer) void report($, { type: 'reply', text: e.answer })
      else void report($, { type: 'state', busy: false })
    }
    return next(e)
  })
}
