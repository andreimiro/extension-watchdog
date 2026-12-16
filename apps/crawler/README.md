# Watchdog feed crawler

Cloudflare Worker that crawls tracked Chrome Web Store listings and CRX
manifests, detects owner, permission, rating and removal signals, stores
history in D1, and publishes a signed public feed plus per-extension history
to R2. Spec: `docs/prd/02-feed-crawler.md`.

## Layout

- `src/listing.ts`, `src/crx.ts`, `src/signals.ts`, `src/publish.ts` — pure modules
- `src/fetchers.ts`, `src/db.ts`, `src/crawl.ts`, `src/admin.ts` — I/O and orchestration
- `migrations/` — D1 schema
- `scripts/` — fixture capture, key generation, CSV seeding
- `test/` — Vitest suite running inside workerd
  (`@cloudflare/vitest-pool-workers`) against local D1 and R2 bindings

## Local development

```
npx pnpm@9 install
npx pnpm@9 --filter crawler test        # 54 tests in workerd
npx pnpm@9 --filter crawler typecheck
```

Fixtures for the listing parser were recorded from the live store with the
crawler user agent: `node scripts/capture-listing.ts <id> <name>`.

## Deploy runbook

One-time setup, all commands from `apps/crawler`:

1. **D1 database**

   ```
   npx wrangler d1 create watchdog-crawler
   ```

   Put the printed `database_id` into `wrangler.toml`, then apply migrations:

   ```
   npx wrangler d1 migrations apply watchdog-crawler --remote
   ```

2. **R2 bucket**

   ```
   npx wrangler r2 bucket create watchdog-feed
   ```

   Allow public reads with CORS (GET from any origin) so the extension and the
   safety site can fetch the feed. Save as `cors.json` and apply:

   ```json
   [
     {
       "AllowedOrigins": ["*"],
       "AllowedMethods": ["GET"],
       "AllowedHeaders": [],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

   ```
   npx wrangler r2 bucket cors put watchdog-feed --file cors.json
   ```

   Serve the bucket on a custom domain, for example
   `https://feed.<your-domain>`. In the Cloudflare dashboard: R2 → watchdog-feed
   → Settings → Public access → Connect a custom domain. The extension reads
   `${FEED_BASE_URL}/v1/feed.json`; set that base URL in the extension config.

3. **Secrets**

   Generate a signing key pair and store the private key as a Worker secret
   (never commit it). The public key goes into the extension build:

   ```
   node scripts/gen-keys.ts
   npx wrangler secret put FEED_PRIVATE_KEY
   npx wrangler secret put ADMIN_TOKEN
   npx wrangler secret put PAGES_DEPLOY_HOOK   # optional, safety site rebuild
   ```

4. **Set site vars.** Update `SITE_URL` in `wrangler.toml` to the real
   methodology page URL (it appears in the crawler's User-Agent) and keep
   `CRX_PRODVERSION` at the current stable Chrome major.

5. **Deploy**

   ```
   npx wrangler deploy
   ```

   This installs both cron triggers: `*/15 * * * *` (crawl batch of 100,
   concurrency 4) and `0 3 * * *` (publish).

6. **Seed the tracked set.** With a CSV of extension ids (one per line):

   ```
   $env:CRAWLER_URL = "https://watchdog-crawler.<account>.workers.dev"
   $env:ADMIN_TOKEN = "<token>"
   node scripts/seed.ts ..\..\data\top-extensions.csv
   ```

7. **First publish and verification**

   ```
   curl.exe -X POST -H "Authorization: Bearer <token>" https://watchdog-crawler.<account>.workers.dev/admin/publish
   curl.exe -i https://feed.<your-domain>/v1/feed.json
   ```

   The second call must return JSON with `Access-Control-Allow-Origin: *`.
   Verify the signature out of band:

   ```
   curl.exe -s https://feed.<your-domain>/v1/feed.json -o feed.json
   curl.exe -s https://feed.<your-domain>/v1/feed.json.sig -o feed.json.sig
   ```

   and check `feed.json.sig` against the public key with `@watchdog/core`'s
   `verifyFeed`.

### Key rotation (from PRD 02)

1. Run `node scripts/gen-keys.ts` for a new pair.
2. Ship an extension version embedding **both** public keys (`verifyFeed`
   accepts a rotation list).
3. Wait for the extension version to propagate, then
   `npx wrangler secret put FEED_PRIVATE_KEY` with the new private key.
4. Remove the old public key in the next extension version.

## Monitoring

`GET /health` returns `{ok: true}`. Error counts per batch are logged by the
crawl cron; check `wrangler tail` for `crawlBatch` stats lines.
