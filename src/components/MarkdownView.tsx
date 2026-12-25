// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { parseInlineTokens, parseMarkdownBlocks } from '../lib/markdown.ts';
import { isSafeHttpUrl } from '../lib/query.ts';

interface MarkdownViewProps {
  source: string;
}

function InlineText({ text }: { text: string }) {
  const tokens = parseInlineTokens(text);
  return (
    <>
      {tokens.map((tok, idx) => {
        if (tok.type === 'code') {
          return (
            <code
              key={idx}
              className="font-mono-code text-[12px] px-1 py-0.5 bg-[var(--surface-subtle)] border border-[var(--line)] rounded-[2px] text-[var(--ink)]"
            >
              {tok.value}
            </code>
          );
        }
        if (tok.type === 'strong') {
          return (
            <strong key={idx} className="font-semibold text-[var(--ink)]">
              {tok.value}
            </strong>
          );
        }
        if (tok.type === 'link') {
          if (isSafeHttpUrl(tok.href)) {
            return (
              <a
                key={idx}
                href={tok.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] underline underline-offset-2 hover:text-[var(--accent-hover)] break-words"
              >
                {tok.label}
              </a>
            );
          }
          return <span key={idx}>{tok.label}</span>;
        }
        return <span key={idx}>{tok.value}</span>;
      })}
    </>
  );
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard permission failures
    }
  };

  return (
    <div className="border border-[var(--line)] rounded-[4px] overflow-hidden bg-[#F7F7F8]">
      <div className="flex items-center justify-between px-3 py-1.5 bg-[var(--surface-subtle)] border-b border-[var(--line)]">
        <span className="font-mono-code text-[11px] text-[var(--muted)]">
          {lang || 'text'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-[var(--accent)]" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto font-mono-code text-[12px] leading-relaxed text-[var(--ink)] m-0">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownView({ source }: MarkdownViewProps) {
  const blocks = parseMarkdownBlocks(source);

  if (blocks.length === 0) {
    return (
      <p className="text-[13px] text-[var(--muted)] italic">
        No description body provided on this issue.
      </p>
    );
  }

  return (
    <div className="space-y-3 text-[13.5px] leading-[1.6] text-[var(--ink)]">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          if (block.level <= 2) {
            return (
              <h3
                key={idx}
                className="text-[15px] font-semibold tracking-tight text-[var(--ink)] pt-2 pb-1 border-b border-[var(--line)]"
              >
                <InlineText text={block.text} />
              </h3>
            );
          }
          return (
            <h4 key={idx} className="text-[13.5px] font-semibold text-[var(--ink)] pt-1">
              <InlineText text={block.text} />
            </h4>
          );
        }

        if (block.type === 'codeblock') {
          return <CodeBlock key={idx} lang={block.lang} code={block.code} />;
        }

        if (block.type === 'checklist') {
          return (
            <ul key={idx} className="space-y-1.5 pl-1 list-none m-0">
              {block.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={item.checked}
                    readOnly
                    aria-label={item.checked ? 'Completed task' : 'Open task'}
                    className="mt-1 w-3.5 h-3.5 accent-[#0D6E5D] rounded-[2px]"
                  />
                  <span className={item.checked ? 'text-[var(--muted)] line-through' : 'text-[var(--ink)]'}>
                    <InlineText text={item.text} />
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'list') {
          return (
            <ul key={idx} className="list-disc pl-5 space-y-1 m-0">
              {block.items.map((item, i) => (
                <li key={i}>
                  <InlineText text={item} />
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'quote') {
          return (
            <blockquote
              key={idx}
              className="pl-3 border-l-2 border-[var(--line-strong)] text-[var(--ink-secondary)] m-0"
            >
              <InlineText text={block.text} />
            </blockquote>
          );
        }

        return (
          <p key={idx} className="m-0 break-words">
            <InlineText text={block.text} />
          </p>
        );
      })}
    </div>
  );
}
