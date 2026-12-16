# PRD 03: Safety site ("Is X safe?" pages and incidents)

Depends on: PRD 00, PRD 02 feed. Build plan: plans/2026-12-16-03-safety-site.md

## Goal

Rank for "is {extension} safe" searches and give incident posts a home, so people find Watchdog when they are worried.

## Functional requirements

FR-S1 **Data.** At build time, download and verify the feed (build fails if verification fails), and fetch `v1/history/{id}.json` for each page-eligible entry (missing history renders the page from the latest snapshot only).

FR-S2 **Extension pages** at `/extensions/{id}/{slug}/` for entries with at least 10,000 users or named in an incident. Title: `Is {name} safe? Ownership, permission and rating history`. Content, all dated facts:
- Current publisher, website, verified badge, users, rating, last version seen.
- Timeline of changes from history and signals, with exact sentences produced by `extensionPageModel` (plan 03 task 2).
- Current permissions, with the broad and sensitive ones listed first.
- Incidents naming the extension, linked.
- Call to action: install Watchdog to be alerted if this changes.
- Correction notice: `Something wrong? Email {SUPPORT_EMAIL} and we will review it within 2 business days.`
- Copy rules: extension pages never contain the words malware, malicious, scam, unsafe, dangerous (case-insensitive), except inside a quoted incident title or summary.

FR-S3 **Incident pages** at `/incidents/{incidentId}/` and an index at `/incidents/` (newest first): title, date, summary, affected extensions with links, "How to check if you are affected" steps (install Watchdog, or open chrome://extensions and search the names), source links.

FR-S4 **Landing page** `/`: value proposition, the management-permission explanation, privacy promise, store link; layout, copy and look per docs/design/landing-hero.md (matches docs/design/landing-hero-mockup.jpeg). **Extension index** `/extensions/`: every eligible extension, linked. All pages use docs/design/design-system.md. **Methodology** `/methodology/`: what we crawl, how often, thresholds (rating drop math), crawler User-Agent, correction process. **Privacy** `/privacy/`: extension privacy policy (required for the store listing).

FR-S5 **SEO.** Canonical URLs, sitemap, `<meta name="description">` per page, JSON-LD `WebPage` with `dateModified`, slug from name (fallback to id).

FR-S6 **Rebuild.** Cloudflare Pages deploy hook called by the crawler after each publish.

## Non-functional

Static HTML output only; pages ship no client-side JavaScript. Lighthouse SEO and accessibility at least 95 on an extension page.

## Out of scope (v1)

Search box, user comments, translated pages.

## Acceptance

- Build from fixtures produces an extension page for the fixture entry with the exact owner-change sentence.
- Build with a tampered feed fails with a signature error.
