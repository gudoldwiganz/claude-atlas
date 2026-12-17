// CLAUDE.md · CLAUDE.local.md · AGENTS.md · rules — kiểm kê, kích thước, cây @import. Chỉ đọc.
import { join, dirname, resolve, basename, extname } from 'node:path';
import { occurrenceId, resourceKey, contentHash } from '@atlas/core';
import type { Occurrence, ScopeType } from '@atlas/core';
import { readText, isFile, listDir, estTokens, real } from './util.ts';

function item(kind: 'instruction' | 'rule', file: string, scope: ScopeType, projectRoot?: string): Occurrence | undefined {
  const text = readText(file);
  if (text === undefined) return undefined;
  // @import: chuỗi "@đường/dẫn" ở đầu dòng hoặc sau khoảng trắng, ngoài code block.
  const noCode = text.replace(/```[\s\S]*?```/g, '');
  const imports = [...noCode.matchAll(/(?:^|\s)@((?:~\/|\.{0,2}\/)?[\w./-]+\.(?:md|txt))/g)].map((m) => m[1]);
  const resolved = imports.map((p) => {
    const abs = p.startsWith('~/') ? join(process.env.HOME ?? '', p.slice(2)) : resolve(dirname(file), p);
    return { ref: p, path: abs, exists: isFile(abs) };
  });
  const missing = resolved.filter((r) => !r.exists).map((r) => r.ref);
  return {
    id: occurrenceId(kind, real(file)), kind, name: basename(file),
    key: resourceKey(kind, `${scope}:${projectRoot ?? ''}:${file}`),
    scope, projectRoot, path: file, realPath: real(file), contentHash: contentHash(text),
    meta: { bytes: Buffer.byteLength(text), lines: text.split('\n').length, imports: resolved },
    tokens: { alwaysOn: kind === 'instruction' ? estTokens(text) : undefined, onInvoke: kind === 'rule' ? estTokens(text) : undefined, source: 'estimate' },
    status: { installed: 'yes', enabled: 'yes', listing: 'unknown', effective: 'yes', evidence: { installed: { source: 'file', ref: file, confidence: 'high' } } },
    warnings: missing.length ? [`@import không tìm thấy: ${missing.join(', ')}`] : [],
  };
}

export function scanInstructions(configDir: string, projects: string[]): Occurrence[] {
  const out: Occurrence[] = [];
  const push = (o?: Occurrence) => o && out.push(o);
  push(item('instruction', join(configDir, 'CLAUDE.md'), 'user'));
  for (const f of listDir(join(configDir, 'rules')).filter((n) => extname(n) === '.md')) push(item('rule', join(configDir, 'rules', f), 'user'));
  for (const p of projects) {
    for (const f of ['CLAUDE.md', '.claude/CLAUDE.md', 'AGENTS.md']) push(item('instruction', join(p, f), 'project', p));
    push(item('instruction', join(p, 'CLAUDE.local.md'), 'local', p));
    for (const f of listDir(join(p, '.claude', 'rules')).filter((n) => extname(n) === '.md')) push(item('rule', join(p, '.claude', 'rules', f), 'project', p));
  }
  return out;
}
