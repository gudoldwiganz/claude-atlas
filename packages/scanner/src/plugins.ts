// Plugin: installed_plugins.json + manifest (nếu có) + layout mặc định. Không đọc ra ngoài thư mục plugin.
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { occurrenceId, resourceKey } from '@atlas/core';
import type { Occurrence, Relationship, Tri } from '@atlas/core';
import { readJson, isDir, isFile, inside, listDir, str, real, listFiles } from './util.ts';
import { scanSkillsDir, scanCommands, scanAgents, scanOutputStyles, type Ctx } from './components.ts';
import { scanHooks, scanPluginMcp } from './config.ts';

export interface PluginInstall { key: string; root: string; scope: string; version?: string; projectPath?: string; installedAt?: string; lastUpdated?: string; source: 'installed' | 'skills-dir'; installs: Array<{ scope: string; projectPath?: string }> }

export function listInstalls(configDir: string, warn: (w: string) => void): PluginInstall[] {
  const out: PluginInstall[] = [];
  const r = readJson(join(configDir, 'plugins', 'installed_plugins.json'));
  if (r.ok) {
    const plugins = r.value?.plugins ?? r.value ?? {};
    for (const [key, arr] of Object.entries<any>(plugins)) {
      for (const i of Array.isArray(arr) ? arr : [arr]) {
        if (!i?.installPath) continue;
        if (!isDir(i.installPath)) { warn(`plugin ${key}: installPath không tồn tại (${i.installPath})`); continue; }
        // Cùng plugin, cùng thư mục, cài ở nhiều scope → MỘT plugin, nhiều nơi cài (không đếm đôi).
        const same = out.find((x) => x.key === key && x.root === i.installPath);
        if (same) { same.installs.push({ scope: i.scope ?? 'user', projectPath: i.projectPath }); continue; }
        out.push({ key, root: i.installPath, scope: i.scope ?? 'user', version: i.version, projectPath: i.scope === 'user' ? undefined : i.projectPath, installedAt: i.installedAt, lastUpdated: i.lastUpdated, source: 'installed', installs: [{ scope: i.scope ?? 'user', projectPath: i.projectPath }] });
      }
    }
  } else if (!r.missing) warn(`installed_plugins.json hỏng: ${r.error}`);
  // Plugin dạng skills-dir: ~/.claude/skills/<tên>/.claude-plugin/plugin.json (claude plugin init tạo ra).
  const sd = join(configDir, 'skills');
  for (const n of listDir(sd)) {
    const root = join(sd, n);
    if (isFile(join(root, '.claude-plugin', 'plugin.json')) && !isFile(join(root, 'SKILL.md')))
      out.push({ key: `${n}@skills-dir`, root, scope: 'user', source: 'skills-dir', installs: [{ scope: 'user' }] });
  }
  return out;
}

const asList = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

export interface PluginScan { items: Occurrence[]; rels: Relationship[] }

export function scanPlugin(inst: PluginInstall, enabled: Tri, warn: (w: string) => void): PluginScan {
  const root = inst.root;
  const mf = readJson(join(root, '.claude-plugin', 'plugin.json'));
  const manifest = mf.ok ? mf.value : {};
  if (!mf.ok && !mf.missing) warn(`plugin ${inst.key}: plugin.json hỏng (${mf.error}) — dùng layout mặc định`);
  const name = str(manifest.name) ?? inst.key.split('@')[0];
  const ctx: Ctx = { scope: 'plugin', pluginId: inst.key, pluginName: name, enabled, projectRoot: inst.projectPath };
  const items: Occurrence[] = [];
  const rels: Relationship[] = [];

  /** Đường dẫn khai báo trong manifest phải nằm trong thư mục plugin. */
  const safe = (p: string) => {
    const abs = resolve(root, p);
    if (!inside(root, abs)) { warn(`plugin ${inst.key}: bỏ qua đường dẫn thoát ra ngoài plugin: ${p}`); return undefined; }
    return abs;
  };
  const paths = (field: unknown, defaults: string[]) =>
    [...new Set([...asList(field).map(safe).filter((x): x is string => !!x), ...defaults.map((d) => join(root, d))])];

  for (const d of paths(manifest.skills, ['skills', '.claude/skills'])) if (isDir(d)) items.push(...scanSkillsDir(d, ctx, warn));
  for (const d of paths(manifest.commands, ['commands'])) items.push(...scanCommands(d, ctx));
  for (const d of paths(manifest.agents, ['agents'])) items.push(...(isFile(d) || isDir(d) ? scanAgents(d, ctx) : []));
  for (const d of paths(manifest.outputStyles, ['output-styles'])) if (isDir(d)) items.push(...scanOutputStyles(d, ctx));

  // Hook: manifest.hooks có thể là đường dẫn hoặc object inline.
  const hookSources: Array<{ data: any; file: string }> = [];
  if (manifest.hooks && typeof manifest.hooks === 'object' && !Array.isArray(manifest.hooks)) hookSources.push({ data: manifest.hooks.hooks ?? manifest.hooks, file: join(root, '.claude-plugin', 'plugin.json') });
  for (const f of paths(typeof manifest.hooks === 'object' && !Array.isArray(manifest.hooks) ? undefined : manifest.hooks, ['hooks/hooks.json'])) {
    const r = readJson(f);
    if (r.ok) hookSources.push({ data: r.value?.hooks ?? r.value, file: f });
  }
  for (const h of hookSources) items.push(...scanHooks(h.data, h.file, 'plugin', enabled, { pluginId: inst.key, pluginRoot: root }));

  // MCP: manifest.mcpServers (object hoặc đường dẫn) + .mcp.json
  if (manifest.mcpServers && typeof manifest.mcpServers === 'object') items.push(...scanPluginMcp(manifest.mcpServers, join(root, '.claude-plugin', 'plugin.json'), inst.key, enabled));
  for (const f of paths(typeof manifest.mcpServers === 'string' ? manifest.mcpServers : undefined, ['.mcp.json'])) {
    const r = readJson(f);
    if (r.ok) items.push(...scanPluginMcp(r.value?.mcpServers ?? r.value, f, inst.key, enabled));
  }
  // LSP: chỉ siêu dữ liệu.
  const lsp = manifest.lspServers ?? (readJson(join(root, '.lsp.json')) as any).value;
  if (lsp && typeof lsp === 'object') for (const n of Object.keys(lsp)) items.push({
    id: occurrenceId('lsp', root, n), kind: 'lsp', name: n, key: resourceKey('lsp', `${name}:${n}`), scope: 'plugin', pluginId: inst.key,
    path: root, meta: {}, status: { installed: 'yes', enabled, listing: 'unknown', effective: 'unknown', evidence: {} }, warnings: [],
  });

  // Thành phần plugin Atlas chưa hiểu sâu (monitors, workflows, themes…): vẫn ghi nhận để không bỏ sót.
  for (const field of ['monitors', 'workflows', 'themes']) {
    const v = manifest[field];
    const names = Array.isArray(v) ? v.map((x: any, i: number) => (typeof x === 'string' ? x : x?.name ?? `${field}-${i}`)) : v && typeof v === 'object' ? Object.keys(v) : typeof v === 'string' ? [v] : [];
    for (const n of names) items.push({ id: occurrenceId('other', root, `${field}:${n}`), kind: 'other', name: `${field}: ${n}`, key: resourceKey('other', `${name}:${field}:${n}`), scope: 'plugin', pluginId: inst.key, path: root,
      meta: { field }, status: { installed: 'yes', enabled, listing: 'unknown', effective: 'unknown', evidence: { installed: { source: 'file', ref: 'plugin.json', confidence: 'medium' } } }, warnings: [] });
  }
  const known = new Set(['name', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords', 'skills', 'commands', 'agents', 'hooks', 'mcpServers', 'outputStyles', 'lspServers', 'monitors', 'workflows', 'themes']);
  const plugin: Occurrence = {
    id: occurrenceId('plugin', real(root)),
    kind: 'plugin', name, key: resourceKey('plugin', inst.key), invocation: inst.key,
    description: str(manifest.description), scope: inst.projectPath ? 'project' : 'user', projectRoot: inst.projectPath,
    pluginId: inst.key, path: root, realPath: real(root),
    origin: inst.key.includes('@') ? inst.key.split('@')[1] : undefined,
    version: inst.version ?? str(manifest.version),
    // Giữ nguyên trường lạ của manifest (GPT: không loại bỏ trường chưa hiểu).
    meta: { ...manifest, source: inst.source, installs: inst.installs, installedAt: inst.installedAt, lastUpdated: inst.lastUpdated, unknownFields: Object.keys(manifest).filter((k) => !known.has(k)) },
    files: listFiles(root, 40),
    status: { installed: 'yes', enabled, listing: 'unknown', effective: enabled, evidence: { installed: { source: 'file', ref: 'installed_plugins.json', confidence: 'high' }, enabled: { source: 'settings', ref: 'enabledPlugins', confidence: enabled === 'unknown' ? 'low' : 'high' } } },
    warnings: [],
  };
  for (const it of items) rels.push({ from: plugin.id, to: it.id, type: 'contains', evidence: { source: 'file', ref: root, confidence: 'high' } });
  return { items: [plugin, ...items], rels };
}

/** Adapter `claude plugin details <id>`: số token always-on / on-invoke từng món (nguồn chính thức). */
export function pluginDetails(key: string, timeoutMs = 20000): { alwaysOn?: number; perComponent: Record<string, { alwaysOn?: number; onInvoke?: number }> } | undefined {
  let out: string;
  try { out = execFileSync('claude', ['plugin', 'details', key], { encoding: 'utf8', timeout: timeoutMs, stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch { return undefined; }
  const num = (s?: string) => (s ? Math.round(parseFloat(s) * (s.endsWith('k') ? 1000 : 1)) : undefined);
  const res: { alwaysOn?: number; perComponent: Record<string, { alwaysOn?: number; onInvoke?: number }> } = { perComponent: {} };
  res.alwaysOn = num(out.match(/Always-on:\s*~?([\d.]+k?)/)?.[1]);
  const table = out.split('Per-component')[1] ?? '';
  for (const line of table.split('\n')) {
    const m = line.match(/^\s+(\S+)\s+~?([\d.]+k?|—|-)\s+~?([\d.]+k?|—|-)\s*$/);
    if (m && m[1] !== 'component') res.perComponent[m[1]] = { alwaysOn: num(m[2].replace(/[—-]/, '')), onInvoke: num(m[3].replace(/[—-]/, '')) };
  }
  return res;
}

export interface CliPlugin { id: string; version?: string; scope?: string; enabled?: boolean; projectPath?: string; errors?: string[]; displayName?: string; summary?: string; category?: string }

/** `claude plugin list --json` — nguồn chính thức cho trạng thái bật/tắt, lỗi, và plugin dựng sẵn (@builtin). */
export function cliPluginList(timeoutMs = 30000): CliPlugin[] | undefined {
  try { return JSON.parse(execFileSync('claude', ['plugin', 'list', '--json'], { encoding: 'utf8', timeout: timeoutMs, stdio: ['ignore', 'pipe', 'ignore'] })); }
  catch { return undefined; }
}
