// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

package score

import (
	"strings"
	"testing"
	"time"
)

func TestIsBotAuthor(t *testing.T) {
	cases := []struct {
		login string
		want  bool
	}{
		{"renovate[bot]", true},
		{"DEPENDABOT", true},
		{"release-bot", true},
		{"github-actions", true},
		{"alice", false},
		{"", false},
	}
	for _, tc := range cases {
		if got := IsBotAuthor(tc.login); got != tc.want {
			t.Errorf("IsBotAuthor(%q) = %v, want %v", tc.login, got, tc.want)
		}
	}
}

func TestIsMetaIssueCheckboxThreshold(t *testing.T) {
	seven := strings.Repeat("- [ ] item\n", 7)
	eight := strings.Repeat("- [x] item\n", 8)
	if IsMetaIssue("Normal title", seven) {
		t.Fatal("expected 7 checkboxes not to be classified as meta")
	}
	if !IsMetaIssue("Normal title", eight) {
		t.Fatal("expected 8 checkboxes to be classified as meta")
	}
	if !IsMetaIssue("[Tracking] v2", "") {
		t.Fatal("expected [Tracking] title prefix to be classified as meta")
	}
}

func TestIsClaimComment(t *testing.T) {
	if !IsClaimComment("I'd like to work on this", "alice") {
		t.Fatal("expected real claim to match")
	}
	if IsClaimComment("Thanks for working on this!", "maintainer") {
		t.Fatal("expected gratitude comment not to match claim regex")
	}
	if IsClaimComment("Thank you so much for claiming this!", "maintainer") {
		t.Fatal("expected gratitude phrasing not to match claim regex")
	}
	if IsClaimComment("I'll take this", "renovate[bot]") {
		t.Fatal("expected bot comments to be ignored")
	}
}

func TestClassifyStatusLadder(t *testing.T) {
	if got := ClassifyStatus("CLOSED", 1, 1, 1, true, 0, 0, 1); got != StatusClosed {
		t.Fatalf("got %s, want closed", got)
	}
	if got := ClassifyStatus("OPEN", 0, 1, 0, false, 0, 0, 1); got != StatusPRLinked {
		t.Fatalf("got %s, want pr_linked", got)
	}
	if got := ClassifyStatus("OPEN", 0, 0, 0, true, 1, 0, 5); got != StatusClaimed {
		t.Fatalf("got %s, want claimed", got)
	}
	if got := ClassifyStatus("OPEN", 0, 0, 0, false, 0, 0, 10); got != StatusUntouched {
		t.Fatalf("got %s, want untouched", got)
	}
	if got := ClassifyStatus("OPEN", 0, 0, 0, false, 1, 4, 45); got != StatusForgottenGold {
		t.Fatalf("got %s, want forgotten_gold", got)
	}
}

func TestScoreEndToEnd(t *testing.T) {
	now := time.Date(2026, 6, 15, 12, 0, 0, 0, time.UTC)
	issue := &Issue{
		ID:            "I_1",
		Title:         "Add NDJSON export",
		State:         "OPEN",
		Body:          strings.Repeat("x", 620) + "\n```go\nrun()\n```\nSteps to reproduce\n- [ ] task",
		CreatedAt:     now.Add(-72 * time.Hour).Format(time.RFC3339),
		ReactionCount: 5,
		Repo: RepoMetrics{
			NameWithOwner:     "acme/cli",
			Stars:             2500,
			HasContributing:   true,
			ExternalMerged30d: 6,
			LastMergedAt:      now.Add(-48 * time.Hour).Format(time.RFC3339),
		},
	}
	Score(issue, now)
	if issue.ClarityScore != 100 || issue.PulseScore != 100 || issue.OpportunityScore != 100 {
		t.Fatalf("unexpected scores: clarity=%d pulse=%d opp=%d", issue.ClarityScore, issue.PulseScore, issue.OpportunityScore)
	}
}
