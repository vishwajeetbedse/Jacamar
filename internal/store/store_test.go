// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

package store

import (
	"path/filepath"
	"testing"

	"github.com/jacamar-oss/jacamar/internal/score"
)

func TestStoreRoundTrip(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "jacamar.db")
	st, err := Open(dbPath)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	defer st.Close()

	if err := st.Ping(); err != nil {
		t.Fatalf("Ping: %v", err)
	}

	issue := score.Issue{ID: "I_1", Title: "Sample", Repo: score.RepoMetrics{NameWithOwner: "acme/repo"}}
	if err := st.UpsertBookmark(issue, "check later"); err != nil {
		t.Fatalf("UpsertBookmark: %v", err)
	}
	list, err := st.ListBookmarks()
	if err != nil || len(list) != 1 || !list[0].Bookmarked {
		t.Fatalf("unexpected bookmarks: %+v err=%v", list, err)
	}
	if err := st.DeleteBookmark("I_1"); err != nil {
		t.Fatalf("DeleteBookmark: %v", err)
	}

	if err := st.AddHidden("repo", "acme/noisy"); err != nil {
		t.Fatalf("AddHidden: %v", err)
	}
	hidden, err := st.ListHidden()
	if err != nil || len(hidden) != 1 {
		t.Fatalf("unexpected hidden: %+v err=%v", hidden, err)
	}
	if err := st.DeleteHidden("repo", "acme/noisy"); err != nil {
		t.Fatalf("DeleteHidden: %v", err)
	}
}
