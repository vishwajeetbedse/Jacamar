# Changelog

All notable changes to **Jacamar** are documented in this file following [Keep a Changelog](https://keepachangelog.com/) and [Semantic Versioning](https://semver.org/).

## [0.1.0] - Unreleased

### Added
- Phase 0 repository skeleton, governance docs, CI/release workflows, and AGPL-3.0 §13 compliance footer.
- Phase 1 scoring engine (`internal/score` and `src/lib/score.ts`) covering bot detection, meta/epic detection, claim-comment regex, Clarity, Maintainer Pulse, and Opportunity scoring.
- GitHub GraphQL client with `singleflight`, bounded TTL cache, semaphore concurrency (`<= 2`), `Retry-After` handling, and cache-bypassing `verify`.
- SQLite WAL persistence for bookmarks and hidden issues/muted repos.
- Bento Creme UI with keyboard-first triage and explicit `DEMO DATA` mode when `GITHUB_TOKEN` is absent.
