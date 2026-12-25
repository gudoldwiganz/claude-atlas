import type { Engine, Register } from 'claude-code'

// Cầu nối Claude Atlas (chép khuôn Mochi HQ): long-poll server Atlas lấy tin anh gõ ở ô chat web → $.prompt.submit
// vào phiên này; báo ngược lúc bắt đầu lượt và câu trả lời cuối lượt lên web. Server KHÔNG BAO GIỜ gọi vào CLI.
// Cổng 4747 = Atlas (đổi bằng ATLAS_PORT). Mã khoá riêng của cầu nối: ~/.claude-atlas/bridge-token.
let base: string | undefined
let token: string | undefined
let polling = false
let backoffUntil = 0
let runningTurn: string | undefined
let silenceUntil = 0

async function setup($: Engine) {
  if (!base) base = `http://127.0.0.1:${(await $.env.get('ATLAS_PORT')) || '4747'}`
  if (!token) token = (await $.fs.read(`${await $.env.get('HOME')}/.claude-atlas/bridge-token`)).trim()
  return { base, token }
}

async function report($: Engine, body: Record<string, string>) {
  try {
    const s = await setup($)
    await $.http.fetch(`${s.base}/bridge/event`, {
      method: 'POST', headers: { authorization: `Bearer ${s.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body), timeoutMs: 5000,
    })
  } catch { /* server tắt: web tự hiện "chưa nối" */ }
}

async function poll($: Engine) {
  if (polling || Date.now() < backoffUntil) return
  polling = true
  try {
    const s = await setup($)
    const res = await $.http.fetch(`${s.base}/bridge/poll`, { method: 'POST', headers: { authorization: `Bearer ${s.token}` }, timeoutMs: 30_000 })
    if (!res.ok) { token = undefined; backoffUntil = Date.now() + 10_000; return }
    const msg = JSON.parse(res.text) as { type: string; id?: string; text?: string }
    if (msg.type === 'interrupt') await interrupt($)
    else if (msg.type === 'ask' && msg.id && msg.text) void deliver($, msg.id, msg.text)
  } catch {
    backoffUntil = Date.now() + 5_000
  } finally {
    polling = false
  }
}

async function deliver($: Engine, id: string, text: string) {
  await $.prompt.submit({ text: `[Atlas] Anh nhắn từ ô chat web:\n\n${text}` })
  await report($, { type: 'delivered', id })
}

async function interrupt($: Engine) {
  silenceUntil = Date.now() + 10_000
  const turnId = runningTurn
  if (turnId) { try { await $.turn.abort({ turnId }) } catch { /* lượt đã xong */ } }
  runningTurn = undefined
  await report($, { type: 'idle' })
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    $.clock.every(1000, () => { void poll($) })
    $.ui.status('🧭 Atlas chat')
    return r
  })
  on('prompt.submit', ($, e, next) => {
    if (e.origin.kind === 'task-notification' && Date.now() < silenceUntil) return { drop: 'Atlas: anh đã bấm Dừng.' }
    if (e.origin.kind === 'composer' && !e.isMeta && !e.command) void report($, { type: 'user', text: e.text })
    return next(e)
  })
  on('turn.start', ($, e, next) => {
    if (!e.agentId) { runningTurn = e.turnId; void report($, { type: 'busy' }) }
    return next(e)
  })
  on('turn.complete', ($, e, next) => {
    if (!e.agentId) {
      if (runningTurn === e.turnId) runningTurn = undefined
      void report($, e.isAborted || !e.answer ? { type: 'idle' } : { type: 'reply', text: e.answer })
    }
    return next(e)
  })
}
