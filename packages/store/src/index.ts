// Lưu catalog: ~/.claude-atlas/atlas.db (node:sqlite) + catalog.json mới nhất. Không đụng thư mục Claude.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import type { Catalog, Occurrence } from '@atlas/core';

export const atlasHome = () => process.env.ATLAS_HOME || join(homedir(), '.claude-atlas');

export interface ScanDiff { added: Occurrence[]; removed: Occurrence[]; changed: Occurrence[] }

export class Store {
  db: DatabaseSync;
  dir: string;
  constructor(dir = atlasHome()) {
    this.dir = dir;
    mkdirSync(dir, { recursive: true });
    this.db = new DatabaseSync(join(dir, 'atlas.db'));
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS scan_runs (id INTEGER PRIMARY KEY, at TEXT, claude_version TEXT, n INTEGER, summary TEXT);
      CREATE TABLE IF NOT EXISTS occurrences (id TEXT PRIMARY KEY, kind TEXT, name TEXT, key TEXT, invocation TEXT, scope TEXT,
        plugin_id TEXT, project_root TEXT, description TEXT, content_hash TEXT, json TEXT, first_seen TEXT, last_seen TEXT);
      CREATE TABLE IF NOT EXISTS usage_events (scan_id INTEGER, occurrence_id TEXT, typed INTEGER, auto INTEGER, last_used TEXT);
      CREATE TABLE IF NOT EXISTS action_log (id INTEGER PRIMARY KEY, at TEXT, json TEXT);
      CREATE VIRTUAL TABLE IF NOT EXISTS fts USING fts5(id UNINDEXED, name, invocation, description, body);
    `);
  }

  /** Ghi một lần quét. Trả về khác biệt so với lần trước (feed "Thay đổi từ lần trước"). */
  save(cat: Catalog): ScanDiff {
    const prev = new Map<string, { hash: string | null }>(
      (this.db.prepare('SELECT id, content_hash AS hash FROM occurrences').all() as any[]).map((r) => [r.id, { hash: r.hash }]));
    const now = new Set(cat.occurrences.map((o) => o.id));
    const diff: ScanDiff = { added: [], removed: [], changed: [] };
    for (const o of cat.occurrences) {
      const p = prev.get(o.id);
      if (!p) diff.added.push(o);
      else if ((p.hash ?? null) !== (o.contentHash ?? null)) diff.changed.push(o);
    }
    const removedIds = [...prev.keys()].filter((id) => !now.has(id));
    for (const id of removedIds) {
      const row = this.db.prepare('SELECT json FROM occurrences WHERE id = ?').get(id) as any;
      if (row) diff.removed.push(JSON.parse(row.json));
    }
    this.db.exec('BEGIN');
    try {
      const run = this.db.prepare('INSERT INTO scan_runs (at, claude_version, n, summary) VALUES (?, ?, ?, ?)')
        .run(cat.scannedAt, cat.claudeVersion ?? null, cat.occurrences.length, JSON.stringify({ added: diff.added.length, removed: diff.removed.length, changed: diff.changed.length, warnings: cat.warnings.length }));
      const scanId = Number(run.lastInsertRowid);
      const up = this.db.prepare(`INSERT INTO occurrences VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, name=excluded.name, key=excluded.key, invocation=excluded.invocation, scope=excluded.scope,
        plugin_id=excluded.plugin_id, project_root=excluded.project_root, description=excluded.description, content_hash=excluded.content_hash,
        json=excluded.json, last_seen=excluded.last_seen`);
      const ue = this.db.prepare('INSERT INTO usage_events VALUES (?,?,?,?,?)');
      this.db.exec('DELETE FROM fts');
      const fi = this.db.prepare('INSERT INTO fts VALUES (?,?,?,?,?)');
      for (const o of cat.occurrences) {
        up.run(o.id, o.kind, o.name, o.key, o.invocation ?? null, o.scope, o.pluginId ?? null, o.projectRoot ?? null, o.description ?? null, o.contentHash ?? null, JSON.stringify(o), cat.scannedAt, cat.scannedAt);
        if (o.usage) ue.run(scanId, o.id, o.usage.typed, o.usage.auto, o.usage.lastUsed ?? null);
        fi.run(o.id, o.name, o.invocation ?? '', `${o.description ?? ''} ${o.whenToUse ?? ''}`, '');
      }
      for (const id of removedIds) this.db.prepare('DELETE FROM occurrences WHERE id = ?').run(id);
      this.db.exec('COMMIT');
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
    writeFileSync(join(this.dir, 'catalog.json'), JSON.stringify(cat));
    // Feed "Thay đổi từ lần trước": chỉ ghi đè khi lần quét này thật sự có thay đổi.
    const brief = (o: Occurrence) => ({ id: o.id, kind: o.kind, name: o.invocation ?? o.name, where: o.pluginId ?? o.projectRoot ?? o.scope });
    if (diff.added.length + diff.removed.length + diff.changed.length)
      writeFileSync(join(this.dir, 'lastdiff.json'), JSON.stringify({ at: cat.scannedAt, added: diff.added.map(brief), removed: diff.removed.map(brief), changed: diff.changed.map(brief) }));
    return diff;
  }

  lastDiff(): any {
    const f = join(this.dir, 'lastdiff.json');
    return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : undefined;
  }

  latest(): Catalog | undefined {
    const f = join(this.dir, 'catalog.json');
    return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : undefined;
  }

  runs(limit = 10) {
    return this.db.prepare('SELECT * FROM scan_runs ORDER BY id DESC LIMIT ?').all(limit);
  }
}
