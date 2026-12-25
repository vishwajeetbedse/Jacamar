// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

package store

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"time"

	"github.com/jacamar-oss/jacamar/internal/score"
	_ "modernc.org/sqlite"
)

type HiddenItem struct {
	Kind      string `json:"kind"`
	Target    string `json:"target"`
	CreatedAt string `json:"createdAt"`
}

type Store struct {
	db *sql.DB
}

func Open(path string) (*Store, error) {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	pragmas := `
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
	`
	if _, err := db.Exec(pragmas); err != nil {
		_ = db.Close()
		return nil, err
	}
	return &Store{db: db}, nil
}

func (s *Store) Ping() error  { return s.db.Ping() }
func (s *Store) Close() error { return s.db.Close() }

func (s *Store) UpsertBookmark(issue score.Issue, notes string) error {
	issue.Bookmarked = true
	b, err := json.Marshal(issue)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(
		`INSERT INTO bookmarks (id, payload_json, notes, created_at)
		 VALUES (?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, notes = excluded.notes`,
		issue.ID, string(b), notes, time.Now().UTC().Format(time.RFC3339),
	)
	return err
}

func (s *Store) DeleteBookmark(id string) error {
	_, err := s.db.Exec(`DELETE FROM bookmarks WHERE id = ?`, id)
	return err
}

func (s *Store) ListBookmarks() ([]score.Issue, error) {
	rows, err := s.db.Query(`SELECT payload_json FROM bookmarks ORDER BY created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []score.Issue
	for rows.Next() {
		var raw string
		if err := rows.Scan(&raw); err != nil {
			return nil, err
		}
		var item score.Issue
		if err := json.Unmarshal([]byte(raw), &item); err != nil {
			continue
		}
		item.Bookmarked = true
		out = append(out, item)
	}
	return out, rows.Err()
}

func (s *Store) AddHidden(kind, target string) error {
	if kind != "issue" && kind != "repo" {
		return fmt.Errorf("invalid hidden kind: %s", kind)
	}
	_, err := s.db.Exec(
		`INSERT INTO hidden (kind, target, created_at) VALUES (?, ?, ?)
		 ON CONFLICT(kind, target) DO NOTHING`,
		kind, target, time.Now().UTC().Format(time.RFC3339),
	)
	return err
}

func (s *Store) DeleteHidden(kind, target string) error {
	_, err := s.db.Exec(`DELETE FROM hidden WHERE kind = ? AND target = ?`, kind, target)
	return err
}

func (s *Store) ListHidden() ([]HiddenItem, error) {
	rows, err := s.db.Query(`SELECT kind, target, created_at FROM hidden ORDER BY created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []HiddenItem
	for rows.Next() {
		var h HiddenItem
		if err := rows.Scan(&h.Kind, &h.Target, &h.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, h)
	}
	return out, rows.Err()
}
