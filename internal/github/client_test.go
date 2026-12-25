// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

package github

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestSearchSingleflightAndCache(t *testing.T) {
	fixture, err := os.ReadFile(filepath.Join("..", "..", "testdata", "github", "search_response.json"))
	if err != nil {
		t.Fatalf("read fixture: %v", err)
	}
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		time.Sleep(25 * time.Millisecond)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write(fixture)
	}))
	defer srv.Close()

	cli := NewClient("test-token", srv.URL, 5*time.Second)
	req := SearchRequest{Languages: []string{"Go"}, Labels: []string{"good first issue"}, LabelOp: "or", State: "open"}

	var wg sync.WaitGroup
	for i := 0; i < 10; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := cli.Search(context.Background(), req); err != nil {
				t.Errorf("Search failed: %v", err)
			}
		}()
	}
	wg.Wait()

	if got := calls.Load(); got != 1 {
		t.Fatalf("expected singleflight to collapse 10 calls into 1, got %d", got)
	}

	res, err := cli.Search(context.Background(), req)
	if err != nil || !res.Cached {
		t.Fatalf("expected cached response, cached=%v err=%v", res.Cached, err)
	}
}

func TestTokenRequired(t *testing.T) {
	cli := NewClient("", "", time.Minute)
	if _, err := cli.Search(context.Background(), SearchRequest{}); err != ErrTokenRequired {
		t.Fatalf("expected ErrTokenRequired, got %v", err)
	}
}
