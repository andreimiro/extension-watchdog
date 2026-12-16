# Watchdog safety site

Static Astro site with "Is {extension} safe?" fact pages, incident pages, landing,
methodology and privacy pages. It is rebuilt after each feed publish.

At build time `loadSiteData` downloads the feed, verifies its Ed25519 signature
(the build fails if verification fails), and fetches `v1/history/{id}.json` for
each page-eligible extension (at least 10,000 users or named in an incident).
Pages are pure models rendered by templates; no client-side JavaScript ships.

## Build environment

| Variable | Required | Meaning |
| --- | --- | --- |
| `SITE_URL` | yes | Canonical origin, e.g. `https://watchdog.example` |
| `FEED_BASE_URL` | production | Origin of the public feed (R2 bucket domain) |
| `FEED_PUBLIC_KEYS` | yes | Comma-separated Ed25519 public keys (hex) |
| `SUPPORT_EMAIL` | yes | Correction/contact email shown on every page |
| `STORE_LISTING_URL` | yes | Watchdog's own Chrome Web Store listing (call to action) |
| `SITE_FIXTURE_DIR` | tests/local | Replaces the network: read `v1/feed.json`, `v1/feed.json.sig`, `v1/history/{id}.json` from this directory instead of `FEED_BASE_URL` |

## Local build and test

```sh
pnpm install
pnpm --filter site test       # runs the real astro build against signed fixtures
pnpm --filter site typecheck
```

To run a one-off build locally, point `SITE_FIXTURE_DIR` at a directory laid out
like the feed (the tests' `makeFixtures` helper writes one: signed sample feed
plus a Tab Tidy history file) and set the variables above.

## Cloudflare Pages setup

1. Create a Pages project (for example `watchdog-site`) connected to this
   repository.
2. Build command: `pnpm --filter site build`. Output directory:
   `apps/site/dist`. Node 22, pnpm 9.
3. Set the build environment variables from the table above.
4. Pages serves the static output; no runtime or functions are needed.

## Rebuild on feed publish (deploy hook)

The crawler publishes the feed to R2 and then triggers a site rebuild:

1. In the Pages project settings, create a **deploy hook** ("Rebuild site"
   type). Copy its URL.
2. Store it as a crawler Worker secret so the publish flow can call it:

   ```sh
   wrangler secret put PAGES_DEPLOY_HOOK   # in apps/crawler
   ```

   The crawler already POSTs to `PAGES_DEPLOY_HOOK` after every publish
   (`apps/crawler/src/publish.ts`), so the site is rebuilt within minutes of
   each daily publish or incident-triggered publish.

## Deployment verification checklist

After the first deployment, on a live extension page:

- [ ] Confirm a signed-feed build was deployed (a tampered feed fails the
      build, so a deployed site is always a verified one).
- [ ] Run Lighthouse (SEO and accessibility): both must be at least 95.
      Not yet run: no Cloudflare account is configured at the time of writing.
- [ ] Open `/extensions/{id}/{slug}/` for a fixture entry and confirm the
      owner-change sentence and canonical URL.
- [ ] Submit a correction to `SUPPORT_EMAIL` and confirm the reply flow.
