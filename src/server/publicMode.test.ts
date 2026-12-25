import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { rejectPublicStateAccess } from './publicMode.ts';

test('public mode denies saved-state routes without exposing stored data', async (t) => {
  const app = express();
  app.get('/api/bookmarks', rejectPublicStateAccess(true), (_req, res) => {
    res.json({ issues: [{ id: 'private' }] });
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const response = await fetch(`http://127.0.0.1:${address.port}/api/bookmarks`);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {
    error: 'Saved data is disabled in public mode.',
    code: 'PUBLIC_MODE_READ_ONLY',
  });
});

test('private mode allows saved-state routes', async (t) => {
  const app = express();
  app.get('/api/bookmarks', rejectPublicStateAccess(false), (_req, res) => {
    res.json({ issues: [] });
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const response = await fetch(`http://127.0.0.1:${address.port}/api/bookmarks`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { issues: [] });
});
