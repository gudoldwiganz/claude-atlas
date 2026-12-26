const token = () => document.querySelector<HTMLMetaElement>('meta[name="atlas-token"]')?.content ?? '';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, { ...init, headers: { 'x-atlas-token': token(), ...(init?.headers ?? {}) } });
  // Server khởi động lại ⇒ mã khoá đổi ⇒ tab cũ bị từ chối. Tự tải lại trang MỘT lần để lấy mã mới, đừng im lặng như "không có kết quả".
  if (r.status === 401) {
    if (!sessionStorage.getItem('atlas-reloaded')) { sessionStorage.setItem('atlas-reloaded', '1'); location.reload(); }
    throw new Error('Server Atlas vừa khởi động lại. Bấm F5 để tải lại trang.');
  }
  sessionStorage.removeItem('atlas-reloaded');
  const j = await r.json();
  if (!r.ok) throw new Error(j?.error ?? r.statusText);
  return j as T;
}

export type Kind = 'skill' | 'command' | 'agent' | 'hook' | 'mcp' | 'plugin' | 'output_style' | 'lsp' | 'instruction' | 'rule' | 'reference';
export interface Item {
  id: string; kind: Kind; name: string; invocation: string; description?: string; scope: string; pluginId?: string; projectRoot?: string; origin?: string;
  status: { enabled: string; effective: string; listing: string };
  usage?: { typed: number; auto: number; lifetime?: number; lastUsed?: string; verdict?: string; weekly?: number[] };
  tokens?: { alwaysOn?: number; onInvoke?: number; source: string }; warnings: number; override?: string; purpose?: string; version?: string; hasKnowledge: boolean;
  sim?: number; rel?: number; why?: string; alsoAt?: number; vi?: string; stage?: string; paid?: string; task?: string; inName?: boolean; ref?: { category: string; label: string; status?: string; install?: string; url: string };
}
export interface ListRes { total: number; inName: number; groups: Array<{ id: string; label: string; emoji: string; items: Item[] }> }
export interface CatalogRes {
  scannedAt: string; claudeVersion?: string; warnings: string[]; items: Item[];
  listing?: { at?: string; total: number; withDescription: number; truncated?: number; nameOnly: number; chars: number; source: string };
  rels: Array<{ from: string; to: string; type: string }>; contains: Array<[string, string]>;
  diff?: { at: string; added: Brief[]; removed: Brief[]; changed: Brief[] }; embeddings: boolean; pins: string[]; hookCommand: string; projects: string[]; hookOn: boolean; purposes: Array<{ id: string; label: string }>; stages?: Array<{ id: string; label: string }>;
}
export type Op = { type: 'skill_override'; name: string; value: 'on' | 'name-only' | 'user-invocable-only' | 'off'; file?: string } | { type: 'atlas_hook'; enabled: boolean; command: string } | { type: 'agent_deny'; name: string; deny: boolean } | { type: 'plugin_toggle'; key: string; enabled: boolean; scope?: string };
export interface PlanRes { id: string; ops: Op[]; warnings: string[]; cli: string[]; files: Array<{ file: string; diff: string[] }> }
export interface JournalEntry { id: string; at: string; ops: Op[]; complete: boolean; undone: boolean }
export interface ChatSession { session: string; cwd?: string; busy: boolean; pane?: string; workspace?: string; title?: string; status: string; focused: boolean; atlas: boolean; target: boolean }
export type ChatStatus = 'waiting' | 'lent' | 'delivered' | 'held';
export interface ChatMsg { n: number; role: 'me' | 'terminal' | 'claude' | 'sys'; text: string; at: string; id?: string; status?: ChatStatus; heldReason?: string }
export interface ChatState { items: ChatMsg[]; all: boolean; statuses: Array<{ n: number; status?: ChatStatus; heldReason?: string }>; connected: boolean; busy: boolean; session: string | null }
export interface Brief { id: string; kind: string; name: string; where: string }
export interface Knowledge { summary: string; whenToUse: string[]; whenNotToUse: string[]; howToInvoke: string; invocation: string; relations: Array<{ name: string; type: string; note: string }>; limits: string[]; model: string; at: string }
export interface Detail {
  item: any; body?: string; knowledge?: Knowledge;
  security?: { verdict: 'PASS' | 'REVIEW' | 'RISK'; findings: Array<{ rule: string; level: string; line: number; text: string }> };
  lint: string[]; relations: Array<{ type: string; dir: 'in' | 'out'; other: Item }>; files: Array<{ path: string }>;
}

export const api = {
  catalog: () => call<CatalogRes>('/api/catalog'),
  item: (id: string) => call<Detail>(`/api/item/${id}`),
  find: (q: string, kind?: string, k?: number) => call<Item[]>(`/api/find?q=${encodeURIComponent(q)}${kind ? `&kind=${kind}` : ''}${k ? `&k=${k}` : ''}`),
  list: (q: string, kind?: string) => call<ListRes>(`/api/list?q=${encodeURIComponent(q)}${kind ? `&kind=${kind}` : ''}`),
  enrich: (id: string) => call<Knowledge>(`/api/enrich/${id}`, { method: 'POST' }),
  scan: () => call<{ ok: boolean; n: number }>('/api/scan', { method: 'POST' }),
  chat: (since: number) => call<ChatState>(`/api/chat?since=${since}`),
  chatSend: (text: string) => call<{ ok: boolean; id: string; connected: boolean }>('/api/chat/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) }),
  chatRetry: (id: string) => call<{ ok: boolean }>('/api/chat/retry', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) }),
  chatSessions: () => call<{ sessions: ChatSession[]; target: string | null }>('/api/chat/sessions'),
  chatTarget: (session: string) => call<{ ok: boolean }>('/api/chat/target', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session }) }),
  enrichMissing: () => call<{ running: boolean; done: number; failed: number; total: number; current: string; error: string; missing?: number }>('/api/enrich-missing'),
  enrichMissingStart: () => call<{ running: boolean }>('/api/enrich-missing', { method: 'POST' }),
  chatStop: () => call<{ ok: boolean }>('/api/chat/stop', { method: 'POST' }),
  chatStart: () => call<{ ok: boolean; step?: string; error?: string }>('/api/chat/start', { method: 'POST' }),
  plan: (ops: Op[]) => call<PlanRes>('/api/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ops }) }),
  apply: (id: string) => call<{ journalId: string; written: string[]; cli: Array<{ cmd: string; ok: boolean; out: string }> }>(`/api/apply/${id}`, { method: 'POST' }),
  journal: () => call<JournalEntry[]>('/api/journal'),
  undo: (id: string) => call<{ restored: string[]; mode: Record<string, string> }>(`/api/undo/${id}`, { method: 'POST' }),
  open: (id: string) => call<{ ok: boolean }>(`/api/open/${id}`, { method: 'POST' }),
  recommend: (q: string) => call<{ steps: Array<{ invocation: string; id?: string; kind: string; why: string; how: string }>; note: string }>(`/api/recommend?q=${encodeURIComponent(q)}`),
  pin: (id: string) => call<{ pinned: boolean; pins: string[] }>(`/api/pin/${id}`, { method: 'POST' }),
};
