# Self-Hosting Guide

## Docker Compose
```bash
GITHUB_TOKEN=ghp_your_public_readonly_token \
JACAMAR_PUBLIC_MODE=true \
JACAMAR_SOURCE_URL=https://github.com/your-org/jacamar \
docker compose up -d
```

Public mode denies reads and writes to bookmarks, presets, and hidden lists so one visitor
cannot access or alter another visitor's saved data. Saved state is therefore unavailable
in public deployments. Compose publishes to `127.0.0.1` by default; put the service behind
an authenticated reverse proxy before changing `JACAMAR_BIND_ADDRESS` to expose it outside
the host. If private mode is required behind a proxy, set `HOST=0.0.0.0` in the container and
ensure the published port is reachable only by that proxy.

## AGPL-3.0 Section 13 Compliance Checklist
- Always set `JACAMAR_SOURCE_URL` to the exact corresponding source repository/commit running on your server.
- Verify the footer `Source Code` link resolves publicly.
- Back up `jacamar.db` (plus `-wal` / `-shm` files if active) using SQLite online backup.
