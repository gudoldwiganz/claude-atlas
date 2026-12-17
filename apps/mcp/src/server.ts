#!/usr/bin/env node
// Atlas MCP (stdio): cho CHÍNH Claude tra tủ đồ của anh — tìm đúng skill/agent/MCP theo nhu cầu, kể cả món đang "vô hình".
// Chỉ đọc catalog đã quét (~/.claude-atlas/catalog.json). Không chạy gì, không ghi gì.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { join } from 'node:path';
import { Store, atlasHome } from '@atlas/store';
import { scan } from '@atlas/scanner';
import { Searcher, embeddingsAvailable } from '@atlas/search';
import type { Catalog, Occurrence } from '@atlas/core';

let cat: Catalog | undefined;
let searcher: Searcher | undefined;

function ensure() {
  if (!cat) {
    const st = new Store();
    cat = st.latest();
    if (!cat) { cat = scan({ usage: true, cacheDir: atlasHome() }); st.save(cat); }
  }
  if (!searcher) {
    searcher = new Searcher(cat, join(atlasHome(), 'vectors.json'));
    if (embeddingsAvailable()) searcher.index();
  }
  return { cat, searcher };
}

const where = (o: Occurrence) => (o.pluginId ? `plugin ${o.pluginId}` : o.projectRoot ? `${o.scope} ${o.projectRoot}` : o.scope);
const howToUse = (o: Occurrence) =>
  o.kind === 'skill' || o.kind === 'command' ? `gọi bằng Skill tool với skill="${o.invocation?.slice(1)}" (hoặc người dùng gõ ${o.invocation})`
  : o.kind === 'agent' ? `giao việc bằng Agent tool với subagent_type="${o.invocation?.slice(1)}"`
  : o.kind === 'mcp' ? `dùng các tool ${o.invocation}`
  : o.kind === 'hook' ? 'tự chạy theo sự kiện, không gọi tay'
  : o.kind === 'plugin' ? 'là gói chứa các món khác' : '';

const text = (s: string) => ({ content: [{ type: 'text' as const, text: s }] });

const server = new McpServer({ name: 'claude-atlas', version: '0.1.0' });

server.registerTool('atlas_find', {
  title: 'Tìm trong tủ đồ Claude Code',
  description: 'Find the right installed skill, agent, MCP server or plugin for a task, by meaning (Vietnamese or English). '
    + 'Use BEFORE starting a task when you are not sure which installed capability fits — most installed skills show only their name in your skill listing, '
    + 'so their descriptions are invisible to you; this tool searches the full descriptions. Returns how to invoke each result. Returns nothing when nothing fits.',
  inputSchema: { need: z.string().describe('what the user wants to do, in their own words'), k: z.number().int().min(1).max(20).optional(), kind: z.enum(['skill', 'agent', 'mcp', 'plugin', 'hook']).optional() },
}, async ({ need, k, kind }) => {
  const { searcher } = ensure();
  const hits = searcher.find(need, { k: k ?? 5, kinds: kind ? (kind === 'skill' ? ['skill', 'command'] : [kind]) : undefined });
  if (!hits.length) return text(`Không có món nào đã cài phù hợp với: "${need}".`);
  return text(hits.map((h, i) => {
    const o = h.item;
    return `${i + 1}. ${o.invocation ?? o.name} (${o.kind}, ${where(o)})${o.status.enabled === 'no' ? ' [ĐANG TẮT]' : ''}\n   ${(o.description ?? '').slice(0, 300)}\n   cách dùng: ${howToUse(o)}\n   vì sao: ${h.why}`;
  }).join('\n\n'));
});

server.registerTool('atlas_show', {
  title: 'Xem chi tiết một món',
  description: 'Show full details of one installed skill/agent/MCP/plugin/hook by name: description, when to use, how to invoke, status, usage, files, which plugin it belongs to.',
  inputSchema: { name: z.string().describe('name or invocation, e.g. "brainstorming", "/superpowers:brainstorming", "@code-reviewer"') },
}, async ({ name }) => {
  const { cat } = ensure();
  const q = name.toLowerCase().replace(/^[/@]/, '');
  const hits = cat.occurrences.filter((o) => (o.invocation ?? '').toLowerCase().replace(/^[/@]/, '') === q || o.name.toLowerCase() === q);
  if (!hits.length) return text(`Không có món nào tên "${name}". Thử atlas_find.`);
  return text(hits.map((o) => [
    `${o.invocation ?? o.name} — ${o.kind} · ${where(o)}${o.version ? ' v' + o.version : ''}`,
    o.description && `mô tả: ${o.description}`,
    o.whenToUse && `khi nào dùng: ${o.whenToUse}`,
    `cách dùng: ${howToUse(o)}`,
    `trạng thái: bật ${o.status.enabled} · hiệu lực ${o.status.effective} · trong danh sách của Claude: ${o.status.listing}`,
    o.usage && `đã dùng: người gõ ${o.usage.typed} · Claude gọi ${o.usage.auto}${o.usage.lifetime != null ? ` · trọn đời ${o.usage.lifetime}` : ''}${o.usage.lastUsed ? ` · lần cuối ${o.usage.lastUsed.slice(0, 10)}` : ''}`,
    o.meta['allowed-tools'] && `tools: ${JSON.stringify(o.meta['allowed-tools'])}`,
    `file: ${o.path}`,
    o.files?.length && `file bên trong: ${o.files.slice(0, 15).join(', ')}`,
    ...o.warnings.map((w) => `⚠ ${w}`),
  ].filter(Boolean).join('\n')).join('\n\n---\n\n'));
});

server.registerTool('atlas_stats', {
  title: 'Tổng quan tủ đồ',
  description: 'Overview of everything installed in Claude Code on this machine: counts by kind and scope, how many skills are invisible (name-only) in the listing, used vs never used.',
  inputSchema: {},
}, async () => {
  const { cat } = ensure();
  const by: Record<string, number> = {};
  for (const o of cat.occurrences) by[o.kind] = (by[o.kind] ?? 0) + 1;
  const L = cat.listing;
  return text([`quét lúc ${cat.scannedAt}`, Object.entries(by).map(([k, n]) => `${k}: ${n}`).join(' · '),
    L ? `danh sách skill thật: ${L.total} món, ${L.withDescription} có mô tả, ${L.nameOnly} chỉ có tên (${Math.round((L.nameOnly / L.total) * 100)}% vô hình)` : 'chưa đọc được danh sách skill thật',
  ].join('\n'));
});

await server.connect(new StdioServerTransport());
