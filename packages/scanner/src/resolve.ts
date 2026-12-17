// Bộ phân xử: cùng khoá tài nguyên → bản nào có hiệu lực, bản nào bị che. Luật riêng cho từng loại (GPT §4).
import type { Occurrence, Relationship } from '@atlas/core';

// Số càng lớn càng thắng.
const SKILL_RANK: Record<string, number> = { managed: 40, user: 30, project: 20, local: 20, plugin: 10, claude_ai: 5 };
const AGENT_RANK: Record<string, number> = { managed: 40, project: 30, local: 30, user: 20, plugin: 10, claude_ai: 5 };
const MCP_RANK: Record<string, number> = { local: 30, project: 20, user: 10, plugin: 5, claude_ai: 1 };

function rank(o: Occurrence): number {
  if (o.kind === 'skill' || o.kind === 'command') return (SKILL_RANK[o.scope] ?? 0) * 10 + (o.kind === 'skill' ? 1 : 0); // skill thắng command trùng tên
  if (o.kind === 'agent') return AGENT_RANK[o.scope] ?? 0;
  if (o.kind === 'mcp') return MCP_RANK[o.scope] ?? 0;
  return 0;
}

/** Hook · instruction · rule cộng dồn (không che nhau). Project scope chỉ so trong cùng project. */
export function resolveEffective(occ: Occurrence[]): Relationship[] {
  const rels: Relationship[] = [];
  const additive = new Set(['hook', 'instruction', 'rule', 'plugin', 'lsp', 'setting', 'other', 'marketplace']);
  const groups = new Map<string, Occurrence[]>();
  for (const o of occ) {
    if (additive.has(o.kind)) { if (o.status.effective === 'unknown') o.status.effective = 'yes'; continue; }
    const g = groups.get(o.key) ?? [];
    g.push(o);
    groups.set(o.key, g);
  }
  for (const g of groups.values()) {
    // Mỗi project là một "thế giới" riêng: bản project-A không che bản project-B. Bản user/plugin thì so với mọi project.
    const worlds = new Map<string, Occurrence[]>();
    const global = g.filter((o) => !o.projectRoot || o.scope === 'plugin' || o.scope === 'user');
    const roots = [...new Set(g.filter((o) => o.projectRoot && o.scope !== 'plugin' && o.scope !== 'user').map((o) => o.projectRoot!))];
    if (!roots.length) worlds.set('', global);
    for (const r of roots) worlds.set(r, [...global, ...g.filter((o) => o.projectRoot === r && o.scope !== 'plugin' && o.scope !== 'user')]);
    const winners = new Set<string>();
    for (const w of worlds.values()) {
      const live = w.filter((o) => o.status.enabled !== 'no');
      const pool = live.length ? live : w;
      const best = [...pool].sort((a, b) => rank(b) - rank(a))[0];
      winners.add(best.id);
      for (const o of w) if (o.id !== best.id && !rels.some((r) => r.from === best.id && r.to === o.id))
        rels.push({ from: best.id, to: o.id, type: 'shadows', evidence: { source: 'manual', ref: 'luật ưu tiên theo loại (docs Claude Code)', confidence: 'medium' } });
    }
    for (const o of g) o.status.effective = winners.has(o.id) ? 'yes' : 'no';
  }
  // Trùng nội dung khác tên gọi → duplicate_of (không gộp).
  const byHash = new Map<string, Occurrence[]>();
  for (const o of occ) if (o.contentHash && (o.kind === 'skill' || o.kind === 'agent' || o.kind === 'command')) {
    const arr = byHash.get(o.contentHash) ?? [];
    arr.push(o);
    byHash.set(o.contentHash, arr);
  }
  for (const arr of byHash.values()) {
    const keys = new Set(arr.map((o) => o.key));
    if (arr.length > 1 && keys.size > 1) for (const o of arr.slice(1))
      rels.push({ from: o.id, to: arr[0].id, type: 'duplicate_of', evidence: { source: 'file', ref: `contentHash ${o.contentHash}`, confidence: 'high' } });
  }
  return rels;
}
