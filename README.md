# Jacamar

Open-source GitHub issue finder that surfaces unclaimed, well-scoped issues in actively maintained repositories.

## Overview

Finding a worthwhile open-source issue usually takes more time than writing the patch. Issues are often already claimed informally in comments, tied to an open pull request, authored by bots, or sitting in repositories that rarely merge external contributions.

Jacamar queries GitHub's GraphQL API, checks assignees, linked pull requests, and claim comments, scores repositories on recent merge activity, and gives you a multi-page keyboard-friendly interface to browse, filter, bookmark, and verify issues before you start working on them.

When `GITHUB_TOKEN` is not set, live GitHub searches are disabled and an explicit offline sample dataset (`DEMO DATA`) can be loaded to explore the interface.

## Features

- **Multi-page interface** — Dedicated views for Issues, Issue Details, Repositories, Repository Details, Saved items, and Settings.
- **Claim and PR checks** — Flags assignees, closing pull requests, cross-referenced pull requests, and common claim comments.
- **Flexible filtering** — Filter by up to 4 languages, `OR`/`AND` labels, excluded labels, star/fork thresholds, license, recent push window, org or `owner/repo`, and status (`Any`, `Fresh`, `30d+`).
- **Multiple views** — Switch between List, Table, and Grouped by Repository layouts on the Issues page.
- **Pre-flight live check** — Re-verify a single issue directly against GitHub (`Check live` via `GET /api/verify`) bypassing cache.
- **Saved state** — Bookmark issues with personal notes, save reusable filter views, hide issues, or mute repositories in local SQLite (WAL mode).
- **Productivity tools** — `Cmd/Ctrl+K` command palette, keyboard navigation, bulk save/hide selection, undo toasts, shareable URL-synced filters, and CSV/JSON export (with formula-injection neutralization).
- **Honest repository metrics** — Uses public GitHub metrics only: stars, forks, watchers, reactions, external PR merges, and last push date. Does not fabricate or require private repository traffic views.

## Getting Started

### Prerequisites

- Node.js 22+ (uses built-in `node:sqlite`)
- A public read-only GitHub personal access token (no private repository scopes needed)

Optional: Go 1.22+ if you want to run or develop the Go server skeleton in `cmd/` and `internal/`.

### Local Development

1. Clone the repository and install dependencies:

   ```bash
   git clone <your-repo-url>
   cd jacamar
   npm install
   ```

2. Configure environment variables:

   ```bash
   cp .env.example .env
   ```

   Set `GITHUB_TOKEN` in `.env` (or export it in your shell).

3. Start the development server:

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`.

### Build, Typecheck, and Tests

```bash
npm test        # Run unit tests (scoring, query builder, markdown parser, exports, SQLite store, GitHub client)
npm run lint    # Run TypeScript typechecking (tsc --noEmit)
npm run build   # Build the production frontend bundle into dist/
npm start       # Run the production Express server (node server.ts)
```

### Go Server Skeleton

An early Go single-binary implementation is included alongside the web app:

```bash
export GITHUB_TOKEN="ghp_your_public_readonly_token"
go run ./cmd/server
```

By default it listens on `http://localhost:8080`.

## Pages

| Route | Description |
| :--- | :--- |
| `/` | Filterable issues feed with List, Table, and By Repo views, bulk actions, and export |
| `/issues/:id` | Full issue reader with rendered Markdown, claim audit, score breakdown, live check, and notes |
| `/repos` | Repositories directory aggregated from loaded issues, sortable by pulse, untouched count, merged PRs, or stars |
| `/repos/:owner/:name` | Repository metrics, mute toggle, and issues grouped by status |
| `/saved` | Bookmarked issues with inline notes, export controls, and saved filter views |
| `/settings` | Display defaults, muted repositories, hidden issues, scoring reference, shortcuts, and instance status |

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `Cmd+K` / `Ctrl+K` | Open command palette |
| `/` | Focus issue search input |
| `j` / `k` | Move selection down / up |
| `Enter` | Open selected issue |
| `b` | Bookmark / unbookmark selected issue |
| `x` / `Shift+X` | Hide issue / mute repository |
| `o` | Open selected issue on GitHub |
| `Esc` | Close command palette |

## Configuration

| Variable | Default | Description |
| :--- | :--- | :--- |
| `GITHUB_TOKEN` | _(empty)_ | Public read-only GitHub PAT used server-side for GraphQL requests |
| `PORT` | `3000` (Node) / `8080` (Go) | HTTP server listen port |
| `HOST` | `127.0.0.1` (private mode) / `0.0.0.0` (public mode) | HTTP bind address; override explicitly only when needed |
| `JACAMAR_DB` | `jacamar.db` | SQLite database file path |
| `JACAMAR_SOURCE_URL` | `https://github.com/jacamar-oss/jacamar` | Source repository link displayed in the footer and Settings |
| `JACAMAR_PUBLIC_MODE` | `false` (Node) / `true` (Docker) | Enables Node per-IP rate limiting and disables saved-state APIs for public deployments |
| `LOG_FORMAT` | `text` | Server log format (`text` or `json`) |

## Project Structure

```text
.
├── server.ts            # Express server, API routes, security headers, Vite middleware
├── src/
│   ├── App.tsx          # History API router and shared client state
│   ├── components/      # Shell, FilterRail, CommandPalette, MarkdownView, ScoreBars, StatusLabel
│   ├── pages/           # IssuesPage, IssueDetailPage, ReposPage, RepoDetailPage, SavedPage, SettingsPage
│   ├── lib/             # Scoring, query sanitization, Markdown AST parser, repo aggregation, CSV/JSON export
│   └── server/          # GitHub GraphQL client and SQLite WAL store
├── cmd/server/          # Go server entry point
├── internal/            # Go scoring, query, GitHub client, and SQLite packages
├── docs/                # Architecture, scoring methodology, API reference, self-hosting, troubleshooting
└── testdata/            # Sample GitHub response fixtures
```

## Documentation

- [Architecture](docs/architecture.md)
- [Scoring Methodology](docs/scoring-methodology.md)
- [API Reference](docs/api-reference.md)
- [Self-Hosting](docs/self-hosting.md)
- [Troubleshooting](docs/troubleshooting.md)

## Contributing

Contributions are welcome. Please read:

- [CONTRIBUTING.md](CONTRIBUTING.md)
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- [SECURITY.md](SECURITY.md)
- [SUPPORT.md](SUPPORT.md)

## License

Licensed under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)**. See [LICENSE](LICENSE) for full terms. Modified instances served over a network must set `JACAMAR_SOURCE_URL` to their corresponding source repository.
