# Extension Watchdog: docs

Working name. A Chrome extension that tells you when an extension you already have changed owner, gained access to more of your data, or got much worse reviews. Facts, not accusations. Your extension list stays on your device.

## Read in this order

1. [prd/00-overview.md](prd/00-overview.md): product, principles, architecture, shared contracts
2. [roadmap.md](roadmap.md): every task (build and go-to-market) in order, with owners and exit criteria
3. PRDs per part:
   - [prd/01-extension.md](prd/01-extension.md)
   - [prd/02-feed-crawler.md](prd/02-feed-crawler.md)
   - [prd/03-safety-site.md](prd/03-safety-site.md)
   - [prd/04-team-plan.md](prd/04-team-plan.md)
4. Design (applies to the website, the extension and the team dashboard):
   - [design/design-system.md](design/design-system.md): measured colors, fonts, components, per-surface layout
   - [design/landing-hero.md](design/landing-hero.md): the landing page, box by box
   - [design/landing-hero-mockup.jpeg](design/landing-hero-mockup.jpeg): the source mockup
5. Build plans (TDD, task by task), executed in this order:
   - [plans/2026-12-16-00-core.md](plans/2026-12-16-00-core.md)
   - [plans/2026-12-17-05-brand.md](plans/2026-12-17-05-brand.md)
   - [plans/2026-12-16-01-extension.md](plans/2026-12-16-01-extension.md)
   - [plans/2026-12-16-02-feed-crawler.md](plans/2026-12-16-02-feed-crawler.md)
   - [plans/2026-12-16-03-safety-site.md](plans/2026-12-16-03-safety-site.md)
   - [plans/2026-12-16-04-team-plan.md](plans/2026-12-16-04-team-plan.md)

## Repository layout (target)

```
extension-watchdog/
  packages/core/        shared types, feed schema, risk rules, signing
  packages/brand/       design tokens, fonts, component CSS, icons, logo (used by every app)
  apps/extension/       WXT + Preact Chrome extension (MV3)
  apps/crawler/         Cloudflare Worker: crawls store listings, publishes the signed feed
  apps/site/            Astro static site: "Is X safe?" pages and incidents
  apps/team/            Cloudflare Worker (Hono): team dashboard, device reports, billing
  docs/                 this folder
```
