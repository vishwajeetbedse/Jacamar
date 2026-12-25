// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

package github

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/jacamar-oss/jacamar/internal/score"
	"golang.org/x/sync/singleflight"
)

const (
	DefaultEndpoint  = "https://api.github.com/graphql"
	MaxResponseBytes = 4 << 20
	MaxConcurrency   = 2
)

var (
	ErrTokenRequired = errors.New("GITHUB_TOKEN is required for live GitHub GraphQL requests")
	ErrRateLimited   = errors.New("GitHub API rate limit exceeded")
)

type RateSnapshot struct {
	Remaining int    `json:"remaining"`
	Cost      int    `json:"cost"`
	ResetAt   string `json:"resetAt"`
}

type SearchResult struct {
	Issues        []score.Issue `json:"issues"`
	Query         string        `json:"query"`
	Cached        bool          `json:"cached"`
	TotalEstimate int           `json:"totalEstimate"`
	Rate          RateSnapshot  `json:"rate"`
	PartialErrors []string      `json:"partialErrors"`
}

type cacheEntry struct {
	expiresAt time.Time
	result    SearchResult
}

type Client struct {
	token    string
	endpoint string
	ttl      time.Duration
	httpCli  *http.Client
	sem      chan struct{}
	group    singleflight.Group
	mu       sync.RWMutex
	cache    map[string]cacheEntry
	rate     RateSnapshot
}

func NewClient(token string, endpoint string, ttl time.Duration) *Client {
	if endpoint == "" {
		endpoint = DefaultEndpoint
	}
	if ttl <= 0 {
		ttl = 3 * time.Minute
	}
	return &Client{
		token:    strings.TrimSpace(token),
		endpoint: endpoint,
		ttl:      ttl,
		httpCli:  &http.Client{Timeout: 12 * time.Second},
		sem:      make(chan struct{}, MaxConcurrency),
		cache:    make(map[string]cacheEntry),
	}
}

func (c *Client) HasToken() bool { return c.token != "" }

func (c *Client) Rate() RateSnapshot {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.rate
}

const searchGQL = `query JacamarSearch($q: String!, $first: Int!) {
  rateLimit { cost remaining resetAt }
  search(query: $q, type: ISSUE, first: $first) {
    issueCount
    nodes {
      __typename
      ... on Issue {
        id number title url state body createdAt updatedAt
        author { login }
        comments(last: 5) { totalCount nodes { author { login } body createdAt } }
        reactions { totalCount }
        assignees { totalCount }
        closedByPullRequestsReferences(first: 1) { totalCount }
        timelineItems(itemTypes: [CROSS_REFERENCED_EVENT], first: 5) {
          nodes { __typename ... on CrossReferencedEvent { source { __typename } } }
        }
        labels(first: 10) { nodes { name color } }
        repository {
          nameWithOwner url description stargazerCount forkCount
          watchers { totalCount }
          primaryLanguage { name color }
          licenseInfo { spdxId }
          isArchived isFork pushedAt
          contributing: object(expression: "HEAD:CONTRIBUTING.md") { __typename }
          pullRequests(states: MERGED, first: 10, orderBy: {field: UPDATED_AT, direction: DESC}) {
            nodes { mergedAt authorAssociation }
          }
        }
      }
    }
  }
}`

func (c *Client) Search(ctx context.Context, req SearchRequest) (SearchResult, error) {
	if !c.HasToken() {
		return SearchResult{}, ErrTokenRequired
	}
	queries := BuildQueries(req)
	key := strings.Join(queries, "||")

	c.mu.RLock()
	if entry, ok := c.cache[key]; ok && time.Now().Before(entry.expiresAt) {
		res := entry.result
		res.Cached = true
		c.mu.RUnlock()
		return res, nil
	}
	c.mu.RUnlock()

	val, err, _ := c.group.Do(key, func() (any, error) {
		var (
			mu       sync.Mutex
			wg       sync.WaitGroup
			byID     = make(map[string]score.Issue)
			totalEst int
			errs     []string
			costSum  int
		)
		first := 30
		if len(queries) >= 3 {
			first = 25
		}

		for _, q := range queries {
			q := q
			wg.Add(1)
			go func() {
				defer wg.Done()
				c.sem <- struct{}{}
				defer func() { <-c.sem }()

				issues, est, rate, qErr := c.fetchSearch(ctx, q, first)
				mu.Lock()
				defer mu.Unlock()
				if qErr != nil {
					errs = append(errs, fmt.Sprintf("%s: %v", q, qErr))
					return
				}
				totalEst += est
				costSum += rate.Cost
				for _, item := range issues {
					byID[item.ID] = item
				}
			}()
		}
		wg.Wait()

		if len(byID) == 0 && len(errs) == len(queries) {
			return SearchResult{}, errors.New(errs[0])
		}

		out := make([]score.Issue, 0, len(byID))
		for _, item := range byID {
			out = append(out, item)
		}
		rate := c.Rate()
		rate.Cost = costSum
		res := SearchResult{
			Issues:        out,
			Query:         strings.Join(queries, "  |  "),
			Cached:        false,
			TotalEstimate: totalEst,
			Rate:          rate,
			PartialErrors: errs,
		}
		if len(errs) == 0 {
			c.mu.Lock()
			c.cache[key] = cacheEntry{expiresAt: time.Now().Add(c.ttl), result: res}
			c.mu.Unlock()
		}
		return res, nil
	})
	if err != nil {
		return SearchResult{}, err
	}
	return val.(SearchResult), nil
}

func (c *Client) fetchSearch(ctx context.Context, q string, first int) ([]score.Issue, int, RateSnapshot, error) {
	payload, _ := json.Marshal(map[string]any{
		"query":     searchGQL,
		"variables": map[string]any{"q": q, "first": first},
	})
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, c.endpoint, bytes.NewReader(payload))
	if err != nil {
		return nil, 0, RateSnapshot{}, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Authorization", "Bearer "+c.token)
	httpReq.Header.Set("User-Agent", "Jacamar/0.1.0")

	resp, err := c.httpCli.Do(httpReq)
	if err != nil {
		return nil, 0, RateSnapshot{}, err
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusForbidden || resp.StatusCode == http.StatusTooManyRequests {
		ra := resp.Header.Get("Retry-After")
		if secs, convErr := strconv.Atoi(ra); convErr == nil {
			return nil, 0, RateSnapshot{}, fmt.Errorf("%w (retry after %ds)", ErrRateLimited, secs)
		}
		return nil, 0, RateSnapshot{}, ErrRateLimited
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, 0, RateSnapshot{}, fmt.Errorf("upstream HTTP %d", resp.StatusCode)
	}

	raw, err := io.ReadAll(io.LimitReader(resp.Body, MaxResponseBytes))
	if err != nil {
		return nil, 0, RateSnapshot{}, err
	}
	var env struct {
		Data struct {
			RateLimit RateSnapshot `json:"rateLimit"`
			Search    struct {
				IssueCount int `json:"issueCount"`
				Nodes      []struct {
					Typename  string `json:"__typename"`
					ID        string `json:"id"`
					Number    int    `json:"number"`
					Title     string `json:"title"`
					URL       string `json:"url"`
					State     string `json:"state"`
					Body      string `json:"body"`
					CreatedAt string `json:"createdAt"`
					UpdatedAt string `json:"updatedAt"`
					Author    struct {
						Login string `json:"login"`
					} `json:"author"`
					Comments struct {
						TotalCount int `json:"totalCount"`
						Nodes      []struct {
							Author    struct{ Login string `json:"login"` } `json:"author"`
							Body      string                                `json:"body"`
							CreatedAt string                                `json:"createdAt"`
						} `json:"nodes"`
					} `json:"comments"`
					Reactions struct{ TotalCount int `json:"totalCount"` } `json:"reactions"`
					Assignees struct{ TotalCount int `json:"totalCount"` } `json:"assignees"`
					Closing   struct{ TotalCount int `json:"totalCount"` } `json:"closedByPullRequestsReferences"`
					Timeline  struct {
						Nodes []struct {
							Typename string `json:"__typename"`
							Source   struct {
								Typename string `json:"__typename"`
							} `json:"source"`
						} `json:"nodes"`
					} `json:"timelineItems"`
					Labels struct {
						Nodes []score.Label `json:"nodes"`
					} `json:"labels"`
					Repository struct {
						NameWithOwner string `json:"nameWithOwner"`
						URL           string `json:"url"`
						Description   string `json:"description"`
						Stars         int    `json:"stargazerCount"`
						Forks         int    `json:"forkCount"`
						Watchers      struct{ TotalCount int `json:"totalCount"` } `json:"watchers"`
						Language      struct {
							Name  string `json:"name"`
							Color string `json:"color"`
						} `json:"primaryLanguage"`
						License struct {
							SPDX string `json:"spdxId"`
						} `json:"licenseInfo"`
						IsArchived   bool   `json:"isArchived"`
						IsFork       bool   `json:"isFork"`
						PushedAt     string `json:"pushedAt"`
						Contributing *struct {
							Typename string `json:"__typename"`
						} `json:"contributing"`
						PullRequests struct {
							Nodes []struct {
								MergedAt          string `json:"mergedAt"`
								AuthorAssociation string `json:"authorAssociation"`
							} `json:"nodes"`
						} `json:"pullRequests"`
					} `json:"repository"`
				} `json:"nodes"`
			} `json:"search"`
		} `json:"data"`
	}
	if err := json.Unmarshal(raw, &env); err != nil {
		return nil, 0, RateSnapshot{}, err
	}

	c.mu.Lock()
	c.rate = env.Data.RateLimit
	c.mu.Unlock()

	now := time.Now().UTC()
	var issues []score.Issue
	for _, n := range env.Data.Search.Nodes {
		if n.Typename != "Issue" || n.ID == "" {
			continue
		}
		crossRef := 0
		for _, t := range n.Timeline.Nodes {
			if t.Typename == "CrossReferencedEvent" && t.Source.Typename == "PullRequest" {
				crossRef++
			}
		}
		comments := make([]score.Comment, 0, len(n.Comments.Nodes))
		for _, cm := range n.Comments.Nodes {
			comments = append(comments, score.Comment{
				Author:    cm.Author.Login,
				Body:      cm.Body,
				CreatedAt: cm.CreatedAt,
			})
		}
		item := score.Issue{
			ID:              n.ID,
			Number:          n.Number,
			Title:           n.Title,
			URL:             n.URL,
			State:           n.State,
			Body:            n.Body,
			Author:          n.Author.Login,
			CreatedAt:       n.CreatedAt,
			UpdatedAt:       n.UpdatedAt,
			CommentCount:    n.Comments.TotalCount,
			ReactionCount:   n.Reactions.TotalCount,
			AssigneeCount:   n.Assignees.TotalCount,
			ClosingPRCount:  n.Closing.TotalCount,
			CrossRefPRCount: crossRef,
			Labels:          n.Labels.Nodes,
			Comments:        comments,
			Repo: score.RepoMetrics{
				NameWithOwner:     n.Repository.NameWithOwner,
				URL:               n.Repository.URL,
				Description:       n.Repository.Description,
				Stars:             n.Repository.Stars,
				Forks:             n.Repository.Forks,
				Watchers:          n.Repository.Watchers.TotalCount,
				Language:          n.Repository.Language.Name,
				LanguageColor:     n.Repository.Language.Color,
				License:           n.Repository.License.SPDX,
				IsArchived:        n.Repository.IsArchived,
				IsFork:            n.Repository.IsFork,
				PushedAt:          n.Repository.PushedAt,
				HasContributing:   n.Repository.Contributing != nil,
				TotalMergedSample: len(n.Repository.PullRequests.Nodes),
			},
		}
		score.Score(&item, now)
		issues = append(issues, item)
	}
	return issues, env.Data.Search.IssueCount, env.Data.RateLimit, nil
}
