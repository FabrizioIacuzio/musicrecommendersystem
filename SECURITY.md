# Security

## Scope & threat model

Sonus is a **fully static** web app (Next.js, prerendered) served from a CDN.
It has **no backend, no database, no authentication, and no user accounts**. The
browser only fetches the app's own precomputed JSON artifacts from `/data/`.
There is no server-side processing of user input at request time, so the classic
web attack surface (injection, auth bypass, SSRF, IDOR) is essentially absent.

All recommender computation happens **offline** in `ml/` and is committed as
static data; the dataset is the public, read-only Last.fm HetRec 2011 set.

## Measures implemented

- **HTTP security headers** (`web/next.config.ts`), applied to every route:
  - `Content-Security-Policy` — `default-src 'self'`; no external script, style,
    image, font, or connection origins are allowed. (`'unsafe-inline'` is
    required for styles because React Flow sets inline `style` attributes; in
    development only, `'unsafe-eval'` and websockets are permitted for HMR.)
  - `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'` — clickjacking.
  - `X-Content-Type-Options: nosniff` — MIME sniffing.
  - `Referrer-Policy: strict-origin-when-cross-origin`.
  - `Strict-Transport-Security` — enforce HTTPS.
  - `Permissions-Policy` — disable camera, microphone, geolocation, topics.
  - `poweredByHeader: false` — don't advertise the framework.
- **Dependencies** — `package-lock.json` is committed for reproducible installs;
  `npm audit` is clean (a transitive build-time `postcss` advisory is pinned to
  a patched version via an `overrides` entry).
- **Output safety** — all dynamic text (artist names, tags) is rendered through
  React's default escaping; there is no `dangerouslySetInnerHTML`, no `eval`, and
  no direct DOM injection in the codebase.
- **Secrets** — none are required or stored. `.env*` files are gitignored; the
  repo contains no credentials.

## Reporting a vulnerability

This is an educational course prototype. If you find a security issue, please
open a private report via the repository's GitHub Security Advisories, or contact
the maintainer directly. Please do not open a public issue for sensitive reports.
