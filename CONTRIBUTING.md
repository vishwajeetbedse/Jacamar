# Contributing to Jacamar

Thank you for helping improve **Jacamar**! We welcome bug reports, documentation edits, UI polish, heuristic improvements, and Go/SQLite optimizations.

By contributing to this project, you agree that your contributions will be licensed under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)** and certify the [Developer Certificate of Origin (DCO)](https://developercertificate.org/) by signing off your commits (`git commit -s`).

## Code of Conduct

Participation in Jacamar is governed by our [Code of Conduct](CODE_OF_CONDUCT.md). Please read it before opening issues or PRs.

## Local Development Setup

### Prerequisites
- **Go 1.22+** (no CGO or Node.js required for Phase 1 MVP)
- Optional: a GitHub Personal Access Token with **no private scopes** (public read-only) exported as `GITHUB_TOKEN`

### Run Locally
```bash
git clone https://github.com/<your-org>/jacamar.git
cd jacamar
go mod tidy
export GITHUB_TOKEN="ghp_your_token_here"   # optional; Demo Data mode works without it
go run ./cmd/server
# Open http://localhost:8080
```

### Run Checks Before Opening a PR
```bash
gofmt -l .
go vet ./...
go test -race -cover ./...
```

## Project Conventions

- **Architecture:** Keep MVP dependencies minimal. Avoid adding external services (Redis, Postgres, etc.) to the default path.
- **UI Theme:** Follow the **Bento / Grid Creme design tokens** (`:root` variables). Do not hardcode random colors or drop contrast below WCAG 2.1 AA.
- **Security:** Never interpolate untrusted GitHub strings directly into HTML without escaping. Never log `GITHUB_TOKEN` or user cookies.
- **SPDX Headers:** Add `SPDX-FileCopyrightText` and `SPDX-License-Identifier: AGPL-3.0-only` to new source files.
- **Commits:** Use [Conventional Commits](https://www.conventionalcommits.org/) with DCO sign-off:
  ```bash
  git commit -s -m "feat(score): detect stale claim comments older than 30 days"
  ```
- **Branch Naming:** `feat/...`, `fix/...`, `docs/...`, `refactor/...`, `test/...`.

## Adding Heuristics or Changing Scoring Weights

1. Add sanitized fixture JSON under `testdata/github/` demonstrating the edge case.
2. Write table-driven unit tests in `internal/score/score_test.go`.
3. Update `docs/scoring-methodology.md` in the same PR so documentation matches behavior.

## Pull Request Checklist

- [ ] Linked to an existing issue (or briefly explained why for tiny fixes).
- [ ] Commits are signed off (`Signed-off-by:`).
- [ ] `gofmt`, `go vet`, and `go test -race ./...` pass.
- [ ] No new dependencies with AGPL-3.0-incompatible licenses.
- [ ] Documentation / `docs/` updated if behavior, env vars, or scoring changed.
- [ ] UI changes tested at desktop (`1280px+`) and mobile (`390px`) widths, keyboard nav still works.

## Review Process

Maintainers aim to give first feedback within **5 business days**. Small, focused PRs get reviewed and merged fastest.
