# PRD 00: Extension Watchdog overview

Status: draft v1, 2026-12-16. Working name "Extension Watchdog" (trademark and domain check is roadmap task P0.1).

## Problem

Extensions get sold, hijacked or copied, and the buyer inherits the users, the reviews and automatic updates. Users rarely notice until ads or redirects appear.

Evidence gathered on 2026-12-16 (last30days research):
- A review of 48 documented extension incidents (2018 to 2026) found a change of owner or a copycat listing would have caught about 22 of them; a permission or behavior change after approval about 20; 13 of 352 extensions rate a full star lower in their last 100 reviews than on the listing. Source: https://web-highlights.com/blog/are-chrome-extensions-safe/
- 1,075 YouTube videos across 334 channels advertised malicious Chrome extensions (3.57M views by 2026-11-23). Source: https://gbhackers.com/1075-youtube-videos-malicious-chrome-extensions/
- Users react to behavior and surprise more than to permission lists; top 1-star themes are breakage after updates and surprise paywalls. Source: https://dev.to/casper_tran_59c6a8b1e1f3d/what-313-bad-reviews-of-image-downloader-extensions-taught-me-before-i-shipped-mine-13g8

Existing alternatives: one-off code reviews of extensions (for example Tooltivity, about 352 extensions). Nobody monitors the extensions a specific person has installed, over time, and alerts them.

## Users

| Segment | Job to be done | Pays? |
|---|---|---|
| Individual, privacy-aware (r/privacy, HN readers) | "Tell me if something I installed turns bad." | No. Free forever. |
| Small company (5 to 50 people) without Chrome Enterprise | "Know which extensions my staff run and get warned when one turns bad." | Yes, per device |
| MSP (IT provider for many small companies) | Same, across many clients | Yes, via team plan per client |

## Product parts

1. **Extension** (PRD 01): reads installed extensions locally, detects permission changes locally, matches a downloaded public feed for owner changes, store removals, rating drops and incidents. Side panel UI, badge, notifications.
2. **Feed crawler** (PRD 02): crawls Chrome Web Store listings and CRX manifests for tracked extensions, detects signals, publishes a signed public feed daily.
3. **Safety site** (PRD 03): static "Is {extension} safe?" fact pages and incident pages built from the feed. The SEO and newsjacking engine.
4. **Team plan** (PRD 04): opt-in team mode in the extension reports inventory to a team dashboard with alerts and billing.

## Principles (apply to every part)

1. **The user's extension list never leaves the device**, unless the user or their admin turns on team mode. The extension downloads the whole public feed and matches locally. No telemetry, no analytics in the extension.
2. **Facts, not accusations.** Every claim is dated and verifiable ("the listed publisher changed from A to B on 2026-11-20"). Never call a third-party extension "malware", "malicious", "scam", "unsafe" or "dangerous" in our own words. Incident pages may quote their cited sources.
3. **Minimal permissions.** Extension permissions are exactly `management`, `storage`, `alarms`, `notifications`, `sidePanel`. No host permissions; our servers send CORS headers instead.
4. **No remote code, signed data.** The feed is data only and is signed with Ed25519; the extension rejects unsigned or tampered feeds and keeps the last good one.
5. **Free for individuals, forever.** Alerts are never paywalled. Team limits are shown before signup and never tightened afterwards.
6. **Open source** (MIT) for the extension and core. Trust is the marketing.
7. **Ask for a rating once, ever.**

## Architecture

```
Chrome Web Store listings + CRX files
        |  (crawler, Cloudflare Worker cron, D1 history)
        v
R2 public bucket: v1/feed.json + v1/feed.json.sig + v1/history/{id}.json
        |                                   |
        v                                   v
Extension (downloads whole feed,     Safety site (Astro, rebuilt daily
 verifies signature, matches          via Cloudflare Pages deploy hook)
 locally, local permission diffs)
        |
        | team mode only (opt-in): POST /api/report
        v
Team Worker (Hono + D1): dashboard, alerts (email, Slack), Stripe billing
```

## Shared contracts (owned by `packages/core`, plan 00)

- Feed URLs: `${FEED_BASE_URL}/v1/feed.json`, `${FEED_BASE_URL}/v1/feed.json.sig` (base64 Ed25519 signature over the exact bytes of feed.json), `${FEED_BASE_URL}/v1/history/{id}.json`.
- Types: `PublisherInfo`, `StoreSnapshot`, `FeedSignal` (kinds `owner_changed`, `permissions_added`, `rating_drop`, `removed_from_store`), `FeedEntry`, `Incident`, `Feed`, `HistoryFile`, `LocalSnapshot`, `PermissionChange`, `Finding`, `Severity`.
- Rules: `assess()` turns a local snapshot plus its feed entry into findings. Severity per kind is fixed in PRD 01.
- Signing: `signFeed`, `verifyFeed`, `parseVerifiedFeed`.

## Phases

| Phase | Ships | Public? |
|---|---|---|
| 1 | Core + extension with local permission checks and feed client (fixture feed) | Private beta |
| 2 | Crawler + live feed; extension points at it | Public launch (store, Show HN) |
| 3 | Safety site + incident playbook | Public |
| 4 | Team plan | Paid |

## Success metrics

- Activation: share of installs that complete the first scan (target 90%).
- Value: share of weekly active users who saw at least one medium-or-higher finding in their first 30 days.
- Retention: week-4 retention of installs (target 40%; the extension is passive, so "active" means a scan ran and the side panel was opened at least once that month).
- Growth: installs per incident post; organic visits to safety pages.
- Revenue: paying teams and devices; MSPs signed.

## Risks

| Risk | Mitigation |
|---|---|
| Crawling the Chrome Web Store may break or conflict with Google's terms | Polite rate (about 1 request per second, daily per listing), cache, identify the crawler, legal review in roadmap P0.6; design keeps the extension useful (local checks) if the feed stops |
| `management` install warning ("Manage your apps, extensions, and themes") scares users | Explain it on the listing and in the first screenshot before install |
| Defamation claims from extension owners | Facts-only copy rules, dated evidence, correction contact on every page |
| Feed signing key leak lets an attacker push false alerts | Private key only in crawler secrets; key rotation procedure in PRD 02; extension embeds public key at build time |
| False positives erode trust | Conservative thresholds (rating drop uses error bounds), first scan is a silent baseline |

## Open questions (owner: founder)

- Final name, domain, trademark (P0.1).
- Team price: v1 uses USD 3 per device per month, first 3 devices free, 14-day trial (PRD 04). Revisit after 10 paying teams.
