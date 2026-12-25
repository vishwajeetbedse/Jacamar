// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import test from 'node:test';
import assert from 'node:assert/strict';
import { getIssueExcerpt, parseInlineTokens, parseMarkdownBlocks } from './markdown.ts';

test('parseInlineTokens parses code, strong, and safe http links while rejecting javascript links', () => {
  const tokens = parseInlineTokens(
    'Fix `parser` with **strict** checks via [docs](https://example.com) and [xss](javascript:alert(1)).',
  );
  assert.deepEqual(
    tokens.map((t) => t.type),
    ['text', 'code', 'text', 'strong', 'text', 'link', 'text'],
  );
  const linkToken = tokens.find((t) => t.type === 'link');
  assert.equal(linkToken?.type === 'link' ? linkToken.href : '', 'https://example.com');
});

test('parseMarkdownBlocks handles headings, fenced code, checklists, lists, quotes, and paragraphs', () => {
  const md = [
    '## Summary',
    'Handle empty payloads cleanly.',
    '',
    '```go',
    'return nil',
    '```',
    '',
    '- [x] Add test',
    '- [ ] Update docs',
    '',
    '- item one',
    '- item two',
    '',
    '> reproduced on Linux',
  ].join('\n');

  const blocks = parseMarkdownBlocks(md);
  assert.deepEqual(
    blocks.map((b) => b.type),
    ['heading', 'paragraph', 'codeblock', 'checklist', 'list', 'quote'],
  );
  assert.equal(blocks[2].type === 'codeblock' ? blocks[2].lang : '', 'go');
  assert.equal(blocks[3].type === 'checklist' ? blocks[3].items[0].checked : false, true);
  assert.equal(blocks[3].type === 'checklist' ? blocks[3].items[1].checked : true, false);
});

test('getIssueExcerpt strips markdown formatting and prefers readable paragraph text', () => {
  const excerpt = getIssueExcerpt('## Bug\n\nFix **timeout** in `fetchRepo` [here](https://example.com) when retrying.');
  assert.equal(excerpt, 'Fix timeout in fetchRepo here when retrying.');
});
