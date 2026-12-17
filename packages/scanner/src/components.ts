// Đọc skill · command · agent · output style từ một thư mục (dùng chung cho user / project / plugin).
import { join, basename, extname, dirname } from 'node:path';
import { occurrenceId, resourceKey, contentHash } from '@atlas/core';
import type { Occurrence, ScopeType, Tri, Kind } from '@atlas/core';
import { readText, listDir, isDir, isFile, isBrokenLink, real, parseFrontmatter, str, estTokens, listFiles, gitRemote } from './util.ts';
import { lstatSync } from 'node:fs';

export interface Ctx {
  scope: ScopeType;
  projectRoot?: string;
  pluginId?: string;
  /** tên plugin dùng làm namespace khi gọi: /plugin:skill */
  pluginName?: string;
  /** plugin có đang bật không (yes/no/unknown); ngoài plugin = yes */
  enabled: Tri;
  configFile?: string;
}

function baseStatus(ctx: Ctx, ref: string): Occurrence['status'] {
  return {
    installed: 'yes',
    enabled: ctx.enabled,
    listing: 'unknown',
    effective: 'unknown',
    evidence: {
      installed: { source: 'file', ref, confidence: 'high' },
      ...(ctx.pluginId ? { enabled: { source: 'settings', ref: 'enabledPlugins', confidence: 'high' as const } } : {}),
    },
  };
}

const ns = (ctx: Ctx, name: string) => (ctx.pluginName ? `${ctx.pluginName}:${name}` : name);

function makeMarkdownItem(kind: Kind, file: string, fallbackName: string, ctx: Ctx, dirForFiles?: string): Occurrence {
  const text = readText(file) ?? '';
  const fm = parseFrontmatter(text);
  // Skill: Claude Code gọi theo TÊN THƯ MỤC; `name` trong frontmatter chỉ là tên hiển thị (listing ghi "gd-platformer (platformer)").
  // Agent/command/output style: dùng `name` nếu có.
  const display = str(fm.meta.name);
  const name = kind === 'skill' ? fallbackName : display ?? fallbackName;
  const desc = str(fm.meta.description);
  const when = str(fm.meta.when_to_use);
  const inv = kind === 'agent' ? `@${ns(ctx, name)}` : kind === 'output_style' ? name : `/${ns(ctx, name)}`;
  const rp = real(dirForFiles ?? file);
  const warnings: string[] = [];
  if (fm.error) warnings.push(fm.error);
  if ((kind === 'skill' || kind === 'agent') && !desc) warnings.push('thiếu description — Claude không biết khi nào dùng');
  const listed = `${desc ?? ''}${when ? ' ' + when : ''}`;
  if (listed.length > 1536) warnings.push(`mô tả + when_to_use dài ${listed.length} ký tự, bị cắt ở 1.536`);
  return {
    // id theo CHỖ KHAI BÁO (không theo đích symlink): cùng một skill symlink vào hai nơi là hai bản thể.
    id: occurrenceId(kind, dirForFiles ?? file),
    kind,
    name,
    key: resourceKey(kind, kind === 'agent' ? inv.slice(1) : kind === 'output_style' ? name : inv.slice(1)),
    invocation: inv,
    description: desc,
    whenToUse: when,
    scope: ctx.scope,
    projectRoot: ctx.projectRoot,
    pluginId: ctx.pluginId,
    path: dirForFiles ?? file,
    realPath: rp,
    origin: ctx.pluginId ? undefined : gitRemote(rp),
    contentHash: contentHash(text),
    // Ngày cài ≈ lúc chỗ khai báo xuất hiện (lstat: với symlink là lúc tạo link). Chỉ là ước tính.
    meta: { ...fm.meta, ...(kind === 'skill' && display && display !== fallbackName ? { displayName: display } : {}), outline: [...fm.body.matchAll(/^#{1,3}\s+(.+)$/gm)].map((m) => m[1].trim()).slice(0, 15), installedAt: (() => { try { return lstatSync(dirForFiles ?? file).birthtime.toISOString(); } catch { return undefined; } })() },
    tokens: { alwaysOn: estTokens(`${inv} ${listed}`), onInvoke: estTokens(fm.body), source: 'estimate' },
    files: dirForFiles ? listFiles(dirForFiles) : undefined,
    status: baseStatus(ctx, file),
    warnings,
  };
}

/** <dir>/<tên>/SKILL.md. Thư mục có .claude-plugin/plugin.json mà không có SKILL.md là plugin skills-dir — bỏ qua ở đây. */
export function scanSkillsDir(dir: string, ctx: Ctx, warn: (w: string) => void): Occurrence[] {
  const out: Occurrence[] = [];
  for (const n of listDir(dir)) {
    const d = join(dir, n);
    if (isBrokenLink(d)) { warn(`symlink hỏng: ${d}`); continue; }
    if (!isDir(d)) continue;
    const f = join(d, 'SKILL.md');
    if (!isFile(f)) continue;
    out.push(makeMarkdownItem('skill', f, n, ctx, d));
  }
  return out;
}

/** Command cũ: <dir>/**.md (thư mục con chỉ để gom, tên gọi vẫn là tên file). Có thể truyền thẳng một file. */
export function scanCommands(pathOrDir: string, ctx: Ctx): Occurrence[] {
  const files: string[] = [];
  const walk = (d: string, depth: number) => {
    for (const n of listDir(d)) {
      const p = join(d, n);
      if (isDir(p) && depth < 3) walk(p, depth + 1);
      else if (extname(n) === '.md') files.push(p);
    }
  };
  if (isFile(pathOrDir)) files.push(pathOrDir);
  else if (isDir(pathOrDir)) walk(pathOrDir, 0);
  return files.map((f) => makeMarkdownItem('command', f, basename(f, '.md'), ctx));
}

export function scanAgents(pathOrDir: string, ctx: Ctx): Occurrence[] {
  const files = isFile(pathOrDir) ? [pathOrDir]
    : listDir(pathOrDir).filter((n) => extname(n) === '.md').map((n) => join(pathOrDir, n));
  return files.map((f) => makeMarkdownItem('agent', f, basename(f, '.md'), ctx));
}

export function scanOutputStyles(dir: string, ctx: Ctx): Occurrence[] {
  return listDir(dir).filter((n) => extname(n) === '.md')
    .map((n) => makeMarkdownItem('output_style', join(dir, n), basename(n, '.md'), ctx));
}

export { dirname };
