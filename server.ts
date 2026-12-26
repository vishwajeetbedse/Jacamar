// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { JacamarStore } from './src/server/store.ts';
import { rejectPublicStateAccess } from './src/server/publicMode.ts';
import { GitHubApiError, GitHubClient } from './src/server/github.ts';
import {
  DEFAULT_SEARCH_PARAMS,
  isSafeHttpUrl,
  sanitizeOwnerRepo,
  sanitizeToken,
} from './src/lib/query.ts';
import type {
  HiddenKind,
  Issue,
  IssueStateFilter,
  LabelOperator,
  OpportunityMode,
  SavedPreset,
  SearchParams,
  SortOption,
} from './src/lib/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const DB_PATH = process.env.JACAMAR_DB || 'jacamar.db';
const SOURCE_URL = isSafeHttpUrl(process.env.JACAMAR_SOURCE_URL || '')
  ? process.env.JACAMAR_SOURCE_URL!
  : 'https://github.com/jacamar-oss/jacamar';
const VERSION = '0.1.0';
const PUBLIC_MODE = process.env.JACAMAR_PUBLIC_MODE === 'true';
const HOST = process.env.HOST || (PUBLIC_MODE ? '0.0.0.0' : '127.0.0.1');

const store = new JacamarStore(DB_PATH);
const github = new GitHubClient({ token: process.env.GITHUB_TOKEN || '' });

function logStructured(level: 'info' | 'error', event: string, fields: Record<string, unknown>) {
  if (process.env.LOG_FORMAT === 'json') {
    console.log(JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields }));
  } else {
    console.log(`[${level}] ${event}`, fields);
  }
}

function parseCsv(raw: unknown, maxItems: number): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  return raw
    .split(',')
    .map((s) => sanitizeToken(s, 40))
    .filter(Boolean)
    .slice(0, maxItems);
}

function parseOptionalInt(raw: unknown): number | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function parseSearchParams(query: Request['query']): SearchParams {
  const modeRaw = typeof query.mode === 'string' ? query.mode : 'any';
  const mode: OpportunityMode =
    modeRaw === 'fresh' || modeRaw === 'forgotten' ? modeRaw : 'any';

  const labelOpRaw = typeof query.labelOp === 'string' ? query.labelOp : 'or';
  const labelOp: LabelOperator = labelOpRaw === 'and' ? 'and' : 'or';

  const stateRaw = typeof query.state === 'string' ? query.state : 'open';
  const state: IssueStateFilter =
    stateRaw === 'closed' || stateRaw === 'all' ? stateRaw : 'open';

  const sortRaw = typeof query.sort === 'string' ? query.sort : 'opportunity';
  const sort: SortOption =
    sortRaw === 'stars' ||
    sortRaw === 'forks' ||
    sortRaw === 'reactions' ||
    sortRaw === 'newest'
      ? sortRaw
      : 'opportunity';

  return {
    q: typeof query.q === 'string' ? query.q.slice(0, 120) : '',
    languages: parseCsv(query.languages, 4),
    labels: parseCsv(query.labels, 5),
    excludeLabels: parseCsv(query.excludeLabels, 4),
    labelOp,
    state,
    mode,
    sort,
    minStars: parseOptionalInt(query.minStars),
    maxStars: parseOptionalInt(query.maxStars),
    minForks: parseOptionalInt(query.minForks),
    maxForks: parseOptionalInt(query.maxForks),
    license: typeof query.license === 'string' ? sanitizeToken(query.license, 24) : '',
    pushedWithinDays: parseOptionalInt(query.pushedWithinDays),
    org: typeof query.org === 'string' ? sanitizeOwnerRepo(query.org) : '',
    repo: typeof query.repo === 'string' ? sanitizeOwnerRepo(query.repo) : '',
    hideBots: query.hideBots !== '0',
    hideMeta: query.hideMeta !== '0',
    hideClaimed: query.hideClaimed === '1',
    hideForks: query.hideForks !== '0',
    page: Math.max(1, parseOptionalInt(query.page) ?? DEFAULT_SEARCH_PARAMS.page),
    limit: Math.min(50, Math.max(1, parseOptionalInt(query.limit) ?? DEFAULT_SEARCH_PARAMS.limit)),
  };
}

// Simple in-memory per-IP token bucket for public mode
const rateBuckets = new Map<string, { tokens: number; updatedAt: number }>();
function checkRateLimit(req: Request, res: Response, next: NextFunction) {
  if (!PUBLIC_MODE) {
    next();
    return;
  }
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(ip) || { tokens: 30, updatedAt: now };
  const refill = ((now - bucket.updatedAt) / 1000) * 0.5;
  bucket.tokens = Math.min(30, bucket.tokens + refill);
  bucket.updatedAt = now;

  if (bucket.tokens < 1) {
    res.status(429).json({
      error: 'Too many requests. Please slow down briefly.',
      code: 'RATE_LIMITED',
    });
    return;
  }
  bucket.tokens -= 1;
  rateBuckets.set(ip, bucket);
  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const connectSrc =
      process.env.NODE_ENV === 'production'
        ? "connect-src 'self'"
        : "connect-src 'self' ws: wss:";
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; script-src 'self'; ${connectSrc}`,
    );
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/readyz', (_req, res) => {
    try {
      const ok = store.ping();
      if (ok) {
        res.json({ status: 'ready' });
      } else {
        res.status(503).json({ status: 'unavailable' });
      }
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  app.get('/api/status', (_req, res) => {
    const rate = github.getRateSnapshot();
    res.json({
      hasToken: github.hasToken,
      mode: 'live',
      rateRemaining: rate.remaining,
      rateCost: rate.cost,
      rateResetAt: rate.resetAt,
      version: VERSION,
      sourceUrl: SOURCE_URL,
      ftsAvailable: store.ftsAvailable,
      readOnly: PUBLIC_MODE,
    });
  });

  app.get('/api/search', checkRateLimit, async (req, res) => {
    const started = Date.now();
    try {
      const params = parseSearchParams(req.query);
      const bookmarkIds = PUBLIC_MODE ? new Set<string>() : store.getBookmarkIds();
      const hidden = PUBLIC_MODE ? [] : store.listHidden();
      const result = await github.search(params, bookmarkIds, hidden);
      logStructured('info', 'search', {
        source: result.meta.source,
        latency_ms: Date.now() - started,
        result_count: result.issues.length,
        rate_cost: result.meta.rateCost,
        rate_remaining: result.meta.rateRemaining,
        partial_errors: result.meta.partialErrors.length,
      });
      res.json(result);
    } catch (err) {
      if (err instanceof GitHubApiError) {
        res.status(err.statusCode).json({ error: err.message, code: err.machineCode });
        return;
      }
      logStructured('error', 'search_failed', { latency_ms: Date.now() - started });
      res.status(502).json({ error: 'Unable to complete GitHub search.', code: 'SEARCH_FAILED' });
    }
  });

  app.get('/api/verify', checkRateLimit, async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!id) {
      res.status(400).json({ error: 'Missing required id query parameter.', code: 'INVALID_ID' });
      return;
    }
    try {
      const verification = await github.verifyIssue(id);
      res.json(verification);
    } catch (err) {
      if (err instanceof GitHubApiError) {
        res.status(err.statusCode).json({ error: err.message, code: err.machineCode });
        return;
      }
      res.status(502).json({ error: 'Failed to verify issue state.', code: 'VERIFY_FAILED' });
    }
  });

  app.use('/api/bookmarks', rejectPublicStateAccess(PUBLIC_MODE));
  app.use('/api/presets', rejectPublicStateAccess(PUBLIC_MODE));
  app.use('/api/hidden', rejectPublicStateAccess(PUBLIC_MODE));

  app.get('/api/bookmarks', (_req, res) => {
    try {
      res.json({ issues: store.listBookmarks() });
    } catch {
      res.status(500).json({ error: 'Failed to load bookmarks.', code: 'STORE_ERROR' });
    }
  });

  app.post('/api/bookmarks', (req, res) => {
    const body = req.body as Partial<Issue> | undefined;
    if (
      !body ||
      typeof body.id !== 'string' ||
      !body.id.trim() ||
      typeof body.title !== 'string' ||
      !body.repo ||
      typeof body.repo.nameWithOwner !== 'string'
    ) {
      res.status(400).json({ error: 'Invalid issue payload for bookmark.', code: 'INVALID_PAYLOAD' });
      return;
    }
    try {
      store.upsertBookmark(body as Issue, typeof body.notes === 'string' ? body.notes : undefined);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to save bookmark.', code: 'STORE_ERROR' });
    }
  });

  app.patch('/api/bookmarks', (req, res) => {
    const body = req.body as { id?: unknown; notes?: unknown } | undefined;
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    const notes = typeof body?.notes === 'string' ? body.notes.slice(0, 4000) : null;
    if (!id || notes === null) {
      res.status(400).json({ error: 'Provide id and notes string.', code: 'INVALID_PAYLOAD' });
      return;
    }
    try {
      const updated = store.updateBookmarkNotes(id, notes);
      if (!updated) {
        res.status(404).json({ error: 'Bookmark not found.', code: 'NOT_FOUND' });
        return;
      }
      res.json({ ok: true, id, notes });
    } catch {
      res.status(500).json({ error: 'Failed to update bookmark notes.', code: 'STORE_ERROR' });
    }
  });

  app.delete('/api/bookmarks', (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!id) {
      res.status(400).json({ error: 'Missing required id query parameter.', code: 'INVALID_ID' });
      return;
    }
    try {
      store.deleteBookmark(id);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to remove bookmark.', code: 'STORE_ERROR' });
    }
  });

  app.get('/api/presets', (_req, res) => {
    try {
      res.json({ presets: store.listPresets() });
    } catch {
      res.status(500).json({ error: 'Failed to load presets.', code: 'STORE_ERROR' });
    }
  });

  app.post('/api/presets', (req, res) => {
    const body = req.body as { id?: unknown; name?: unknown; params?: unknown } | undefined;
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 80) : '';
    if (!name || !body?.params || typeof body.params !== 'object' || Array.isArray(body.params)) {
      res.status(400).json({
        error: 'Provide a preset name (max 80 chars) and valid params object.',
        code: 'INVALID_PAYLOAD',
      });
      return;
    }
    const rawParams = body.params as Record<string, unknown>;
    const normalized: SearchParams = {
      ...DEFAULT_SEARCH_PARAMS,
      q: typeof rawParams.q === 'string' ? rawParams.q.slice(0, 120) : '',
      languages: Array.isArray(rawParams.languages)
        ? rawParams.languages.filter((x): x is string => typeof x === 'string').slice(0, 4)
        : DEFAULT_SEARCH_PARAMS.languages,
      labels: Array.isArray(rawParams.labels)
        ? rawParams.labels.filter((x): x is string => typeof x === 'string').slice(0, 5)
        : [],
      excludeLabels: Array.isArray(rawParams.excludeLabels)
        ? rawParams.excludeLabels.filter((x): x is string => typeof x === 'string').slice(0, 4)
        : [],
      labelOp: rawParams.labelOp === 'and' ? 'and' : 'or',
      state:
        rawParams.state === 'closed' || rawParams.state === 'all' ? rawParams.state : 'open',
      mode:
        rawParams.mode === 'fresh' || rawParams.mode === 'forgotten' ? rawParams.mode : 'any',
      sort:
        rawParams.sort === 'stars' ||
        rawParams.sort === 'forks' ||
        rawParams.sort === 'reactions' ||
        rawParams.sort === 'newest'
          ? rawParams.sort
          : 'opportunity',
      minStars: typeof rawParams.minStars === 'number' && rawParams.minStars >= 0 ? Math.floor(rawParams.minStars) : null,
      maxStars: typeof rawParams.maxStars === 'number' && rawParams.maxStars >= 0 ? Math.floor(rawParams.maxStars) : null,
      minForks: typeof rawParams.minForks === 'number' && rawParams.minForks >= 0 ? Math.floor(rawParams.minForks) : null,
      maxForks: typeof rawParams.maxForks === 'number' && rawParams.maxForks >= 0 ? Math.floor(rawParams.maxForks) : null,
      license: typeof rawParams.license === 'string' ? sanitizeToken(rawParams.license, 24) : '',
      pushedWithinDays:
        typeof rawParams.pushedWithinDays === 'number' && rawParams.pushedWithinDays > 0
          ? Math.floor(rawParams.pushedWithinDays)
          : null,
      org: typeof rawParams.org === 'string' ? sanitizeOwnerRepo(rawParams.org) : '',
      repo: typeof rawParams.repo === 'string' ? sanitizeOwnerRepo(rawParams.repo) : '',
      hideBots: rawParams.hideBots !== false,
      hideMeta: rawParams.hideMeta !== false,
      hideClaimed: rawParams.hideClaimed === true,
      hideForks: rawParams.hideForks !== false,
      page: 1,
      limit: 30,
    };
    const now = new Date().toISOString();
    const id =
      typeof body.id === 'string' && body.id.trim()
        ? body.id.trim().slice(0, 64)
        : `preset_${randomUUID().slice(0, 12)}`;
    const preset: SavedPreset = { id, name, params: normalized, createdAt: now, updatedAt: now };
    try {
      store.upsertPreset(preset);
      res.json({ preset });
    } catch {
      res.status(500).json({ error: 'Failed to save preset.', code: 'STORE_ERROR' });
    }
  });

  app.delete('/api/presets', (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!id) {
      res.status(400).json({ error: 'Missing required id query parameter.', code: 'INVALID_ID' });
      return;
    }
    try {
      store.deletePreset(id);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete preset.', code: 'STORE_ERROR' });
    }
  });

  app.get('/api/hidden', (_req, res) => {
    try {
      res.json({ items: store.listHidden() });
    } catch {
      res.status(500).json({ error: 'Failed to load hidden list.', code: 'STORE_ERROR' });
    }
  });

  app.post('/api/hidden', (req, res) => {
    const body = req.body as { kind?: unknown; target?: unknown } | undefined;
    const kind = body?.kind === 'issue' || body?.kind === 'repo' ? (body.kind as HiddenKind) : null;
    const target = typeof body?.target === 'string' ? body.target.trim().slice(0, 140) : '';
    if (!kind || !target) {
      res.status(400).json({
        error: 'Provide kind ("issue" or "repo") and target string.',
        code: 'INVALID_PAYLOAD',
      });
      return;
    }
    try {
      store.addHidden(kind, target);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to update hidden list.', code: 'STORE_ERROR' });
    }
  });

  app.delete('/api/hidden', (req, res) => {
    const clearAll = req.query.all === '1';
    const kind =
      req.query.kind === 'issue' || req.query.kind === 'repo'
        ? (req.query.kind as HiddenKind)
        : null;
    if (clearAll) {
      try {
        store.clearHidden(kind ?? undefined);
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Failed to clear hidden items.', code: 'STORE_ERROR' });
      }
      return;
    }
    const target = typeof req.query.target === 'string' ? req.query.target.trim() : '';
    if (!kind || !target) {
      res.status(400).json({
        error: 'Provide kind ("issue" or "repo") and target query parameters.',
        code: 'INVALID_QUERY',
      });
      return;
    }
    try {
      store.deleteHidden(kind, target);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to restore item.', code: 'STORE_ERROR' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      res.type('html').send(indexHtml);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, HOST, () => {
    logStructured('info', 'jacamar_started', {
      port: PORT,
      has_token: github.hasToken,
      fts_available: store.ftsAvailable,
      version: VERSION,
    });
  });

  const shutdown = () => {
    server.close(() => {
      store.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  store.close();
  process.exit(1);
});
