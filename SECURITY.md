# Security Policy

## Supported versions

Yetimhane is in early development and has no released versions yet. Only the `main` branch
receives fixes.

## Reporting a vulnerability

**Please do not open a public issue for security problems.**

Use GitHub's private reporting flow instead:

1. Go to the repository's **Security** tab.
2. Click **Report a vulnerability**.
3. Describe the issue, the impact, and steps to reproduce.

If private reporting is unavailable, contact the maintainer directly through their GitHub
profile before disclosing anything publicly.

You can expect an acknowledgement within a few days. Please give us reasonable time to ship a
fix before any public disclosure.

## Scope

In scope:

- The Next.js application and any server-side logic in this repository
- Authentication or authorization flaws
- Injection, XSS, SSRF, path traversal, or unsafe deserialization
- Leaked secrets or credentials committed to the repository

Out of scope:

- Findings that require a compromised device or browser
- Missing security headers that do not demonstrably enable an attack
- Automated scanner output with no demonstrated impact

## Handling secrets

- Never commit API keys, tokens, keystores, or `.env` files. `.gitignore` already excludes
  `.env*`, but ignore rules are a safety net, not a guarantee.
- Use `.env.local` for local development and your host's environment settings in production.
- If a secret is committed, **rotate it immediately** — removing it from the latest commit does
  not remove it from Git history.
- Only variables that must reach the browser may be prefixed with `NEXT_PUBLIC_`; everything
  else stays server-side.
