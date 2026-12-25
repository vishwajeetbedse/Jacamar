// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

package github

import (
	"fmt"
	"regexp"
	"strings"
)

var (
	controlRe = regexp.MustCompile(`[\x00-\x1f\x7f"\\` + "`" + `]`)
	qualRe    = regexp.MustCompile(`(?i)\b(is|type|repo|org|user|author|assignee|label|language|stars|forks|linked|in):[^\s]*`)
)

type SearchRequest struct {
	Q             string
	Languages     []string
	Labels        []string
	ExcludeLabels []string
	LabelOp       string
	State         string
	Mode          string
	Org           string
	Repo          string
}

func SanitizeText(s string, maxLen int) string {
	s = controlRe.ReplaceAllString(s, " ")
	s = qualRe.ReplaceAllString(s, " ")
	s = strings.Join(strings.Fields(s), " ")
	if len(s) > maxLen {
		s = s[:maxLen]
	}
	return s
}

func SanitizeToken(s string, maxLen int) string {
	s = controlRe.ReplaceAllString(s, "")
	s = strings.Join(strings.Fields(s), " ")
	if len(s) > maxLen {
		s = s[:maxLen]
	}
	return s
}

func BuildQueries(req SearchRequest) []string {
	var langs []string
	for _, l := range req.Languages {
		if cleaned := SanitizeToken(l, 24); cleaned != "" {
			langs = append(langs, cleaned)
		}
		if len(langs) == 4 {
			break
		}
	}
	if len(langs) == 0 {
		langs = []string{""}
	}
	out := make([]string, 0, len(langs))
	for _, lang := range langs {
		out = append(out, BuildSingleQuery(req, lang))
	}
	return out
}

func BuildSingleQuery(req SearchRequest, language string) string {
	parts := []string{"is:issue"}
	switch req.State {
	case "closed":
		parts = append(parts, "is:closed")
	case "all":
	default:
		parts = append(parts, "is:open")
	}
	parts = append(parts, "archived:false")
	if req.Repo != "" {
		parts = append(parts, "repo:"+SanitizeToken(req.Repo, 100))
	} else if req.Org != "" {
		parts = append(parts, "org:"+SanitizeToken(req.Org, 60))
	}
	if language != "" {
		if strings.Contains(language, " ") {
			parts = append(parts, fmt.Sprintf(`language:"%s"`, language))
		} else {
			parts = append(parts, "language:"+language)
		}
	}

	var inc []string
	for _, l := range req.Labels {
		if c := SanitizeToken(l, 32); c != "" {
			inc = append(inc, fmt.Sprintf(`"%s"`, c))
		}
		if len(inc) == 5 {
			break
		}
	}
	if len(inc) > 0 {
		if req.LabelOp == "and" || len(inc) == 1 {
			for _, lbl := range inc {
				parts = append(parts, "label:"+lbl)
			}
		} else {
			parts = append(parts, "label:"+strings.Join(inc, ","))
		}
	}

	excCount := 0
	for _, l := range req.ExcludeLabels {
		if c := SanitizeToken(l, 32); c != "" {
			parts = append(parts, fmt.Sprintf(`-label:"%s"`, c))
			excCount++
		}
		if excCount == 4 {
			break
		}
	}

	if req.Mode == "fresh" {
		parts = append(parts, "no:assignee", "comments:0")
	} else if req.Mode == "forgotten" {
		parts = append(parts, "no:assignee")
	}

	if txt := SanitizeText(req.Q, 120); txt != "" {
		parts = append(parts, txt)
	}

	joined := strings.Join(parts, " ")
	for len(joined) > 250 && len(parts) > 2 {
		parts = parts[:len(parts)-1]
		joined = strings.Join(parts, " ")
	}
	if len(joined) > 250 {
		joined = joined[:250]
	}
	return joined
}
