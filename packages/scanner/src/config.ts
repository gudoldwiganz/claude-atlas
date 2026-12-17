// Settings (mọi scope) · MCP (mọi scope) · Hook (mọi kiểu). Chỉ đọc, che bí mật.
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { occurrenceId, resourceKey } from '@atlas/core';
import type { Occurrence, ScopeType, Tri } from '@atlas/core';
import { readJson, maskServer } from './util.ts';

export interface SettingsLayer { scope: ScopeType; file: string; projectRoot?: string; data: any }

/** Thứ tự ưu tiên thấp → cao: user < project < local < managed (managed thắng tất). */
export function loadSettingsLayers(configDir: string, projects: string[], managedFile: string | undefined, warn: (w: string) => void): SettingsLayer[] {
  const layers: SettingsLayer[] = [];
  const add = (scope: ScopeType, file: string, projectRoot?: string) => {
    const r = readJson(file);
    if (r.ok) layers.push({ scope, file, projectRoot, data: r.value });
    else if (!r.missing) warn(`không đọc được ${file}: ${r.error}`);
  };
  add('user', join(configDir, 'settings.json'));
  add('user', join(configDir, 'settings.local.json'));
  for (const p of projects) {
    add('project', join(p, '.claude', 'settings.json'), p);
    add('local', join(p, '.claude', 'settings.local.json'), p);
  }
  if (managedFile) add('managed', managedFile);
  return layers;
}

/** skillOverrides gộp theo ưu tiên. Trả về map tên → giá trị kèm file khai báo. */
export function collectSkillOverrides(layers: SettingsLayer[]) {
  const out = new Map<string, { value: string; file: string; projectRoot?: string }>();
  for (const l of layers) {
    const so = l.data?.skillOverrides;
    if (so && typeof so === 'object') for (const [k, v] of Object.entries(so)) out.set(k.toLowerCase(), { value: String(v), file: l.file, projectRoot: l.projectRoot });
  }
  return out;
}

/** permissions.deny dạng Agent(x) / Skill(x). */
export function collectDenies(layers: SettingsLayer[]) {
  const agents = new Set<string>(), skills = new Set<string>();
  for (const l of layers) for (const rule of l.data?.permissions?.deny ?? []) {
    const m = String(rule).match(/^(Agent|Task|Skill)\(([^)\s]+)/);
    if (m) (m[1] === 'Skill' ? skills : agents).add(m[2].toLowerCase());
  }
  return { agents, skills };
}

/** enabledPlugins gộp theo ưu tiên (scope sau ghi đè scope trước). */
export function collectEnabledPlugins(layers: SettingsLayer[]) {
  const out = new Map<string, { on: boolean; file: string }>();
  for (const l of layers) {
    const ep = l.data?.enabledPlugins;
    if (ep && typeof ep === 'object') for (const [k, v] of Object.entries(ep)) out.set(k, { on: v === true, file: l.file });
  }
  return out;
}

function mcpItem(name: string, cfg: any, scope: ScopeType, file: string, enabled: Tri, extra: Partial<Occurrence> = {}): Occurrence {
  const meta = maskServer(cfg);
  const transport = cfg?.type ?? (cfg?.url ? 'http' : 'stdio');
  return {
    id: occurrenceId('mcp', file, `${scope}:${extra.projectRoot ?? ''}:${extra.pluginId ?? ''}:${name}`),
    kind: 'mcp',
    name,
    key: resourceKey('mcp', extra.pluginId ? `plugin:${extra.pluginId.split('@')[0]}:${name}` : name),
    invocation: `mcp__${extra.pluginId ? `plugin_${extra.pluginId.split('@')[0]}_` : ''}${name}__*`,
    description: cfg?.description,
    scope,
    path: file,
    configFile: file,
    meta: { ...meta, transport },
    status: {
      installed: 'yes', enabled, listing: 'unknown', effective: 'unknown',
      evidence: { installed: { source: 'settings', ref: file, confidence: 'high' } },
    },
    warnings: [],
    ...extra,
  };
}

export function scanMcp(claudeJson: any, claudeJsonPath: string, projects: string[], layers: SettingsLayer[], warn: (w: string) => void): Occurrence[] {
  const out: Occurrence[] = [];
  for (const [name, cfg] of Object.entries<any>(claudeJson?.mcpServers ?? {})) {
    // Server user có thể bị tắt riêng ở từng project (disabledMcpServers) — ghi vào meta, không coi là tắt toàn cục.
    const offIn = Object.entries<any>(claudeJson?.projects ?? {})
      .filter(([, p]) => (p?.disabledMcpServers ?? []).includes(name)).map(([k]) => k);
    const it = mcpItem(name, cfg, 'user', claudeJsonPath, 'yes');
    if (offIn.length) it.meta.disabledInProjects = offIn;
    out.push(it);
  }
  for (const [root, p] of Object.entries<any>(claudeJson?.projects ?? {})) {
    for (const [name, cfg] of Object.entries<any>(p?.mcpServers ?? {})) {
      const en: Tri = (p?.disabledMcpServers ?? []).includes(name) ? 'no' : 'yes';
      out.push(mcpItem(name, cfg, 'local', claudeJsonPath, en, { projectRoot: root }));
    }
  }
  const enableAll = layers.some((l) => l.data?.enableAllProjectMcpServers === true);
  for (const root of projects) {
    const f = join(root, '.mcp.json');
    const r = readJson(f);
    if (!r.ok) { if (!r.missing) warn(`.mcp.json hỏng: ${f}: ${r.error}`); continue; }
    const pj = claudeJson?.projects?.[root] ?? {};
    for (const [name, cfg] of Object.entries<any>(r.value?.mcpServers ?? {})) {
      // Server project cần anh duyệt: có trong enabled → yes, trong disabled → no, chưa duyệt → unknown.
      const en: Tri = (pj.disabledMcpjsonServers ?? []).includes(name) ? 'no'
        : enableAll || (pj.enabledMcpjsonServers ?? []).includes(name) ? 'yes' : 'unknown';
      out.push(mcpItem(name, cfg, 'project', f, en, { projectRoot: root }));
    }
  }
  return out;
}

export function scanPluginMcp(servers: Record<string, any>, file: string, pluginId: string, enabled: Tri): Occurrence[] {
  return Object.entries(servers ?? {}).map(([name, cfg]) => mcpItem(name, cfg, 'plugin', file, enabled, { pluginId }));
}

/** Hook: mỗi handler một món. Không chạy gì; chỉ kiểm script có tồn tại không. */
export function scanHooks(hooks: any, file: string, scope: ScopeType, enabled: Tri, extra: { projectRoot?: string; pluginId?: string; pluginRoot?: string } = {}): Occurrence[] {
  const out: Occurrence[] = [];
  if (!hooks || typeof hooks !== 'object') return out;
  for (const [event, groups] of Object.entries<any>(hooks)) {
    if (!Array.isArray(groups)) continue;
    groups.forEach((g, gi) => (g?.hooks ?? []).forEach((h: any, hi: number) => {
      const type = h?.type ?? 'command';
      const target: string = h?.command ?? h?.url ?? h?.prompt ?? h?.tool ?? '';
      const short = type === 'command' ? (target.match(/([\w.-]+\.(?:py|sh|js|ts|mjs|cjs|rb))/)?.[1] ?? target.split(/\s+/)[0]?.split('/').pop() ?? '') : type;
      const matcher = g?.matcher ? String(g.matcher) : '';
      const warnings: string[] = [];
      if (type === 'command') {
        const expanded = target.replace(/\$\{?CLAUDE_PLUGIN_ROOT\}?/g, extra.pluginRoot ?? '').replace(/\$\{?CLAUDE_PROJECT_DIR\}?/g, extra.projectRoot ?? '').replace(/^~/, process.env.HOME ?? '~');
        const script = expanded.match(/(\/[^\s"']+\.(?:py|sh|js|ts|mjs|cjs|rb))/)?.[1];
        if (script && !existsSync(script)) warnings.push(`script không tồn tại: ${script}`);
      }
      const h8 = createHash('sha1').update(target).digest('hex').slice(0, 8);
      out.push({
        id: occurrenceId('hook', file, `${extra.projectRoot ?? ''}:${event}:${gi}:${hi}`),
        kind: 'hook',
        name: `${event}${matcher ? ` (${matcher})` : ''} · ${short}`,
        key: resourceKey('hook', `${scope}:${extra.pluginId ?? ''}:${event}:${matcher}:${h8}`),
        invocation: event,
        scope, projectRoot: extra.projectRoot, pluginId: extra.pluginId,
        path: file, configFile: file,
        meta: { event, matcher, type, timeout: h?.timeout, target: type === 'http' ? target : target.slice(0, 300) },
        status: { installed: 'yes', enabled, listing: 'unknown', effective: 'yes', evidence: { installed: { source: 'settings', ref: file, confidence: 'high' } } },
        warnings,
      });
    }));
  }
  return out;
}
