// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  EyeOff,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { MarkdownView } from '../components/MarkdownView.tsx';
import { ScoreBars } from '../components/ScoreBars.tsx';
import { StatusLabel } from '../components/StatusLabel.tsx';
import {
  formatCompactNumber,
  formatRelativeAge,
  safeGithubUrl,
  sanitizeHexColor,
} from '../lib/query.ts';
import type { Issue, VerifyResponse } from '../lib/types.ts';

interface IssueDetailPageProps {
  issueId: string;
  issues: Issue[];
  bookmarks: Issue[];
  demoMode: boolean;
  onNavigate: (path: string) => void;
  onToggleBookmark: (issue: Issue) => void;
  onSaveNote: (issue: Issue, note: string) => Promise<void>;
  onHideIssue: (issue: Issue) => void;
  onMuteRepo: (repo: string) => void;
  onVerifyLive: (issueId: string) => Promise<VerifyResponse | null>;
}

export function IssueDetailPage({
  issueId,
  issues,
  bookmarks,
  demoMode,
  onNavigate,
  onToggleBookmark,
  onSaveNote,
  onHideIssue,
  onMuteRepo,
  onVerifyLive,
}: IssueDetailPageProps) {
  const issue =
    issues.find((i) => i.id === issueId) || bookmarks.find((i) => i.id === issueId) || null;
  const bookmarkMatch = bookmarks.find((b) => b.id === issueId);

  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<VerifyResponse | null>(null);
  const [noteDraft, setNoteDraft] = useState(bookmarkMatch?.notes || '');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    setVerification(null);
    setNoteDraft(bookmarkMatch?.notes || '');
    setNoteSaved(false);
  }, [issueId, bookmarkMatch?.notes]);

  if (!issue) {
    return (
      <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-16 text-center space-y-3">
        <p className="text-[15px] font-semibold text-[var(--ink)]">Issue not found in current session</p>
        <p className="text-xs text-[var(--muted)]">
          This issue may have been filtered out or you reloaded a direct link before results loaded.
        </p>
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="px-3 py-1.5 text-xs font-medium bg-[var(--ink)] text-white rounded-[4px] cursor-pointer"
          >
            Back to issues
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/saved')}
            className="px-3 py-1.5 text-xs font-medium border border-[var(--line-strong)] bg-[var(--surface)] rounded-[4px] cursor-pointer"
          >
            Open saved
          </button>
        </div>
      </div>
    );
  }

  const indexInFeed = issues.findIndex((i) => i.id === issue.id);
  const prevIssue = indexInFeed > 0 ? issues[indexInFeed - 1] : null;
  const nextIssue =
    indexInFeed >= 0 && indexInFeed < issues.length - 1 ? issues[indexInFeed + 1] : null;
  const [owner, name] = issue.repo.nameWithOwner.split('/');

  const liveStatus = verification?.status || issue.status;
  const liveAssignees = verification?.assigneeCount ?? issue.assigneeCount;
  const liveClosing = verification?.closingPRCount ?? issue.closingPRCount;
  const liveCrossRef = verification?.crossRefPRCount ?? issue.crossRefPRCount;
  const liveClaim = verification?.hasClaimComment ?? issue.hasClaimComment;

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const res = await onVerifyLive(issue.id);
      if (res) setVerification(res);
    } finally {
      setVerifying(false);
    }
  };

  const handleSaveNote = async () => {
    setSavingNote(true);
    try {
      await onSaveNote(issue, noteDraft);
      setNoteSaved(true);
      window.setTimeout(() => setNoteSaved(false), 1800);
    } finally {
      setSavingNote(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(safeGithubUrl(issue.url));
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const commentPlural = issue.commentCount === 1 ? 'comment' : 'comments';

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Breadcrumb & prev/next */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1 hover:text-[var(--ink)] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Issues</span>
          </button>
          <span aria-hidden="true">/</span>
          <button
            type="button"
            onClick={() =>
              onNavigate(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`)
            }
            className="font-mono-code hover:text-[var(--accent)] hover:underline cursor-pointer"
          >
            {issue.repo.nameWithOwner}
          </button>
          <span aria-hidden="true">/</span>
          <span className="font-mono-code text-[var(--ink)]">#{issue.number}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!prevIssue}
            onClick={() => prevIssue && onNavigate(`/issues/${encodeURIComponent(prevIssue.id)}`)}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-[var(--line-strong)] bg-[var(--surface)] rounded-[4px] disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            disabled={!nextIssue}
            onClick={() => nextIssue && onNavigate(`/issues/${encodeURIComponent(nextIssue.id)}`)}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-[var(--line-strong)] bg-[var(--surface)] rounded-[4px] disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <StatusLabel status={liveStatus} />
          <span className="text-[var(--muted)]">·</span>
          <span className="text-[var(--muted)]">
            opened {formatRelativeAge(issue.createdAt)} by{' '}
            <span className="font-mono-code text-[var(--ink-secondary)]">{issue.author}</span>
          </span>
          <span className="text-[var(--muted)]">·</span>
          <span className="text-[var(--muted)] tabular-nums">
            {issue.commentCount} {commentPlural}
          </span>
          <span className="text-[var(--muted)]">·</span>
          <span className="text-[var(--muted)] tabular-nums">{issue.reactionCount} reactions</span>
        </div>

        <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-tight text-[var(--ink)] leading-snug">
          {issue.title}
        </h1>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <a
            href={safeGithubUrl(issue.url)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--ink)] text-white rounded-[4px] hover:bg-[#27272A]"
          >
            <span>Open on GitHub</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={() => onToggleBookmark(issue)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-[4px] cursor-pointer ${
              issue.bookmarked || bookmarkMatch
                ? 'bg-[var(--accent-tint)] border-[var(--accent)] text-[var(--accent)]'
                : 'bg-[var(--surface)] border-[var(--line-strong)] text-[var(--ink)] hover:border-[var(--ink)]'
            }`}
          >
            <Bookmark
              className="w-3.5 h-3.5"
              fill={issue.bookmarked || bookmarkMatch ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            <span>{issue.bookmarked || bookmarkMatch ? 'Saved' : 'Save bookmark'}</span>
          </button>
          <button
            type="button"
            onClick={handleVerify}
            disabled={verifying || demoMode}
            title={demoMode ? 'Live verification requires live GitHub mode' : 'Bypass cache and re-check live GitHub status'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--surface)] border border-[var(--line-strong)] rounded-[4px] hover:border-[var(--accent)] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{verifying ? 'Checking...' : 'Check live'}</span>
          </button>
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[var(--ink-secondary)] bg-[var(--surface)] border border-[var(--line-strong)] rounded-[4px] hover:text-[var(--ink)] cursor-pointer"
          >
            {copiedUrl ? (
              <>
                <Check className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                <span>URL copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy URL</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              onHideIssue(issue);
              onNavigate('/');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--gold)] cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hide</span>
          </button>
        </div>

        {verification && (
          <div className="px-3 py-2 bg-[var(--accent-tint)] border border-[#B9DDD6] rounded-[4px] text-xs text-[var(--ink)] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span>
              Verified live at {new Date(verification.checkedAt).toLocaleTimeString()}: state{' '}
              <strong className="font-mono-code">{verification.state}</strong>, status{' '}
              <strong className="font-mono-code">{verification.status}</strong>,{' '}
              {verification.assigneeCount} assignees, {verification.closingPRCount} closing PRs.
            </span>
          </div>
        )}
      </div>

      {/* Main 2-column body */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
        <div className="space-y-6 min-w-0">
          {/* Description */}
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
              <h2 className="text-xs font-semibold text-[var(--ink)]">Issue Description</h2>
              {issue.labels.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {issue.labels.map((lbl) => (
                    <span
                      key={lbl.name}
                      className="inline-flex items-center gap-1 font-mono-code text-[11px] text-[var(--muted)]"
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: `#${sanitizeHexColor(lbl.color)}` }}
                        aria-hidden="true"
                      />
                      {lbl.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <MarkdownView source={issue.body} />
          </section>

          {/* Comments */}
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] overflow-hidden">
            <div className="px-5 py-3 border-b border-[var(--line)] flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[var(--ink)]">
                Recent Comments ({issue.comments.length} shown of {issue.commentCount})
              </h2>
            </div>

            {issue.comments.length === 0 ? (
              <div className="px-5 py-8 text-xs text-[var(--muted)]">
                No comments on this issue yet — clean slate for contribution.
              </div>
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {issue.comments.map((comment, idx) => (
                  <div
                    key={idx}
                    className={`px-5 py-4 space-y-2 ${
                      comment.isClaim ? 'bg-[var(--amber-tint)]' : 'bg-[var(--surface)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-code font-medium text-[var(--ink)]">
                          {comment.author}
                        </span>
                        <span className="text-[var(--muted)] font-mono-code">
                          {formatRelativeAge(comment.createdAt)}
                        </span>
                      </div>
                      {comment.isClaim && (
                        <span className="font-mono-code text-[11px] font-medium text-[var(--gold)]">
                          claim signal detected
                        </span>
                      )}
                    </div>
                    <MarkdownView source={comment.body} />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Personal Notes */}
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] p-5 space-y-3">
            <h2 className="text-xs font-semibold text-[var(--ink)]">Notes</h2>
            <textarea
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              rows={3}
              maxLength={4000}
              placeholder="Add notes..."
              aria-label="Personal notes for this issue"
              className="wb-input w-full p-2.5 text-[13px] resize-y"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveNote}
                disabled={savingNote}
                className="px-3 py-1.5 text-xs font-medium bg-[var(--ink)] text-white rounded-[4px] hover:bg-[#27272A] cursor-pointer disabled:opacity-60"
              >
                {noteSaved ? 'Saved' : savingNote ? 'Saving...' : 'Save note'}
              </button>
            </div>
          </section>
        </div>

        {/* Right sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-[66px]">
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] p-4 space-y-4">
            <h2 className="text-xs font-semibold text-[var(--ink)] pb-2 border-b border-[var(--line)]">
              Score Breakdown
            </h2>
            <ScoreBars
              opportunityScore={issue.opportunityScore}
              pulseScore={issue.pulseScore}
              clarityScore={issue.clarityScore}
            />
          </section>

          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] p-4 space-y-2.5">
            <h2 className="text-xs font-semibold text-[var(--ink)] pb-2 border-b border-[var(--line)]">
              Claim Audit
            </h2>
            <dl className="space-y-1.5 text-xs m-0">
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">Assignees</dt>
                <dd className={`font-mono-code font-medium ${liveAssignees > 0 ? 'text-[var(--gold)]' : 'text-[var(--accent)]'}`}>
                  {liveAssignees}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">Closing PRs</dt>
                <dd className={`font-mono-code font-medium ${liveClosing > 0 ? 'text-[var(--gold)]' : 'text-[var(--accent)]'}`}>
                  {liveClosing}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">Cross-ref PRs</dt>
                <dd className={`font-mono-code font-medium ${liveCrossRef > 0 ? 'text-[var(--amber)]' : 'text-[var(--accent)]'}`}>
                  {liveCrossRef}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">Claim comment</dt>
                <dd className={`font-mono-code font-medium ${liveClaim ? 'text-[var(--gold)]' : 'text-[var(--accent)]'}`}>
                  {liveClaim ? 'detected' : 'none'}
                </dd>
              </div>
            </dl>
          </section>

          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] p-4 space-y-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
              <h2 className="text-xs font-semibold text-[var(--ink)]">Repository Health</h2>
              <button
                type="button"
                onClick={() =>
                  onNavigate(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`)
                }
                className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
              >
                View repo
              </button>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] leading-snug m-0">
              {issue.repo.description || 'No description provided.'}
            </p>
            <dl className="space-y-1.5 text-xs m-0 pt-1">
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">Stars / Forks / Watchers</dt>
                <dd className="font-mono-code text-[var(--ink)] tabular-nums">
                  {formatCompactNumber(issue.repo.stars)} / {formatCompactNumber(issue.repo.forks)} /{' '}
                  {formatCompactNumber(issue.repo.watchers)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">External PRs (30d)</dt>
                <dd className="font-mono-code text-[var(--ink)] tabular-nums">
                  {issue.repo.externalMerged30d}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">Last push</dt>
                <dd className="font-mono-code text-[var(--ink)]">
                  {formatRelativeAge(issue.repo.pushedAt)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">License</dt>
                <dd className="font-mono-code text-[var(--ink)]">{issue.repo.license || 'None'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--muted)]">CONTRIBUTING.md</dt>
                <dd className="font-mono-code text-[var(--ink)]">
                  {issue.repo.hasContributing ? 'present' : 'missing'}
                </dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={() => {
                onMuteRepo(issue.repo.nameWithOwner);
                onNavigate('/');
              }}
              className="w-full mt-2 py-1.5 text-xs text-[var(--gold)] border border-[var(--line-strong)] rounded-[4px] hover:border-[var(--gold)] hover:bg-[var(--danger-tint)] cursor-pointer"
            >
              Mute {issue.repo.nameWithOwner}
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}
