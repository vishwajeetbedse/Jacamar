// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import { DatabaseSync } from 'node:sqlite';
import type { HiddenItem, HiddenKind, Issue, SavedPreset, SearchParams } from '../lib/types.ts';

export class JacamarStore {
  private readonly db: DatabaseSync;
  public readonly ftsAvailable: boolean;

  constructor(dbPath: string = 'jacamar.db') {
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS bookmarks (
        id           TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        notes        TEXT NOT NULL DEFAULT '',
        created_at   TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS hidden (
        kind       TEXT NOT NULL CHECK (kind IN ('issue', 'repo')),
        target     TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (kind, target)
      );

      CREATE TABLE IF NOT EXISTS saved_presets (
        id          TEXT PRIMARY KEY,
        name        TEXT NOT NULL,
        params_json TEXT NOT NULL,
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
      );
    `);

    this.ftsAvailable = this.checkFts5();
  }

  private checkFts5(): boolean {
    try {
      this.db.exec(`
        CREATE VIRTUAL TABLE IF NOT EXISTS _fts_probe USING fts5(content);
        DROP TABLE IF EXISTS _fts_probe;
      `);
      return true;
    } catch {
      return false;
    }
  }

  public ping(): boolean {
    const row = this.db.prepare('SELECT 1 AS ok').get() as { ok: number } | undefined;
    return row?.ok === 1;
  }

  public listBookmarks(): Issue[] {
    const rows = this.db
      .prepare('SELECT payload_json, notes FROM bookmarks ORDER BY created_at DESC')
      .all() as Array<{ payload_json: string; notes: string }>;

    const result: Issue[] = [];
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.payload_json) as Issue;
        result.push({ ...parsed, bookmarked: true, notes: row.notes || '' });
      } catch {
        // Skip corrupt legacy payloads without crashing read path
      }
    }
    return result;
  }

  public getBookmarkIds(): Set<string> {
    const rows = this.db.prepare('SELECT id FROM bookmarks').all() as Array<{ id: string }>;
    return new Set(rows.map((r) => r.id));
  }

  public upsertBookmark(issue: Issue, notes?: string): void {
    const cleanNotes = typeof notes === 'string' ? notes.slice(0, 4000) : null;
    const payload = JSON.stringify({ ...issue, bookmarked: true });
    if (cleanNotes !== null) {
      this.db
        .prepare(
          `INSERT INTO bookmarks (id, payload_json, notes, created_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, notes = excluded.notes`,
        )
        .run(issue.id, payload, cleanNotes, new Date().toISOString());
    } else {
      this.db
        .prepare(
          `INSERT INTO bookmarks (id, payload_json, notes, created_at)
           VALUES (?, ?, '', ?)
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json`,
        )
        .run(issue.id, payload, new Date().toISOString());
    }
  }

  public updateBookmarkNotes(id: string, notes: string): boolean {
    const result = this.db
      .prepare('UPDATE bookmarks SET notes = ? WHERE id = ?')
      .run(notes.slice(0, 4000), id) as { changes: number };
    return result.changes > 0;
  }

  public deleteBookmark(id: string): void {
    this.db.prepare('DELETE FROM bookmarks WHERE id = ?').run(id);
  }

  public listPresets(): SavedPreset[] {
    const rows = this.db
      .prepare(
        'SELECT id, name, params_json, created_at, updated_at FROM saved_presets ORDER BY updated_at DESC',
      )
      .all() as Array<{
      id: string;
      name: string;
      params_json: string;
      created_at: string;
      updated_at: string;
    }>;

    const presets: SavedPreset[] = [];
    for (const row of rows) {
      try {
        const params = JSON.parse(row.params_json) as SearchParams;
        presets.push({
          id: row.id,
          name: row.name,
          params,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        });
      } catch {
        // Skip corrupt legacy preset JSON without crashing read path
      }
    }
    return presets;
  }

  public upsertPreset(preset: SavedPreset): void {
    const paramsJson = JSON.stringify(preset.params);
    this.db
      .prepare(
        `INSERT INTO saved_presets (id, name, params_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           params_json = excluded.params_json,
           updated_at = excluded.updated_at`,
      )
      .run(preset.id, preset.name.slice(0, 80), paramsJson, preset.createdAt, preset.updatedAt);
  }

  public deletePreset(id: string): void {
    this.db.prepare('DELETE FROM saved_presets WHERE id = ?').run(id);
  }

  public listHidden(): HiddenItem[] {
    const rows = this.db
      .prepare('SELECT kind, target, created_at FROM hidden ORDER BY created_at DESC')
      .all() as Array<{ kind: HiddenKind; target: string; created_at: string }>;

    return rows.map((row) => ({
      kind: row.kind,
      target: row.target,
      createdAt: row.created_at,
    }));
  }

  public addHidden(kind: HiddenKind, target: string): void {
    this.db
      .prepare(
        `INSERT INTO hidden (kind, target, created_at)
         VALUES (?, ?, ?)
         ON CONFLICT(kind, target) DO NOTHING`,
      )
      .run(kind, target, new Date().toISOString());
  }

  public deleteHidden(kind: HiddenKind, target: string): void {
    this.db.prepare('DELETE FROM hidden WHERE kind = ? AND target = ?').run(kind, target);
  }

  public clearHidden(kind?: HiddenKind): void {
    if (kind === 'issue' || kind === 'repo') {
      this.db.prepare('DELETE FROM hidden WHERE kind = ?').run(kind);
    } else {
      this.db.prepare('DELETE FROM hidden').run();
    }
  }

  public close(): void {
    this.db.close();
  }
}
