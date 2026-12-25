// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import type { Issue, RepoSummary } from './types.ts';

export function aggregateRepos(issues: Issue[]): RepoSummary[] {
  const map = new Map<string, RepoSummary>();

  for (const issue of issues) {
    const key = issue.repo.nameWithOwner.toLowerCase();
    let summary = map.get(key);
    if (!summary) {
      summary = {
        nameWithOwner: issue.repo.nameWithOwner,
        url: issue.repo.url,
        description: issue.repo.description,
        stars: issue.repo.stars,
        forks: issue.repo.forks,
        watchers: issue.repo.watchers,
        language: issue.repo.language,
        license: issue.repo.license,
        isArchived: issue.repo.isArchived,
        isFork: issue.repo.isFork,
        pushedAt: issue.repo.pushedAt,
        hasContributing: issue.repo.hasContributing,
        externalMerged30d: issue.repo.externalMerged30d,
        totalMergedSample: issue.repo.totalMergedSample,
        lastMergedAt: issue.repo.lastMergedAt,
        pulseScore: issue.pulseScore,
        issueCount: 0,
        untouchedCount: 0,
        forgottenCount: 0,
        claimedCount: 0,
        prLinkedCount: 0,
        avgOpportunity: 0,
        topOpportunity: 0,
        issues: [],
      };
      map.set(key, summary);
    }

    summary.issueCount += 1;
    if (issue.status === 'untouched') summary.untouchedCount += 1;
    if (issue.status === 'forgotten_gold') summary.forgottenCount += 1;
    if (issue.status === 'claimed') summary.claimedCount += 1;
    if (issue.status === 'pr_linked') summary.prLinkedCount += 1;
    if (issue.opportunityScore > summary.topOpportunity) {
      summary.topOpportunity = issue.opportunityScore;
    }
    summary.issues.push(issue);
  }

  for (const repo of map.values()) {
    const sum = repo.issues.reduce((acc, i) => acc + i.opportunityScore, 0);
    repo.avgOpportunity = repo.issueCount > 0 ? Math.round(sum / repo.issueCount) : 0;
    repo.issues.sort((a, b) => b.opportunityScore - a.opportunityScore);
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      b.pulseScore - a.pulseScore ||
      b.untouchedCount - a.untouchedCount ||
      b.stars - a.stars,
  );
}

export function buildWhySurfaced(issue: Issue): string[] {
  const reasons: string[] = [];
  if (issue.status === 'untouched') {
    reasons.push('0 comments');
  } else if (issue.status === 'forgotten_gold') {
    reasons.push('Unclaimed 30d+');
  } else if (issue.status === 'claimed') {
    reasons.push(issue.hasClaimComment ? 'Claimed in comments' : 'Assigned');
  } else if (issue.status === 'pr_linked') {
    reasons.push(
      issue.closingPRCount > 0
        ? `${issue.closingPRCount} closing PR${issue.closingPRCount > 1 ? 's' : ''}`
        : `${issue.crossRefPRCount} linked PR${issue.crossRefPRCount > 1 ? 's' : ''}`,
    );
  }

  if (issue.repo.externalMerged30d >= 1) {
    reasons.push(`${issue.repo.externalMerged30d} merged/30d`);
  }

  if (issue.repo.hasContributing) {
    reasons.push('CONTRIBUTING.md');
  }

  if (issue.clarityScore >= 70) {
    reasons.push('Clear spec');
  }

  return reasons.slice(0, 3);
}
