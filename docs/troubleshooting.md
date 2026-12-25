# Troubleshooting

- **HTTP `428 Precondition Required` on `/api/search`:** Set `GITHUB_TOKEN` to a fine-grained or classic PAT with zero private scopes for public repositories, or click **Load Sample Issues** for explicit `DEMO DATA` preview.
- **Why are repository views not shown?** GitHub's Traffic API returns `403` without push access. Jacamar surfaces Stars, Forks, Watchers, Reactions, External PRs Merged, and Maintainer Pulse instead.
- **Why do live star/fork filters only apply inside the fetched batch?** GitHub's `type:ISSUE` search index does not reliably honor `stars:`/`forks:` qualifiers. Phase 2's local SQLite FTS5 index solves this globally.
