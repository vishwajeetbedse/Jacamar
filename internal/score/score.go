// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

package score

import (
	"math"
	"regexp"
	"strings"
	"time"
)

type Status string

const (
	StatusUntouched     Status = "untouched"
	StatusForgottenGold Status = "forgotten_gold"
	StatusClaimed       Status = "claimed"
	StatusPRLinked      Status = "pr_linked"
	StatusActive        Status = "active"
	StatusClosed        Status = "closed"
)

type Label struct {
	Name  string `json:"name"`
	Color string `json:"color"`
}

type Comment struct {
	Author    string `json:"author"`
	Body      string `json:"body"`
	CreatedAt string `json:"createdAt"`
	IsClaim   bool   `json:"isClaim"`
}

type RepoMetrics struct {
	NameWithOwner     string   `json:"nameWithOwner"`
	URL               string   `json:"url"`
	Description       string   `json:"description"`
	Stars             int      `json:"stars"`
	Forks             int      `json:"forks"`
	Watchers          int      `json:"watchers"`
	Language          string   `json:"language"`
	Languages         []string `json:"languages,omitempty"`
	LanguageColor     string   `json:"languageColor"`
	License           string   `json:"license"`
	IsArchived        bool     `json:"isArchived"`
	IsFork            bool     `json:"isFork"`
	PushedAt          string   `json:"pushedAt"`
	HasContributing   bool     `json:"hasContributing"`
	ExternalMerged30d int      `json:"externalMerged30d"`
	TotalMergedSample int      `json:"totalMergedSample"`
	LastMergedAt      string   `json:"lastMergedAt,omitempty"`
}

type Issue struct {
	ID               string      `json:"id"`
	Number           int         `json:"number"`
	Title            string      `json:"title"`
	URL              string      `json:"url"`
	State            string      `json:"state"`
	Body             string      `json:"body"`
	Author           string      `json:"author"`
	CreatedAt        string      `json:"createdAt"`
	UpdatedAt        string      `json:"updatedAt"`
	CommentCount     int         `json:"commentCount"`
	ReactionCount    int         `json:"reactionCount"`
	AssigneeCount    int         `json:"assigneeCount"`
	ClosingPRCount   int         `json:"closingPRCount"`
	CrossRefPRCount  int         `json:"crossRefPRCount"`
	Labels           []Label     `json:"labels"`
	Comments         []Comment   `json:"comments"`
	Repo             RepoMetrics `json:"repo"`
	Status           Status      `json:"status"`
	IsBot            bool        `json:"isBot"`
	IsMeta           bool        `json:"isMeta"`
	HasClaimComment  bool        `json:"hasClaimComment"`
	ClarityScore     int         `json:"clarityScore"`
	PulseScore       int         `json:"pulseScore"`
	OpportunityScore int         `json:"opportunityScore"`
	Signals          []string    `json:"signals"`
	Bookmarked       bool        `json:"bookmarked"`
}

var (
	knownBots = map[string]struct{}{
		"dependabot":     {},
		"renovate":       {},
		"github-actions": {},
		"codecov":        {},
		"mergify":        {},
		"snyk-bot":       {},
	}
	metaTitleRe  = regexp.MustCompile(`(?i)^\[(rfc|tracking|meta|epic|umbrella)\]`)
	checkboxRe   = regexp.MustCompile(`(?m)^\s*[-*]\s+\[[ xX]\]`)
	claimRe      = regexp.MustCompile(`(?i)\b(i'?d like to (work|take)|i can (work|take)|assign (me|this to me)|working on (this|it)|i'?ll take|pr (incoming|soon|coming)|wip|claim(ing)? this)\b`)
	nonClaimRe   = regexp.MustCompile(`(?i)\bthanks?(\s+you)?(\s+so\s+much)?\s+for\s+(working on|taking|claiming)\b`)
	clarityTerms = []string{
		"steps to reproduce",
		"repro",
		"expected behavior",
		"actual behavior",
		"stack trace",
		"traceback",
		"acceptance criteria",
	}
)

func clamp(v int) int {
	if v < 0 {
		return 0
	}
	if v > 100 {
		return 100
	}
	return v
}

func IsBotAuthor(login string) bool {
	l := strings.ToLower(strings.TrimSpace(login))
	if l == "" {
		return false
	}
	if _, ok := knownBots[l]; ok {
		return true
	}
	return strings.HasSuffix(l, "[bot]") || strings.HasSuffix(l, "-bot")
}

func IsMetaIssue(title, body string) bool {
	if metaTitleRe.MatchString(strings.TrimSpace(title)) {
		return true
	}
	return len(checkboxRe.FindAllString(body, -1)) >= 8
}

func IsClaimComment(body, author string) bool {
	if IsBotAuthor(author) {
		return false
	}
	trimmed := strings.TrimSpace(body)
	if trimmed == "" {
		return false
	}
	cleaned := nonClaimRe.ReplaceAllString(trimmed, "")
	return claimRe.MatchString(cleaned)
}

func ClassifyStatus(state string, closingPR, crossRefPR, assignees int, hasClaim bool, comments, reactions int, ageDays float64) Status {
	if state != "OPEN" {
		return StatusClosed
	}
	if closingPR > 0 || crossRefPR > 0 {
		return StatusPRLinked
	}
	if assignees > 0 || hasClaim {
		return StatusClaimed
	}
	if comments == 0 && ageDays <= 30 {
		return StatusUntouched
	}
	if ageDays > 30 && (reactions > 0 || comments <= 2) {
		return StatusForgottenGold
	}
	return StatusActive
}

func ClarityScore(body string) int {
	n := len(strings.TrimSpace(body))
	s := 15
	switch {
	case n >= 600:
		s += 35
	case n >= 250:
		s += 25
	case n >= 100:
		s += 15
	case n < 30:
		s -= 10
	}
	if strings.Contains(body, "```") {
		s += 20
	}
	lower := strings.ToLower(body)
	for _, cue := range clarityTerms {
		if strings.Contains(lower, cue) {
			s += 20
			break
		}
	}
	boxes := len(checkboxRe.FindAllString(body, -1))
	if boxes >= 1 && boxes <= 6 {
		s += 10
	}
	return clamp(s)
}

func PulseScore(repo RepoMetrics, now time.Time) int {
	if repo.IsArchived {
		return 0
	}
	s := 20
	if repo.HasContributing {
		s += 15
	}
	if repo.LastMergedAt != "" {
		if t, err := time.Parse(time.RFC3339, repo.LastMergedAt); err == nil {
			days := now.Sub(t).Hours() / 24
			switch {
			case days <= 7:
				s += 30
			case days <= 30:
				s += 22
			case days <= 90:
				s += 10
			default:
				s -= 10
			}
		}
	} else if t, err := time.Parse(time.RFC3339, repo.PushedAt); err == nil && now.Sub(t).Hours()/24 <= 30 {
		s += 10
	}

	switch {
	case repo.ExternalMerged30d >= 5:
		s += 35
	case repo.ExternalMerged30d >= 2:
		s += 25
	case repo.ExternalMerged30d >= 1:
		s += 15
	}
	return clamp(s)
}

func OpportunityScore(status Status, isArchived bool, pulse, clarity, reactions, stars int, isBot, isMeta bool, ageDays float64) int {
	if status == StatusClosed || isArchived {
		return 0
	}
	base := 0
	switch status {
	case StatusUntouched:
		base = 36
	case StatusForgottenGold:
		base = 30
	case StatusActive:
		base = 16
	case StatusClaimed:
		base = 5
	case StatusPRLinked:
		base = 0
	}
	total := float64(base) + float64(pulse)*0.34 + float64(clarity)*0.22 + math.Min(10, float64(reactions)*1.8)
	if stars >= 100 && stars <= 15000 {
		total += 4
	}
	if isBot || isMeta {
		total -= 25
	}
	if ageDays > 365 {
		total -= 10
	}
	return clamp(int(math.Round(total)))
}

func Score(issue *Issue, now time.Time) {
	hasClaim := false
	for i := range issue.Comments {
		if len(issue.Comments[i].Body) > 400 {
			issue.Comments[i].Body = issue.Comments[i].Body[:400]
		}
		c := IsClaimComment(issue.Comments[i].Body, issue.Comments[i].Author)
		issue.Comments[i].IsClaim = c
		if c {
			hasClaim = true
		}
	}
	issue.HasClaimComment = hasClaim
	issue.IsBot = IsBotAuthor(issue.Author)
	issue.IsMeta = IsMetaIssue(issue.Title, issue.Body)

	ageDays := 0.0
	if t, err := time.Parse(time.RFC3339, issue.CreatedAt); err == nil {
		if d := now.Sub(t).Hours() / 24; d > 0 {
			ageDays = d
		}
	}

	issue.Status = ClassifyStatus(
		issue.State,
		issue.ClosingPRCount,
		issue.CrossRefPRCount,
		issue.AssigneeCount,
		issue.HasClaimComment,
		issue.CommentCount,
		issue.ReactionCount,
		ageDays,
	)
	issue.ClarityScore = ClarityScore(issue.Body)
	issue.PulseScore = PulseScore(issue.Repo, now)
	issue.OpportunityScore = OpportunityScore(
		issue.Status,
		issue.Repo.IsArchived,
		issue.PulseScore,
		issue.ClarityScore,
		issue.ReactionCount,
		issue.Repo.Stars,
		issue.IsBot,
		issue.IsMeta,
		ageDays,
	)

	var signals []string
	if issue.Repo.HasContributing {
		signals = append(signals, "CONTRIBUTING.md")
	}
	if issue.Repo.ExternalMerged30d >= 2 {
		signals = append(signals, "Welcomes external PRs")
	}
	if issue.Status == StatusUntouched {
		signals = append(signals, "Zero comments yet")
	}
	if issue.Status == StatusForgottenGold {
		signals = append(signals, "30d+ unclaimed")
	}
	if issue.HasClaimComment {
		signals = append(signals, "Claim comment detected")
	}
	issue.Signals = signals
}
