# Feed Crawler Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Cloudflare Worker that crawls tracked Chrome Web Store listings and CRX manifests, detects owner, permission, rating and removal signals, and publishes a signed public feed plus per-extension history to R2.

**Architecture:** One Worker with two cron triggers (crawl batch every 15 minutes, publish daily 03:00 UTC) and a small admin HTTP API. D1 stores tracked ids, snapshots (one row per successful crawl, pruned at 400 days), signals and incidents. Pure modules (parser, CRX reader, signal detection, history compression) are separated from I/O (fetchers, D1, R2) and tested with recorded fixtures and Miniflare.

**Tech Stack:** Cloudflare Workers, D1, R2, wrangler, TypeScript, fflate (unzip), Vitest with `@cloudflare/vitest-pool-workers` (use the Vitest version it requires), `@watchdog/core`.

**Spec:** docs/prd/02-feed-crawler.md (FR-C1 to FR-C10)

## Global Constraints

- Ids match core `EXTENSION_ID_RE`.
- Crons: `*/15 * * * *` (crawl, batch 100, concurrency 4) and `0 3 * * *` (publish).
- User-Agent on every outbound request: `ExtensionWatchdogCrawler/1.0 (+${SITE_URL}/methodology)`.
- Listing URL `https://chromewebstore.google.com/detail/{id}`. CRX URL `https://clients2.google.com/service/update2/crx?response=redirect&prodversion={CRX_PRODVERSION}&acceptformat=crx2,crx3&x=id%3D{id}%26uc`; `CRX_PRODVERSION` is a var set to the current stable Chrome major (for example `143.0`). Max CRX 30 MB.
- R2 keys: `v1/feed.json`, `v1/feed.json.sig`, `v1/history/{id}.json`; `Cache-Control: public, max-age=3600`. Bucket CORS rule: GET from any origin.
- Feed contains signals from the last 180 days; history covers 365 days; snapshots pruned after 400 days.
- Secrets: `ADMIN_TOKEN`, `FEED_PRIVATE_KEY`; optional `PAGES_DEPLOY_HOOK`.

## Review Focus

- The store answers 200 with an "item not available" page instead of 404: must count as not found, and removal needs 2 consecutive misses. Test in Task 6.
- 429 or 5xx from the store: no snapshot, no signal, and the id rotates to the back of the queue so one bad id cannot block the batch. Test in Task 6.
- Publisher text differs only in case, whitespace or `www.`: no owner change. Test in Task 5.
- CRX missing, too large or corrupt: previous permissions kept, no `permissions_added`. Test in Task 6.
- Publishing with an empty database: a valid, signed, empty feed. Test in Task 7.

---

## File structure

```
apps/crawler/
  package.json, tsconfig.json, wrangler.toml, vitest.config.ts
  migrations/0001_init.sql
  src/env.ts          Env type
  src/index.ts        fetch + scheduled handlers
  src/listing.ts      parseListing (pure)
  src/crx.ts          extractManifest (pure)
  src/fetchers.ts     fetchListing, fetchCrx
  src/signals.ts      samePublisher, detectSignals (pure)
  src/db.ts           D1 helpers
  src/crawl.ts        crawlBatch
  src/publish.ts      buildFeed, compressHistory, publish
  src/admin.ts        admin routes
  scripts/capture-listing.ts, scripts/gen-keys.ts, scripts/seed.ts
  test/fixtures/listings/{name}.html + {name}.expected.json
  test/*.test.ts
  README.md           deploy runbook
```

### Task 1: Worker scaffold and schema

**Files:**
- Create: `apps/crawler/package.json`, `tsconfig.json`, `wrangler.toml`, `vitest.config.ts`, `migrations/0001_init.sql`, `src/env.ts`, `src/index.ts`
- Test: `apps/crawler/test/schema.test.ts`

**Interfaces:**
- Produces: `type Env = { DB: D1Database; FEED: R2Bucket; ADMIN_TOKEN: string; FEED_PRIVATE_KEY: string; PAGES_DEPLOY_HOOK?: string; SITE_URL: string; CRX_PRODVERSION: string }`. Schema:

```sql
CREATE TABLE tracked (id TEXT PRIMARY KEY, added_at TEXT NOT NULL, last_crawled_at TEXT, consecutive_not_found INTEGER NOT NULL DEFAULT 0);
CREATE INDEX tracked_last_crawled ON tracked(last_crawled_at);
CREATE TABLE snapshots (id TEXT NOT NULL, captured_at TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (id, captured_at));
CREATE TABLE signals (id TEXT NOT NULL, detected_at TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL);
CREATE INDEX signals_id_detected ON signals(id, detected_at);
CREATE TABLE incidents (id TEXT PRIMARY KEY, published_at TEXT NOT NULL, data TEXT NOT NULL);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
```

`snapshots.data` is a core `StoreSnapshot` JSON plus `name`; `signals.data` is a core `FeedSignal` JSON.

- [ ] **Step 1: Write the failing test**: after migrations, `SELECT name FROM sqlite_master WHERE type='table'` includes `tracked`, `snapshots`, `signals`, `incidents`, `meta`; `GET /health` returns 200 `ok`.
- [ ] **Step 2: Run** `pnpm --filter crawler test`, expect FAIL.
- [ ] **Step 3: Implement** scaffold; `vitest.config.ts` uses `defineWorkersConfig` with `miniflare.d1Databases`, `r2Buckets`, and `readD1Migrations` applied in a setup file.
- [ ] **Step 4: Run**, expect PASS.
- [ ] **Step 5: Commit** `feat(crawler): scaffold and schema`.

### Task 2: Listing parser (spike plus fixtures)

**Files:**
- Create: `apps/crawler/scripts/capture-listing.ts`, `apps/crawler/src/listing.ts`, `apps/crawler/test/fixtures/listings/*`
- Test: `apps/crawler/test/listing.test.ts`

**Interfaces:**
- Produces: `type ParsedListing = { notAvailable: boolean; name: string | null; publisher: PublisherInfo | null; users: number | null; rating: number | null; ratingCount: number | null; featured: boolean; version: string | null }`, `parseListing(html: string): ParsedListing`.

- [ ] **Step 1: Capture fixtures.** `capture-listing.ts {id} {name}` saves the listing HTML to `test/fixtures/listings/{name}.html`. Capture four: `verified-featured` (a featured extension with a verified publisher), `no-email` (publisher without email), `small` (under 1,000 users), `removed` (an id known to be taken down; save whatever the store returns, with HTTP status in a sidecar `{name}.status`).
- [ ] **Step 2: Write expected values independently.** For each fixture, open the same listing in a browser and write `{name}.expected.json` (`ParsedListing` shape) by reading the page, not the parser output.
- [ ] **Step 3: Choose the extraction strategy** by inspecting the HTML: prefer structured data embedded in the page (JSON in script tags) over CSS class names, which change often. Record the choice and the markers used in a comment at the top of `listing.ts`.
- [ ] **Step 4: Write the failing tests**: for each fixture, `parseListing(html)` deep-equals `{name}.expected.json`; `parseListing('<html></html>')` returns all-null fields with `notAvailable: false` and does not throw; the `removed` fixture yields `notAvailable: true` (when its status is 200).
- [ ] **Step 5: Run**, expect FAIL. **Step 6: Implement.** Users text like `1,000,000+ users` parses to `1000000`. **Step 7: Run**, expect PASS.
- [ ] **Step 8: Commit** `feat(crawler): listing parser with recorded fixtures`.

### Task 3: CRX manifest extraction

**Files:**
- Create: `apps/crawler/src/crx.ts`
- Test: `apps/crawler/test/crx.test.ts`

**Interfaces:**
- Produces: `type ManifestInfo = { version: string; permissions: string[]; hostPermissions: string[] }`, `extractManifest(crx: Uint8Array): ManifestInfo` (throws `CrxError`).

CRX3 layout: bytes 0 to 3 `Cr24`, uint32 LE version (3), uint32 LE header length N, header, then a ZIP. CRX2: magic, version 2, uint32 public key length, uint32 signature length, then ZIP. Host detection for MV2 `permissions` entries: `<all_urls>` or matching `/^(\*|https?|wss?|ftp|file):\/\//`. `hostPermissions` = MV3 `host_permissions` + MV2 host-like permissions + every `content_scripts[].matches`, deduped and sorted. `permissions` = remaining entries, sorted.

- [ ] **Step 1: Write the failing tests** (build CRX bytes in the test with fflate `zipSync` and a synthetic header): MV3 manifest `{version:'2.4.0', permissions:['storage','cookies'], host_permissions:['https://a.example/*'], content_scripts:[{matches:['<all_urls>']}]}` gives `{version:'2.4.0', permissions:['cookies','storage'], hostPermissions:['<all_urls>','https://a.example/*']}`; MV2 `permissions:['tabs','http://*/*']` splits correctly; CRX2 header works; bad magic throws `CrxError` with message `Not a CRX file`; ZIP without manifest throws `CrxError` with `manifest.json not found`.
- [ ] **Step 2: Run**, FAIL. **Step 3: Implement** with `unzipSync(zip, { filter: f => f.name === 'manifest.json' })`. **Step 4: Run**, PASS.
- [ ] **Step 5: Commit** `feat(crawler): crx manifest extraction`.

### Task 4: Fetchers

**Files:**
- Create: `apps/crawler/src/fetchers.ts`
- Test: `apps/crawler/test/fetchers.test.ts`

**Interfaces:**
- Produces: `type ListingResult = { status: 'ok'; html: string } | { status: 'not_found' } | { status: 'error'; httpStatus: number | null; message: string }`, `fetchListing(id: string, env: Pick<Env,'SITE_URL'>, fetchFn: typeof fetch): Promise<ListingResult>`, `type CrxResult = { status: 'ok'; bytes: Uint8Array } | { status: 'too_large' } | { status: 'error'; message: string }`, `fetchCrx(id: string, env: Pick<Env,'SITE_URL'|'CRX_PRODVERSION'>, fetchFn: typeof fetch): Promise<CrxResult>`.

Rules: 404 is `not_found`; other non-2xx or thrown errors are `error`; 15-second timeout via `AbortSignal.timeout(15000)`; CRX `Content-Length` over 30 MB is `too_large` without reading the body, and a body that exceeds 30 MB while streaming is also `too_large`.

- [ ] **Step 1: Write the failing tests** with a mocked `fetchFn`: exact URLs and User-Agent header are used; 404 maps to `not_found`; 503 maps to `error` with `httpStatus 503`; a rejected fetch maps to `error` with `httpStatus null`; `Content-Length: 40000000` maps to `too_large`.
- [ ] **Step 2: Run**, FAIL. **Step 3: Implement.** **Step 4: Run**, PASS.
- [ ] **Step 5: Commit** `feat(crawler): fetchers`.

### Task 5: Signal detection

**Files:**
- Create: `apps/crawler/src/signals.ts`
- Test: `apps/crawler/test/signals.test.ts`

**Interfaces:**
- Consumes: `StoreSnapshot`, `FeedSignal`, `PublisherInfo`, `recentRating`, `isRatingDrop` (core).
- Produces: `samePublisher(a: PublisherInfo, b: PublisherInfo): boolean`, `detectSignals(prev: StoreSnapshot | null, next: StoreSnapshot, ctx: { ratingBaseline: StoreSnapshot | null; lastRatingDropAt: string | null; now: Date }): FeedSignal[]` (never emits `removed_from_store`; Task 6 owns that).

Normalization: name trimmed, inner whitespace collapsed, lowercased; website reduced to lowercased host without a leading `www.`; email lowercased. A field is compared only when both sides are non-null. Permission additions are checked only when `prev.version !== next.version`; `added` = new permissions sorted, then new hosts sorted. Rating drop: `recentRating(baseline, next)` and `isRatingDrop(next.rating, recent)`, suppressed when `lastRatingDropAt` is within 30 days of `now`. All emitted signals use `detectedAt = now.toISOString()`.

- [ ] **Step 1: Write the failing tests**: `'Jane Dev '` vs `'jane  dev'` same; `https://www.janedev.example/about` vs `https://janedev.example` same; email `null` vs a value same; name change gives one `owner_changed` with `from` and `to`; version `1.0` to `1.1` adding `cookies` and `<all_urls>` gives `permissions_added` with `added ['cookies','<all_urls>']`; same version with different permissions gives nothing; `prev null` gives `[]`; baseline `{4.6,200}` and next `{3.9,300}` gives `rating_drop {recentRating: 2.5, listedRating: 3.9, recentCount: 100}` (rating to 1 decimal); same with `lastRatingDropAt` 10 days ago gives no rating signal.
- [ ] **Step 2: Run**, FAIL. **Step 3: Implement.** **Step 4: Run**, PASS.
- [ ] **Step 5: Commit** `feat(crawler): signal detection`.

### Task 6: Crawl batch

**Files:**
- Create: `apps/crawler/src/db.ts`, `apps/crawler/src/crawl.ts`
- Modify: `apps/crawler/src/index.ts` (scheduled handler for `*/15 * * * *`)
- Test: `apps/crawler/test/crawl.test.ts`

**Interfaces:**
- Consumes: Tasks 2 to 5.
- Produces: `crawlBatch(env: Env, deps: { fetch: typeof fetch; now: Date }, batchSize = 100): Promise<{ crawled: number; ok: number; notFound: number; errors: number }>`; db helpers `nextBatch(db, n): Promise<string[]>` (never crawled first, then oldest), `latestSnapshot(db, id)`, `snapshotNear(db, id, at: Date)` (latest snapshot captured at or before `at`, else the oldest), `lastSignalAt(db, id, kind)`, `insertSnapshot`, `insertSignals`, `markCrawled(db, id, at, consecutiveNotFound)`.

Per id: fetch listing. `ok` and not `notAvailable` with name and publisher present: fetch CRX only when listing version is null or differs from the latest snapshot version (or no snapshot); on CRX failure keep previous permissions (empty when none); build `StoreSnapshot` (`listed: true`), detect signals with baseline `snapshotNear(now - 30 days)`, insert, reset not-found count. `not_found` or `notAvailable`: increment count; at exactly 2 and when the latest snapshot is listed, insert a copy with `listed: false` and `capturedAt: now` plus a `removed_from_store` signal. `error` or missing name/publisher: count an error. Always `markCrawled`.

- [ ] **Step 1: Write the failing tests** (Miniflare D1, mocked fetch returning fixture HTML and synthetic CRX):
  - first crawl inserts one snapshot and no signals;
  - second crawl with a publisher-changed fixture (copy of `verified-featured.html` with the publisher name edited in the test) inserts `owner_changed`;
  - 404 once: no snapshot or signal, count 1; twice: `listed false` snapshot and one `removed_from_store`; a later ok crawl resets the count and stores `listed: true` with no signal;
  - 503: no snapshot, `errors 1`, `last_crawled_at` updated;
  - unchanged version: CRX fetched zero times on the second crawl; CRX `too_large`: permissions copied from the previous snapshot and no `permissions_added`;
  - `nextBatch` returns never-crawled ids first and respects the limit.
- [ ] **Step 2: Run**, FAIL. **Step 3: Implement** (concurrency 4 with a small promise pool). **Step 4: Run**, PASS.
- [ ] **Step 5: Commit** `feat(crawler): crawl batch`.

### Task 7: Publish

**Files:**
- Create: `apps/crawler/src/publish.ts`
- Modify: `apps/crawler/src/index.ts` (scheduled handler for `0 3 * * *`)
- Test: `apps/crawler/test/publish.test.ts`

**Interfaces:**
- Consumes: `FeedSchema`, `HistoryFile`, `signFeed` (core), db helpers.
- Produces: `buildFeed(db: D1Database, now: Date): Promise<Feed>` (entries sorted by id), `compressHistory(snapshots: StoreSnapshot[]): StoreSnapshot[]` (keeps the first snapshot of each run of consecutive snapshots with equal version, normalized publisher, listed, featured, permissions and hostPermissions), `publish(env: Env, deps: { fetch: typeof fetch; now: Date }): Promise<{ entries: number; histories: number }>`.

`publish`: build feed, `JSON.stringify(feed)` to bytes, sign, `FEED.put` both files with `httpMetadata: { contentType, cacheControl: 'public, max-age=3600' }`; write history files for ids with a snapshot captured after `meta.last_published_at` (365 days, compressed); set `meta.last_published_at = now`; delete snapshots older than 400 days; POST to `PAGES_DEPLOY_HOOK` when set.

- [ ] **Step 1: Write the failing tests**: feed from seeded rows parses with core `parseFeed` and `verifyFeed` succeeds on the stored bytes and signature with the test public key; a 181-day-old signal is excluded and a 180-day-old one included; incidents are included; empty DB gives `entries: []` and a valid signature; `compressHistory` of `[A, A(users changed), B(version 2), B]` gives `[A, B]`; a second publish with no new snapshots writes 0 history files; the deploy hook URL receives one POST; a 401-day-old snapshot is deleted.
- [ ] **Step 2: Run**, FAIL. **Step 3: Implement.** **Step 4: Run**, PASS.
- [ ] **Step 5: Commit** `feat(crawler): signed publish to r2`.

### Task 8: Admin API, scripts and deploy runbook

**Files:**
- Create: `apps/crawler/src/admin.ts`, `apps/crawler/scripts/gen-keys.ts`, `apps/crawler/scripts/seed.ts`, `apps/crawler/README.md`
- Modify: `apps/crawler/src/index.ts`
- Test: `apps/crawler/test/admin.test.ts`

**Interfaces:**
- Produces routes: `POST /admin/track {ids: string[]}` returns `{added: number}`; `POST /admin/incidents` (core `Incident`) upserts then publishes, returns `{ok: true}`; `POST /admin/publish` returns `{entries, histories}`. All require `Authorization: Bearer {ADMIN_TOKEN}`, else 401 `{error:'Unauthorized'}`. Invalid input returns 400 `{error: string}` (for ids: `Invalid extension id: {id}`).
- Scripts: `gen-keys.ts` prints `{"privateKeyHex": ..., "publicKeyHex": ...}`; `seed.ts {csvPath}` reads one id per line and posts in chunks of 500 using `CRAWLER_URL` and `ADMIN_TOKEN` env vars.

- [ ] **Step 1: Write the failing tests**: missing or wrong token gives 401; `track` with one bad id gives 400 naming it and inserts nothing; `track` twice with the same ids reports `added` 0 the second time; posting an incident stores it and the next feed contains it.
- [ ] **Step 2: Run**, FAIL. **Step 3: Implement** (constant-time token compare). **Step 4: Run**, PASS.
- [ ] **Step 5: Write `README.md` runbook**: create D1 and R2, apply migrations (`wrangler d1 migrations apply`), set the bucket CORS rule and custom domain, `wrangler secret put ADMIN_TOKEN` and `FEED_PRIVATE_KEY`, deploy, seed, trigger the first publish, verify `curl.exe {FEED_BASE_URL}/v1/feed.json` returns JSON with `Access-Control-Allow-Origin: *`. Key rotation steps from PRD 02.
- [ ] **Step 6: Commit** `feat(crawler): admin api, scripts and runbook`.
