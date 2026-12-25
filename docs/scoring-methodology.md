# Scoring Methodology

## Status Priority Ladder (Top-to-Bottom)
1. `state != OPEN` -> `closed`
2. `closingPRCount > 0 || crossRefPRCount > 0` -> `pr_linked`
3. `assigneeCount > 0 || hasClaimComment` -> `claimed`
4. `commentCount == 0 && ageDays <= 30` -> `untouched`
5. `ageDays > 30 && (reactionCount > 0 || commentCount <= 2)` -> `forgotten_gold`
6. Otherwise -> `active`

## Clarity Score (`0..100`)
- Base `15`
- Body length: `>=600 (+35)`, `>=250 (+25)`, `>=100 (+15)`, `<30 (-10)`
- Fenced code block: `+20`
- Repro / acceptance cues: `+20`
- 1–6 task checkboxes: `+10`

## Maintainer Pulse Score (`0..100`)
- Archived repo: `0`
- Base `20`, `CONTRIBUTING.md (+15)`
- Last merged PR recency: `<=7d (+30)`, `<=30d (+22)`, `<=90d (+10)`, `>90d (-10)` (or `pushedAt <= 30d (+10)` if unknown)
- External merged PRs in last 30d: `>=5 (+35)`, `>=2 (+25)`, `>=1 (+15)`

## Opportunity Score (`0..100`)
- Closed / archived: `0`
- Status base: `untouched (36)`, `forgotten_gold (30)`, `active (16)`, `claimed (5)`, `pr_linked (0)`
- `+ pulse * 0.34 + clarity * 0.22 + min(10, reactions * 1.8)`
- `+ 4` when `100 <= stars <= 15000`
- `- 25` when bot or meta/epic, `- 10` when older than 365 days
