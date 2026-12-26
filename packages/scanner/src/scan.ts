// Ghép mọi nguồn thành một Catalog. Chỉ đọc; không chạy script, không bật MCP, không ghi vào thư mục Claude.
import { join } from 'node:path';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';
import type { Catalog, Occurrence, Relationship, Tri } from '@atlas/core';
import { readJson, isDir, isFile, real } from './util.ts';
import { scanSkillsDir, scanCommands, scanAgents, scanOutputStyles } from './components.ts';
import { loadSettingsLayers, collectSkillOverrides, collectDenies, collectEnabledPlugins, scanMcp, scanHooks } from './config.ts';
import { listInstalls, scanPlugin, pluginDetails, cliPluginList } from './plugins.ts';
import { occurrenceId, resourceKey } from '@atlas/core';
import { scanInstructions } from './instructions.ts';
import { scanUsage, verdict, lastWeeks } from './usage.ts';
import { resolveEffective } from './resolve.ts';

export interface ScanOptions {
  /** mặc định: $CLAUDE_CONFIG_DIR hoặc ~/.claude */
  configDir?: string;
  /** mặc định: ~/.claude.json (hoặc <configDir>/.claude.json khi CLAUDE_CONFIG_DIR được đặt) */
  claudeJsonPath?: string;
  /** thư mục project quét thêm; mặc định = các key `projects` trong .claude.json còn tồn tại */
  projects?: string[];
  managedSettings?: string;
  /** gọi `claude plugin details` lấy token chính thức (chậm ~1–2 s/plugin) */
  useCli?: boolean;
  /** đọc transcript để đo mức dùng (chỉ thông tin phụ) */
  usage?: boolean;
  cacheDir?: string;
  now?: number;
}

export function defaultConfigDir(): string {
  return process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
}

export function scan(opts: ScanOptions = {}): Catalog {
  const configDir = opts.configDir ?? defaultConfigDir();
  const claudeJsonPath = opts.claudeJsonPath ?? (process.env.CLAUDE_CONFIG_DIR ? join(configDir, '.claude.json') : join(homedir(), '.claude.json'));
  const warnings: string[] = [];
  const warn = (w: string) => warnings.push(w);

  const cj = readJson(claudeJsonPath);
  if (!cj.ok && !cj.missing) warn(`${claudeJsonPath} hỏng: ${cj.error}`);
  const claudeJson = cj.ok ? cj.value : {};
  // Bỏ project mà .claude của nó CHÍNH LÀ thư mục config (vd mở Claude ở ~): nếu không sẽ quét user hai lần.
  const cfgReal = real(configDir);
  const projects = (opts.projects ?? Object.keys(claudeJson.projects ?? {}))
    .filter((p) => isDir(p) && real(join(p, '.claude')) !== cfgReal);
  const managed = opts.managedSettings ?? (isFile('/Library/Application Support/ClaudeCode/managed-settings.json') ? '/Library/Application Support/ClaudeCode/managed-settings.json' : undefined);

  const layers = loadSettingsLayers(configDir, projects, managed, warn);
  const overrides = collectSkillOverrides(layers);
  const denies = collectDenies(layers);
  const enabledPlugins = collectEnabledPlugins(layers);

  const occ: Occurrence[] = [];
  const rels: Relationship[] = [];
  const user = { scope: 'user' as const, enabled: 'yes' as Tri };

  // 1. Cấp user
  occ.push(...scanSkillsDir(join(configDir, 'skills'), user, warn));
  occ.push(...scanCommands(join(configDir, 'commands'), user));
  occ.push(...scanAgents(join(configDir, 'agents'), user));
  occ.push(...scanOutputStyles(join(configDir, 'output-styles'), user));
  // 2. Cấp project
  for (const p of projects) {
    const ctx = { scope: 'project' as const, projectRoot: p, enabled: 'yes' as Tri };
    occ.push(...scanSkillsDir(join(p, '.claude', 'skills'), ctx, warn));
    occ.push(...scanCommands(join(p, '.claude', 'commands'), ctx));
    occ.push(...scanAgents(join(p, '.claude', 'agents'), ctx));
    occ.push(...scanOutputStyles(join(p, '.claude', 'output-styles'), ctx));
  }
  // 3. Hook trong settings mọi scope
  for (const l of layers) occ.push(...scanHooks(l.data?.hooks, l.file, l.scope, l.data?.disableAllHooks ? 'no' : 'yes', { projectRoot: l.projectRoot }));
  // 4. MCP mọi scope
  occ.push(...scanMcp(claudeJson, claudeJsonPath, projects, layers, warn));
  // 5. Plugin — trạng thái bật/tắt lấy từ CLI chính thức nếu có, không thì từ enabledPlugins.
  const cli = opts.useCli ? cliPluginList() : undefined;
  const cliBy = new Map<string, NonNullable<typeof cli>>();
  for (const p of cli ?? []) cliBy.set(p.id, [...(cliBy.get(p.id) ?? []), p]);
  for (const inst of listInstalls(configDir, warn)) {
    const ep = enabledPlugins.get(inst.key);
    const fromCli = cliBy.get(inst.key);
    const enabled: Tri = fromCli ? (fromCli.some((p) => p.enabled) ? 'yes' : 'no')
      : inst.source === 'skills-dir' ? (ep ? (ep.on ? 'yes' : 'no') : 'yes') : ep ? (ep.on ? 'yes' : 'no') : 'unknown';
    const r = scanPlugin(inst, enabled, warn);
    if (opts.useCli) {
      const det = pluginDetails(inst.key);
      if (det) {
        r.items[0].tokens = { alwaysOn: det.alwaysOn, source: 'cli' };
        for (const it of r.items.slice(1)) {
          const pc = det.perComponent[it.name];
          if (pc) it.tokens = { alwaysOn: pc.alwaysOn, onInvoke: pc.onInvoke, source: 'cli' };
        }
      }
    }
    if (fromCli) {
      r.items[0].status.evidence.enabled = { source: 'cli', ref: 'claude plugin list --json', confidence: 'high' };
      for (const p of fromCli) for (const e of p.errors ?? []) r.items[0].warnings.push(`${p.scope}${p.projectPath ? ' ' + p.projectPath : ''}: ${e}`);
    }
    occ.push(...r.items);
    rels.push(...r.rels);
  }
  // Plugin dựng sẵn (@builtin): không có trong installed_plugins.json, chỉ CLI biết.
  for (const p of cli ?? []) if (p.id.endsWith('@builtin')) occ.push({
    id: occurrenceId('plugin', 'builtin', p.id), kind: 'plugin', name: p.displayName ?? p.id, key: resourceKey('plugin', p.id), invocation: p.id,
    description: p.summary, scope: 'user', pluginId: p.id, path: 'builtin', meta: { source: 'builtin', category: p.category },
    status: { installed: 'yes', enabled: p.enabled ? 'yes' : 'no', listing: 'unknown', effective: p.enabled ? 'yes' : 'no', evidence: { enabled: { source: 'cli', ref: 'claude plugin list --json', confidence: 'high' } } },
    warnings: [],
  });
  // 6. Instructions
  occ.push(...scanInstructions(configDir, projects));
  // 6b. Configuration (siêu dữ liệu): keybindings, statusLine
  const kb = join(configDir, 'keybindings.json');
  const kbj = readJson(kb);
  if (kbj.ok) occ.push({ id: occurrenceId('setting', kb), kind: 'setting', name: 'keybindings.json', key: resourceKey('setting', kb), scope: 'user', path: kb,
    meta: { entries: Array.isArray(kbj.value) ? kbj.value.length : Object.keys(kbj.value ?? {}).length }, status: { installed: 'yes', enabled: 'yes', listing: 'unknown', effective: 'yes', evidence: { installed: { source: 'file', ref: kb, confidence: 'high' } } }, warnings: [] });
  for (const l of layers) if (l.data?.statusLine) occ.push({ id: occurrenceId('setting', l.file, 'statusLine'), kind: 'setting', name: 'statusLine', key: resourceKey('setting', `${l.file}:statusLine`), scope: l.scope, projectRoot: l.projectRoot, path: l.file, configFile: l.file,
    meta: { type: l.data.statusLine.type, command: String(l.data.statusLine.command ?? '').slice(0, 200) }, status: { installed: 'yes', enabled: 'yes', listing: 'unknown', effective: 'yes', evidence: { installed: { source: 'settings', ref: l.file, confidence: 'high' } } }, warnings: [] });

  // 7. Công tắc: skillOverrides (không áp cho skill plugin marketplace) + deny
  for (const o of occ) {
    if ((o.kind === 'skill' || o.kind === 'command') && !(o.pluginId && !o.pluginId.endsWith('@skills-dir'))) {
      const ov = overrides.get(o.name.toLowerCase()) ?? overrides.get(o.invocation?.slice(1).toLowerCase() ?? '');
      if (ov) {
        o.meta.skillOverride = ov.value;
        if (ov.value === 'off') { o.status.enabled = 'no'; o.status.listing = 'hidden'; }
        else if (ov.value === 'name-only') o.status.listing = 'name-only';
        else if (ov.value === 'user-invocable-only') o.status.listing = 'hidden';
        o.status.evidence.override = { source: 'settings', ref: ov.file, confidence: 'high' };
      }
    }
    if ((o.kind === 'skill' || o.kind === 'command') && denies.skills.has(o.invocation?.slice(1).toLowerCase() ?? '')) o.status.enabled = 'no';
    if (o.kind === 'agent' && denies.agents.has(o.invocation?.slice(1).toLowerCase() ?? '')) o.status.enabled = 'no';
    if (o.kind === 'skill' && o.meta['disable-model-invocation'] === true && o.status.listing === 'unknown') o.status.listing = 'hidden';
  }

  // 8. Bản nào có hiệu lực (resolver theo loại) + quan hệ che/trùng
  rels.push(...resolveEffective(occ));

  // 9. Mức dùng + danh sách thật
  let listingInfo: Catalog['listing'];
  if (opts.usage !== false) {
    const u = scanUsage(configDir, claudeJson, opts.cacheDir);
    if (u.listing) {
      const names = new Set(u.listing.names), full = new Set(u.listing.withDesc), cut = new Set(u.listing.truncated ?? []);
      listingInfo = { at: u.listing.at, total: u.listing.names.length, withDescription: u.listing.withDesc.length - (u.listing.truncated ?? []).length, truncated: (u.listing.truncated ?? []).length, nameOnly: u.listing.names.length - u.listing.withDesc.length, chars: u.listing.chars, source: `transcript skill_listing (${u.listing.cwd ?? '?'})` };
      for (const o of occ) {
        if (o.kind !== 'skill' && o.kind !== 'command') continue;
        if (o.status.listing !== 'unknown') continue;
        const n = o.invocation!.slice(1).toLowerCase();
        // Skill cấp project chỉ nạp trong project đó: danh sách ghi ở chỗ khác thì không kết luận được.
        const sameWorld = !o.projectRoot || o.scope === 'plugin' || (u.listing.cwd ?? '').startsWith(o.projectRoot);
        if (!sameWorld && !names.has(n)) continue;
        o.status.listing = cut.has(n) ? 'truncated' : full.has(n) ? 'full' : names.has(n) ? 'name-only' : 'hidden';
        o.status.evidence.listing = { source: 'transcript', ref: `skill_listing ${u.listing.at}`, confidence: o.scope === 'project' ? 'low' : 'medium' };
      }
    }
    // MCP/connector chỉ thấy trong transcript (claude.ai): thêm như món scope claude_ai.
    const knownMcp = new Set(occ.filter((o) => o.kind === 'mcp').map((o) => o.name.toLowerCase()));
    const connectors = new Map<string, Set<string>>();
    for (const t of u.mcpTools) {
      const server = t.split('__')[1] ?? '';
      if (server.startsWith('claude_ai_')) (connectors.get(server) ?? connectors.set(server, new Set()).get(server)!).add(t.split('__')[2] ?? '');
    }
    for (const [server, tools] of connectors) {
      if (knownMcp.has(server.toLowerCase())) continue;
      const authed = ![...tools].every((t) => /authenticate/i.test(t));
      occ.push({
        id: `cai-${server}`, kind: 'mcp', name: server.replace(/^claude_ai_/, '').replace(/_/g, ' '), key: `mcp:${server.toLowerCase()}`,
        invocation: `mcp__${server}__*`, scope: 'claude_ai', path: 'claude.ai', meta: { tools: [...tools].sort(), authed, transport: 'remote' },
        status: { installed: 'yes', enabled: authed ? 'yes' : 'no', listing: 'unknown', effective: 'yes', evidence: { installed: { source: 'transcript', ref: 'deferred_tools_delta', confidence: 'medium' } } },
        warnings: authed ? [] : ['connector chưa đăng nhập — chỉ có tool authenticate'],
      });
    }
    // 26/12: skill CÓ SẴN trong Claude Code (dataviz, simplify, loop…) — không có file trên máy nên quét thư mục không thấy,
    // nhưng nằm trong danh sách skill Claude thật sự nhận được. Thêm như món scope 'managed' (bản nhà sản xuất).
    if (u.listing) {
      const known = new Set(occ.filter((o) => o.kind === 'skill' || o.kind === 'command').flatMap((o) => { const n = o.invocation!.slice(1).toLowerCase(); return [n, n.split(':').pop()!, o.name.toLowerCase()]; }));
      for (const n of u.listing.names) {
        if (known.has(n) || known.has(n.split(':').pop()!)) continue;
        if (n.includes(':')) continue; // tên plugin:skill mà không thấy file = plugin đã gỡ/đổi tên — bỏ, không bịa
        occ.push({
          id: `builtin-${n}`, kind: 'skill', name: n, key: `skill:/${n}`, invocation: `/${n}`, description: u.listing.descs?.[n],
          scope: 'managed', path: 'built-in', meta: { builtin: true },
          status: { installed: 'yes', enabled: 'yes', listing: u.listing.withDesc.includes(n) ? 'full' : 'name-only', effective: 'yes', evidence: { installed: { source: 'transcript', ref: 'skill_listing', confidence: 'medium' } } },
          warnings: [],
        });
      }
    }
    const now = opts.now ?? Date.now();
    for (const o of occ) {
      const k = o.kind === 'command' ? `skill:${o.invocation}` : o.kind === 'skill' ? `skill:${o.invocation}` : o.kind === 'agent' ? `agent:${o.invocation}` : o.kind === 'mcp' ? `mcp:${(o.invocation?.split('__')[1] ?? o.name).toLowerCase()}` : o.kind === 'hook' ? `hook:${o.meta.event}` : undefined;
      if (!k) continue;
      const a = u.hits.get(k.toLowerCase().replace(/^hook:(.*)$/, (_, e) => `hook:${String(o.meta.event)}`));
      const life = o.kind === 'skill' || o.kind === 'command' ? u.lifetime.get(o.invocation!.slice(1).toLowerCase()) : undefined;
      const typed = a?.typed ?? 0, auto = a?.auto ?? 0;
      const count = Math.max(typed + auto, life?.count ?? 0);
      const last = [a?.last, life?.last].filter(Boolean).sort().pop();
      const installedAt = typeof o.meta.installedAt === 'string' ? o.meta.installedAt : undefined;
      o.usage = {
        typed, auto, lifetime: life?.count, lastUsed: last, firstUsed: a?.first,
        weekly: a ? lastWeeks(a.weeks, 12, new Date(now)) : undefined,
        verdict: o.kind === 'hook' ? 'unknown' : verdict(count, last, installedAt, now),
      };
    }
  }

  let claudeVersion: string | undefined;
  if (opts.useCli) try { claudeVersion = execFileSync('claude', ['--version'], { encoding: 'utf8', timeout: 5000 }).trim(); } catch { /* không có claude CLI */ }

  const seen = new Set<string>();
  for (const o of occ) { if (seen.has(o.id)) warn(`trùng id ${o.id} (${o.kind} ${o.path})`); seen.add(o.id); }
  return { scannedAt: new Date(opts.now ?? Date.now()).toISOString(), claudeVersion, configDir, occurrences: occ, relationships: rels, warnings, listing: listingInfo };
}
