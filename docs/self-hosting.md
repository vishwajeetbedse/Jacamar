# Self-Hosting Guide

## Docker Compose
```bash
GITHUB_TOKEN=ghp_your_public_readonly_token \
JACAMAR_SOURCE_URL=https://github.com/your-org/jacamar \
docker compose up -d
```

## AGPL-3.0 Section 13 Compliance Checklist
- Always set `JACAMAR_SOURCE_URL` to the exact corresponding source repository/commit running on your server.
- Verify the footer `Source Code` link resolves publicly.
- Back up `jacamar.db` (plus `-wal` / `-shm` files if active) using SQLite online backup.
