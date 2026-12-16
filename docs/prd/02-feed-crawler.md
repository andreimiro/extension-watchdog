# PRD 02: Feed crawler and signed feed

Depends on: PRD 00, core. Build plan: plans/2026-12-16-02-feed-crawler.md

## Goal

Every day, know for each tracked extension who publishes it, what it can access, whether it is still listed, and whether recent reviews collapsed. Publish that as one signed public file.

## Functional requirements

FR-C1 **Tracked set.** D1 table of extension ids. Seeded from a CSV (roadmap P2.1 builds the first list: top extensions by users, target 10,000) through `POST /admin/track`. Ids must match `^[a-p]{32}$`.

FR-C2 **Crawl schedule.** Cron every 15 minutes processes the 100 tracked ids with the oldest `last_crawled_at` (never crawled first), concurrency 4. About 9,600 listings per day, so each listing is crawled about daily.

FR-C3 **Listing parse.** Fetch `https://chromewebstore.google.com/detail/{id}`. Extract name, publisher (name, website, email, verified badge), users, rating, rating count, featured badge, version. Parser is built against recorded fixtures (plan task 2) and must fail soft: unknown fields become null, never crash the batch.

FR-C4 **Not found.** HTTP 404 or the store's "item not available" page counts as not found. Two consecutive not-found crawls set `listed: false` and emit `removed_from_store`. A later successful crawl sets `listed: true` again (no signal).

FR-C5 **Permissions.** When the listed version differs from the last snapshot (or there is none, or the version is unknown), download the CRX from `https://clients2.google.com/service/update2/crx?response=redirect&prodversion={CRX_PRODVERSION}&acceptformat=crx2,crx3&x=id%3D{id}%26uc`, read `manifest.json`, and record `permissions` and `hostPermissions` (MV3 `host_permissions`, MV2 host-like entries in `permissions`, plus all `content_scripts[].matches`). Skip CRX files over 30 MB; on any CRX failure keep the previous permissions.

FR-C6 **Signals.** Compare each new snapshot with the previous one:
- `owner_changed` when publisher name (trimmed, case-insensitive), website host, or email (case-insensitive) differs, and both snapshots have the field. A field going from null to a value, or the reverse, is not an owner change.
- `permissions_added` when the new version adds permissions or hosts.
- `rating_drop` using core `recentRating` against the snapshot closest to 30 days old, emitted when core `isRatingDrop` is true and no `rating_drop` signal for that id exists in the last 30 days.
- `removed_from_store` per FR-C4.

FR-C7 **Errors.** HTTP 429 or 5xx, timeouts, or parse failure: no snapshot, no signal, `last_crawled_at` still updated so the batch rotates. Error counts logged per batch.

FR-C8 **Publish.** Daily at 03:00 UTC and on `POST /admin/publish`: build the feed (every tracked id with at least one snapshot: latest snapshot plus signals from the last 180 days; all incidents), serialize, sign with the Ed25519 private key, upload `v1/feed.json` and `v1/feed.json.sig` to R2 with `Cache-Control: public, max-age=3600` and `Access-Control-Allow-Origin: *`. Write `v1/history/{id}.json` (change points over 365 days) for ids with snapshots newer than the last publish. Then call the Cloudflare Pages deploy hook when configured. Prune snapshots older than 400 days.

FR-C9 **Incidents.** `POST /admin/incidents` upserts an incident (core `IncidentSchema`) and triggers a publish, so an incident reaches users within about an hour (feed cache max-age).

FR-C10 **Admin auth.** All `/admin/*` routes require `Authorization: Bearer {ADMIN_TOKEN}`.

## Non-functional

- Cloudflare Workers paid plan (subrequests and CPU per invocation); D1; R2.
- Identify the crawler with a User-Agent: `ExtensionWatchdogCrawler/1.0 (+{SITE_URL}/methodology)`.
- Key management: `FEED_PRIVATE_KEY` as a Worker secret only. Rotation: generate a new pair, ship an extension version embedding both keys (verify accepts either), switch the crawler, remove the old key in the next version.

## Out of scope (v1)

Review text scraping, code analysis, extensions outside the tracked set (users can email a request).

## Acceptance

- Publishing from fixture data yields a feed that `parseVerifiedFeed` accepts with the matching public key.
- A recorded listing whose publisher changed produces exactly one `owner_changed` signal.
