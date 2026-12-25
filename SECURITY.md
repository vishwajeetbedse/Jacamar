# Security Policy

## Supported Versions
| Version | Supported |
| :--- | :--- |
| `0.x` (latest minor release) | Yes |
| Older tags | No |

## Reporting a Vulnerability
Please **do not** open public GitHub issues for security vulnerabilities.

Instead, report privately via **GitHub Private Vulnerability Reporting** (Security tab -> *Report a vulnerability*) or email `security@jacamar-oss.example`.

Include:
- Steps to reproduce or proof of concept
- Affected version/commit
- Impact assessment (e.g., XSS, operator injection, token exposure)

We aim to acknowledge reports within **48 hours** and publish a patched release + advisory as soon as verified.

## Security Design Scope
Jacamar processes untrusted GitHub API text (titles, markdown bodies, comments, labels). Key invariants:
- No `repo`/private OAuth scopes requested by default.
- Strict output escaping and URL/hex validation in UI.
- Bounded HTTP request sizes and concurrency limits against upstream GitHub API.
