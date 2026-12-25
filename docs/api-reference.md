# API Reference

When the Node server runs with `JACAMAR_PUBLIC_MODE=true`, bookmark, preset, and hidden-list
endpoints return `403 PUBLIC_MODE_READ_ONLY`. The Go server denies bookmark and hidden-list
endpoints in public mode. Saved state is disabled to prevent cross-visitor access.

All errors return `{ "error": "message", "code": "MACHINE_CODE" }`.

- `GET /api/status` — Engine status, token presence, rate-limit snapshot, version, and AGPL-3.0 `sourceUrl`.
- `GET /api/search?q=&languages=&labels=&excludeLabels=&labelOp=or|and&state=open&mode=any|fresh|forgotten&sort=opportunity&minStars=&minForks=&license=&pushedWithinDays=&org=&repo=&hideBots=1&hideMeta=1&hideClaimed=0` — Returns `{ issues, meta }` (`428` if `GITHUB_TOKEN` absent).
- `GET /api/verify?id=<nodeID>` — Live cache-bypassing pre-flight check against GitHub GraphQL `node(id)`.
- `GET /api/bookmarks` | `POST /api/bookmarks` | `DELETE /api/bookmarks?id=<nodeID>`
- `GET /api/hidden` | `POST /api/hidden` | `DELETE /api/hidden?kind=issue|repo&target=<val>`
- `GET /healthz` | `GET /readyz`
