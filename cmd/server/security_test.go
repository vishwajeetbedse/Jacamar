package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestProtectPublicState(t *testing.T) {
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})

	for _, path := range []string{"/api/bookmarks", "/api/hidden"} {
		t.Run(path, func(t *testing.T) {
			handler := protectPublicState(next, true)
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
			if response.Code != http.StatusForbidden {
				t.Fatalf("public mode status = %d, want %d", response.Code, http.StatusForbidden)
			}
		})
	}

	t.Run("unrelated route remains available", func(t *testing.T) {
		handler := protectPublicState(next, true)
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/status", nil))
		if response.Code != http.StatusNoContent {
			t.Fatalf("status route = %d, want %d", response.Code, http.StatusNoContent)
		}
	})

	t.Run("private mode allows saved state", func(t *testing.T) {
		handler := protectPublicState(next, false)
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/bookmarks", nil))
		if response.Code != http.StatusNoContent {
			t.Fatalf("private mode status = %d, want %d", response.Code, http.StatusNoContent)
		}
	})

	t.Run("security headers disallow inline script and framing", func(t *testing.T) {
		handler := securityHeaders(next)
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/", nil))
		policy := response.Header().Get("Content-Security-Policy")
		if policy == "" || strings.Contains(policy, "'unsafe-inline'") || strings.Contains(policy, "'unsafe-eval'") || !strings.Contains(policy, "frame-ancestors 'none'") {
			t.Fatalf("unexpected Content-Security-Policy: %q", policy)
		}
	})
}

func TestListenHostDefaultsAndOverride(t *testing.T) {
	t.Setenv("HOST", "")
	if got := listenHost(false); got != "127.0.0.1" {
		t.Fatalf("private default host = %q, want 127.0.0.1", got)
	}
	if got := listenHost(true); got != "0.0.0.0" {
		t.Fatalf("public default host = %q, want 0.0.0.0", got)
	}

	t.Setenv("HOST", "192.0.2.1")
	if got := listenHost(false); got != "192.0.2.1" {
		t.Fatalf("configured host = %q, want 192.0.2.1", got)
	}
}
