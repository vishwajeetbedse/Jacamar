// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

package main

import (
	"context"
	"encoding/json"
	"errors"
	"io/fs"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	jacamar "github.com/jacamar-oss/jacamar"
	"github.com/jacamar-oss/jacamar/internal/github"
	"github.com/jacamar-oss/jacamar/internal/score"
	"github.com/jacamar-oss/jacamar/internal/store"
)

const version = "0.1.0"

func envOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func main() {
	port := envOr("PORT", "8080")
	dbPath := envOr("JACAMAR_DB", "jacamar.db")
	sourceURL := envOr("JACAMAR_SOURCE_URL", "https://github.com/jacamar-oss/jacamar")
	token := os.Getenv("GITHUB_TOKEN")
	publicMode := strings.EqualFold(strings.TrimSpace(os.Getenv("JACAMAR_PUBLIC_MODE")), "true")

	st, err := store.Open(dbPath)
	if err != nil {
		slog.Error("failed to open sqlite store", "err", err)
		os.Exit(1)
	}
	defer st.Close()

	gh := github.NewClient(token, "", 3*time.Minute)
	mux := http.NewServeMux()

	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, _ *http.Request) {
		if err := st.Ping(); err != nil {
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "unavailable"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "ready"})
	})
	mux.HandleFunc("GET /api/status", func(w http.ResponseWriter, _ *http.Request) {
		rate := gh.Rate()
		writeJSON(w, http.StatusOK, map[string]any{
			"hasToken":      gh.HasToken(),
			"mode":          "live",
			"rateRemaining": rate.Remaining,
			"rateCost":      rate.Cost,
			"rateResetAt":   rate.ResetAt,
			"version":       version,
			"sourceUrl":     sourceURL,
			"readOnly":      publicMode,
		})
	})
	mux.HandleFunc("GET /api/search", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		req := github.SearchRequest{
			Q:             q.Get("q"),
			Languages:     splitCSV(q.Get("languages")),
			Labels:        splitCSV(q.Get("labels")),
			ExcludeLabels: splitCSV(q.Get("excludeLabels")),
			LabelOp:       q.Get("labelOp"),
			State:         q.Get("state"),
			Mode:          q.Get("mode"),
			Org:           q.Get("org"),
			Repo:          q.Get("repo"),
		}
		res, err := gh.Search(r.Context(), req)
		if errors.Is(err, github.ErrTokenRequired) {
			writeJSON(w, http.StatusPreconditionRequired, map[string]string{"error": err.Error(), "code": "TOKEN_REQUIRED"})
			return
		}
		if err != nil {
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": err.Error(), "code": "UPSTREAM_ERROR"})
			return
		}
		writeJSON(w, http.StatusOK, res)
	})
	mux.HandleFunc("GET /api/bookmarks", func(w http.ResponseWriter, _ *http.Request) {
		items, err := st.ListBookmarks()
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to load bookmarks", "code": "STORE_ERROR"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"issues": items})
	})
	mux.HandleFunc("POST /api/bookmarks", func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
		var issue score.Issue
		if err := json.NewDecoder(r.Body).Decode(&issue); err != nil || issue.ID == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid bookmark payload", "code": "INVALID_PAYLOAD"})
			return
		}
		if err := st.UpsertBookmark(issue, ""); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to save bookmark", "code": "STORE_ERROR"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	})
	mux.HandleFunc("DELETE /api/bookmarks", func(w http.ResponseWriter, r *http.Request) {
		id := strings.TrimSpace(r.URL.Query().Get("id"))
		if id == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id required", "code": "INVALID_ID"})
			return
		}
		if err := st.DeleteBookmark(id); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to delete bookmark", "code": "STORE_ERROR"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	})
	mux.HandleFunc("GET /api/hidden", func(w http.ResponseWriter, _ *http.Request) {
		items, err := st.ListHidden()
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to load hidden list", "code": "STORE_ERROR"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"items": items})
	})
	mux.HandleFunc("POST /api/hidden", func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
		var body struct {
			Kind   string `json:"kind"`
			Target string `json:"target"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Target == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid hidden payload", "code": "INVALID_PAYLOAD"})
			return
		}
		if err := st.AddHidden(body.Kind, body.Target); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error(), "code": "INVALID_KIND"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	})
	mux.HandleFunc("DELETE /api/hidden", func(w http.ResponseWriter, r *http.Request) {
		kind := r.URL.Query().Get("kind")
		target := r.URL.Query().Get("target")
		if kind == "" || target == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "kind and target required", "code": "INVALID_QUERY"})
			return
		}
		if err := st.DeleteHidden(kind, target); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to restore item", "code": "STORE_ERROR"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	})

	sub, _ := fs.Sub(jacamar.WebFS, "web")
	fileServer := http.FileServer(http.FS(sub))
	mux.Handle("/", fileServer)

	handler := securityHeaders(protectPublicState(mux, publicMode))
	srv := &http.Server{
		Addr:              net.JoinHostPort(listenHost(publicMode), port),
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
	}

	go func() {
		slog.Info("jacamar server listening", "port", port, "has_token", gh.HasToken())
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("server error", "err", err)
			os.Exit(1)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
}

func listenHost(publicMode bool) string {
	if host := strings.TrimSpace(os.Getenv("HOST")); host != "" {
		return host
	}
	if publicMode {
		return "0.0.0.0"
	}
	return "127.0.0.1"
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; style-src 'self'; script-src 'self'")
		next.ServeHTTP(w, r)
	})
}

func protectPublicState(next http.Handler, publicMode bool) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if publicMode && (r.URL.Path == "/api/bookmarks" || r.URL.Path == "/api/hidden") {
			writeJSON(w, http.StatusForbidden, map[string]string{
				"error": "saved data is disabled in public mode",
				"code":  "PUBLIC_MODE_READ_ONLY",
			})
			return
		}
		next.ServeHTTP(w, r)
	})
}

func splitCSV(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	var out []string
	for _, p := range parts {
		if trimmed := strings.TrimSpace(p); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
