# Architecture

Jacamar runs as a single self-contained binary with zero external database or cache requirements in Phase 1.

## Request Lifecycle
1. Browser sends same-origin requests to `/api/search`, `/api/verify`, `/api/bookmarks`, `/api/hidden`, and `/api/status`.
2. In live mode, multi-language queries (max 4) fan out through a bounded semaphore (`<= 2` concurrent GraphQL POST requests), coalesced by `singleflight` and cached in memory with a bounded TTL.
3. Partial upstream failures return successful shards without caching the incomplete result.
4. Bookmarks and hidden issues/muted repos persist locally in SQLite WAL mode.

## GitHub Platform Realities
- No public Traffic API views (`403` without push access) — Jacamar uses Stars, Forks, Watchers, Reactions, External PRs Merged, and Maintainer Pulse.
- Always uses GraphQL `search(type: ISSUE)` in Phase 1 to hydrate repo metrics and `CROSS_REFERENCED_EVENT` PR links in one round-trip.
- Keeps generated search strings `<= 250` bytes.
