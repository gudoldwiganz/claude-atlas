#!/usr/bin/env node
// atlas — CLI của Claude Atlas. Mốc 1: scan · stats · ls · show.
import { scan } from '@atlas/scanner';
import { Store, atlasHome } from '@atlas/store';
import type { Catalog, Occurrence } from '@atlas/core';

const args = process.argv.slice(2);
const cmd = args[0] ?? 'help';
const flag = (n: string) => args.includes(`--${n}`);
const opt = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const json = flag('json');

const C = process.stdout.isTTY && !json
  ? { b: (s: string) => `\x1b[1m${s}\x1b[0m`, d: (s: string) => `\x1b[2m${s}\x1b[0m`, g: (s: string) => `\x1b[32m${s}\x1b[0m`, y: (s: string) => `\x1b[33m${s}\x1b[0m`, r: (s: string) => `\x1b[31m${s}\x1b[0m`, c: (s: string) => `\x1b[36m${s}\x1b[0m` }
  : { b: (s: string) => s, d: (s: string) => s, g: (s: string) => s, y: (s: string) => s, r: (s: string) => s, c: (s: string) => s };

function load(): Catalog {
  const st = new Store();
  const c = st.latest();
  if (c && !flag('rescan')) return c;
  return doScan(st).cat;
}

function doScan(st = new Store()) {
  const t0 = Date.now();
  const cat = scan({ useCli: !flag('no-cli'), usage: !flag('no-usage'), cacheDir: atlasHome() });
  const diff = st.save(cat);
  return { cat, diff, ms: Date.now() - t0 };
}

const KIND_VI: Record<string, string> = { skill: 'skill', command: 'command', agent: 'agent', hook: 'hook', mcp: 'MCP', plugin: 'plugin', output_style: 'output style', lsp: 'LSP', instruction: 'CLAUDE.md', rule: 'rule' };
const where = (o: Occurrence) => o.pluginId ? `plugin ${o.pluginId}` : o.scope === 'project' || o.scope === 'local' ? `${o.scope} ${o.projectRoot?.split('/').slice(-2).join('/')}` : o.scope;
const listIcon = (o: Occurrence) => ({ full: C.g('●'), 'name-only': C.y('◐'), hidden: C.r('○'), unknown: C.d('·') })[o.status.listing];

function stats(cat: Catalog) {
  const by = (pred: (o: Occurrence) => boolean) => cat.occurrences.filter(pred).length;
  const kinds = ['skill', 'command', 'agent', 'hook', 'mcp', 'plugin', 'output_style', 'lsp', 'instruction', 'rule'];
  const rows = kinds.map((k) => {
    const all = cat.occurrences.filter((o) => o.kind === k);
    return { kind: k, total: all.length, user: all.filter((o) => o.scope === 'user').length, project: all.filter((o) => o.scope === 'project' || o.scope === 'local').length, plugin: all.filter((o) => o.scope === 'plugin').length, claude_ai: all.filter((o) => o.scope === 'claude_ai').length };
  }).filter((r) => r.total);
  const skills = cat.occurrences.filter((o) => (o.kind === 'skill' || o.kind === 'command'));
  const usedEver = skills.filter((o) => (o.usage?.typed ?? 0) + (o.usage?.auto ?? 0) + (o.usage?.lifetime ?? 0) > 0);
  const summary = {
    scannedAt: cat.scannedAt, claudeVersion: cat.claudeVersion, rows,
    plugins: { total: by((o) => o.kind === 'plugin'), enabled: by((o) => o.kind === 'plugin' && o.status.enabled === 'yes'), off: by((o) => o.kind === 'plugin' && o.status.enabled === 'no'), unknown: by((o) => o.kind === 'plugin' && o.status.enabled === 'unknown') },
    listing: cat.listing,
    skills: { total: skills.length, usedEver: usedEver.length, neverUsed: skills.length - usedEver.length,
      full: skills.filter((o) => o.status.listing === 'full').length, nameOnly: skills.filter((o) => o.status.listing === 'name-only').length, hidden: skills.filter((o) => o.status.listing === 'hidden').length },
    shadowed: by((o) => o.status.effective === 'no'),
    duplicates: cat.relationships.filter((r) => r.type === 'duplicate_of').length,
    warnings: cat.warnings.length + cat.occurrences.reduce((n, o) => n + o.warnings.length, 0),
  };
  if (json) return console.log(JSON.stringify(summary, null, 2));
  console.log(C.b(`\n🧭 Claude Atlas — tủ đồ của anh`) + C.d(`  (quét ${new Date(cat.scannedAt).toLocaleString('vi-VN')}${cat.claudeVersion ? ' · ' + cat.claudeVersion : ''})\n`));
  console.log(C.d('  loại            tổng   user  project  plugin  claude.ai'));
  for (const r of rows) console.log(`  ${(KIND_VI[r.kind] ?? r.kind).padEnd(14)} ${String(r.total).padStart(5)}  ${String(r.user).padStart(5)}  ${String(r.project).padStart(7)}  ${String(r.plugin).padStart(6)}  ${String(r.claude_ai).padStart(9)}`);
  console.log(`\n  plugin: ${summary.plugins.total} · bật ${C.g(String(summary.plugins.enabled))} · tắt ${summary.plugins.off} · chưa rõ ${summary.plugins.unknown}`);
  if (cat.listing) {
    const L = cat.listing;
    console.log(`\n  ${C.b('👻 Claude thấy gì')} ${C.d(`(danh sách thật ${L.at?.slice(0, 16).replace('T', ' ')} · ${L.chars.toLocaleString('vi-VN')} ký tự)`)}`);
    console.log(`     ${L.total} skill trong danh sách · ${C.g(L.withDescription + ' có mô tả')} · ${C.y(L.nameOnly + ' chỉ còn tên')} (${Math.round((L.nameOnly / L.total) * 100)}% vô hình)`);
  }
  console.log(`\n  skill + command: ${summary.skills.total} · từng dùng ${C.g(String(summary.skills.usedEver))} · chưa từng ${C.y(String(summary.skills.neverUsed))}`);
  console.log(`  bị bản khác che: ${summary.shadowed} · trùng nội dung: ${summary.duplicates} · cảnh báo: ${summary.warnings}\n`);
}

function ls(cat: Catalog) {
  let items = cat.occurrences;
  const k = opt('kind'); if (k) items = items.filter((o) => o.kind === k || (k === 'skill' && o.kind === 'command'));
  const s = opt('scope'); if (s) items = items.filter((o) => o.scope === s);
  const p = opt('plugin'); if (p) items = items.filter((o) => o.pluginId?.startsWith(p));
  if (flag('invisible')) items = items.filter((o) => o.status.listing === 'name-only' || o.status.listing === 'hidden');
  if (flag('unused')) items = items.filter((o) => o.usage && o.usage.verdict === 'drop');
  if (flag('used')) items = items.filter((o) => o.usage && o.usage.typed + o.usage.auto + (o.usage.lifetime ?? 0) > 0);
  if (flag('warnings')) items = items.filter((o) => o.warnings.length);
  const sort = opt('sort') ?? 'name';
  items = [...items].sort(sort === 'used' ? (a, b) => (b.usage?.typed ?? 0) + (b.usage?.auto ?? 0) + (b.usage?.lifetime ?? 0) - ((a.usage?.typed ?? 0) + (a.usage?.auto ?? 0) + (a.usage?.lifetime ?? 0)) : (a, b) => (a.invocation ?? a.name).localeCompare(b.invocation ?? b.name));
  if (json) return console.log(JSON.stringify(items.map((o) => ({ id: o.id, kind: o.kind, invocation: o.invocation ?? o.name, scope: where(o), listing: o.status.listing, enabled: o.status.enabled, effective: o.status.effective, usage: o.usage, description: o.description })), null, 2));
  for (const o of items) {
    const u = o.usage ? (o.usage.typed + o.usage.auto + (o.usage.lifetime ?? 0) ? C.g(`${o.usage.typed}✋ ${o.usage.auto}🤖${o.usage.lifetime ? ` ${o.usage.lifetime}∑` : ''}`) : C.d('chưa dùng')) : '';
    const off = o.status.enabled === 'no' ? C.r(' [tắt]') : o.status.effective === 'no' ? C.y(' [bị che]') : '';
    console.log(`${listIcon(o)} ${C.b((o.invocation ?? o.name).padEnd(42))} ${C.d((KIND_VI[o.kind] ?? o.kind).padEnd(10))} ${C.c(where(o).padEnd(28))} ${u}${off}`);
    if (flag('long') && o.description) console.log(`    ${C.d(o.description.slice(0, 150))}`);
  }
  console.log(C.d(`\n${items.length} món · ● có mô tả  ◐ chỉ tên  ○ ẩn  · chưa rõ · ✋ anh gõ · 🤖 Claude gọi · ∑ bộ đếm trọn đời`));
}

function show(cat: Catalog, q: string) {
  const ql = q.toLowerCase().replace(/^[\/@]/, '');
  const hits = cat.occurrences.filter((o) => (o.invocation ?? '').toLowerCase().replace(/^[\/@]/, '') === ql || o.name.toLowerCase() === ql);
  if (!hits.length) { console.log(`Không có món nào tên "${q}". Thử: atlas ls | grep ${q}`); process.exitCode = 1; return; }
  if (json) return console.log(JSON.stringify(hits, null, 2));
  for (const o of hits) {
    console.log(`\n${C.b(o.invocation ?? o.name)}  ${C.d(KIND_VI[o.kind] ?? o.kind)} · ${C.c(where(o))}${o.version ? C.d(' v' + o.version) : ''}`);
    if (o.description) console.log(`  ${o.description}`);
    if (o.whenToUse) console.log(`  ${C.d('khi nào dùng:')} ${o.whenToUse}`);
    const st = o.status;
    console.log(`  ${C.d('trạng thái:')} cài ${st.installed} · bật ${st.enabled} · hiệu lực ${st.effective} · Claude thấy ${st.listing}${o.meta.skillOverride ? ` (skillOverrides: ${o.meta.skillOverride})` : ''}`);
    if (o.usage) console.log(`  ${C.d('dùng:')} anh gõ ${o.usage.typed} · Claude gọi ${o.usage.auto}${o.usage.lifetime != null ? ` · trọn đời ${o.usage.lifetime}` : ''}${o.usage.lastUsed ? ` · lần cuối ${o.usage.lastUsed.slice(0, 10)}` : ''} · phán: ${o.usage.verdict}${o.usage.weekly ? `  ${spark(o.usage.weekly)}` : ''}`);
    if (o.tokens) console.log(`  ${C.d('token:')} luôn nạp ~${o.tokens.alwaysOn ?? '?'} · khi gọi ~${o.tokens.onInvoke ?? '?'} ${C.d(`(${o.tokens.source === 'cli' ? 'claude plugin details' : 'ước tính'})`)}`);
    for (const k of ['allowed-tools', 'tools', 'model', 'argument-hint', 'event', 'matcher', 'type', 'transport', 'command', 'url', 'envKeys']) if (o.meta[k] != null) console.log(`  ${C.d(k + ':')} ${JSON.stringify(o.meta[k])}`);
    console.log(`  ${C.d('file:')} ${o.path}${o.realPath && o.realPath !== o.path ? C.d(' → ' + o.realPath) : ''}`);
    if (o.origin) console.log(`  ${C.d('nguồn gốc:')} ${o.origin}`);
    if (o.files?.length) console.log(`  ${C.d('file bên trong:')} ${o.files.slice(0, 12).join(' · ')}${o.files.length > 12 ? ' …' : ''}`);
    const rel = cat.relationships.filter((r) => r.from === o.id || r.to === o.id);
    const nameOf = (id: string) => { const x = cat.occurrences.find((y) => y.id === id); return x ? `${x.invocation ?? x.name} (${where(x)})` : id; };
    for (const r of rel.filter((r) => r.type !== 'contains' || r.from === o.id).slice(0, 30))
      console.log(`  ${C.d(r.type + ':')} ${r.from === o.id ? '→ ' + nameOf(r.to) : '← ' + nameOf(r.from)}`);
    const parent = rel.find((r) => r.type === 'contains' && r.to === o.id);
    if (parent) console.log(`  ${C.d('thuộc:')} ${nameOf(parent.from)}`);
    for (const w of o.warnings) console.log(`  ${C.y('⚠ ' + w)}`);
  }
}

const spark = (a: number[]) => { const m = Math.max(...a, 1); return a.map((v) => (v ? '▁▂▃▄▅▆▇█'[Math.min(7, Math.floor((v / m) * 7))] : '·')).join(''); };

switch (cmd) {
  case 'scan': {
    const { cat, diff, ms } = doScan();
    if (json) console.log(JSON.stringify({ n: cat.occurrences.length, ms, added: diff.added.length, removed: diff.removed.length, changed: diff.changed.length, warnings: cat.warnings }, null, 2));
    else {
      console.log(`✅ Quét xong ${cat.occurrences.length} món trong ${(ms / 1000).toFixed(1)} s · mới ${diff.added.length} · bỏ ${diff.removed.length} · đổi ${diff.changed.length}`);
      if (cat.warnings.length) console.log(C.y(`⚠ ${cat.warnings.length} cảnh báo:\n  `) + cat.warnings.slice(0, 15).join('\n  '));
      stats(cat);
    }
    break;
  }
  case 'stats': stats(load()); break;
  case 'ls': ls(load()); break;
  case 'show': show(load(), args[1] ?? ''); break;
  default:
    console.log(`🧭 atlas — tủ đồ Claude Code của anh

  atlas scan [--no-cli] [--no-usage]   quét lại (chỉ đọc), lưu vào ${atlasHome()}
  atlas stats                          tổng quan: có gì · Claude thấy gì · dùng gì
  atlas ls [--kind skill|agent|hook|mcp|plugin] [--scope user|project|plugin|claude_ai]
           [--plugin <tên>] [--invisible] [--unused] [--used] [--warnings] [--sort used] [--long]
  atlas show <tên | /lệnh | @agent>    xem chi tiết một món
  thêm --json vào mọi lệnh để lấy dữ liệu máy đọc`);
}
