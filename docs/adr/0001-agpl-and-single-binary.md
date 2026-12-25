# ADR 0001: AGPL-3.0 Licensing and Single-Binary Architecture

## Decision
1. License Jacamar under `AGPL-3.0-only` so modified network-hosted deployments contribute improvements back under Section 13.
2. Target a single deployable Go binary with embedded web assets and SQLite WAL storage for zero external infrastructure in Phase 1.

## Consequences
- Every deployment exposes `JACAMAR_SOURCE_URL` in the UI footer and `/api/status`.
- Pure-Go `modernc.org/sqlite` eliminates CGO and external DB operations.
