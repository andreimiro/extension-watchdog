# Roadmap and task list

Legend: [B] build (has a plan), [G] go-to-market, [O] ops or legal. Exit criteria must be true before the next phase starts.

## Phase 0: Decisions and accounts (week 1)

- [ ] P0.1 [O] Pick final name; check the domain and a trademark search (EUIPO, USPTO). Update `FEED_BASE_URL`, `SITE_URL`, `APP_ORIGIN`, `SUPPORT_EMAIL` defaults.
- [ ] P0.2 [O] Chrome Web Store developer account (one-time fee) with a named publisher, a real website and a support email.
- [ ] P0.3 [O] Cloudflare account on Workers paid plan; create D1 databases `watchdog-crawler`, `watchdog-team`; R2 bucket `watchdog-feed` with custom domain; Pages project `watchdog-site`.
- [ ] P0.4 [O] Generate the feed key pair (plan 02 task 8 script); store the private key in a password manager and as a Worker secret only.
- [ ] P0.5 [O] GitHub repo (public, MIT) for `extension-watchdog`.
- [ ] P0.6 [O] Short legal review: crawling the store, facts-only copy rules, privacy policy, and the billing entity for Stripe (company or sole trader in Romania).

Exit: domain, accounts and keys exist.

## Phase 1: Core and extension, private beta (weeks 2 to 4)

- [ ] P1.1 [B] plans/2026-12-16-00-core.md
- [ ] P1.1b [B] plans/2026-12-17-05-brand.md (design system from docs/design; before the extension UI)
- [ ] P1.1c [O] Final logo drawing (dog in a shield, docs/design/design-system.md section 6) replaces the placeholder `logo-mark.svg`; re-render the toolbar icons.
- [ ] P1.2 [B] plans/2026-12-16-01-extension.md (uses the fixture feed until Phase 2)
- [ ] P1.3 [G] Recruit 10 to 20 beta users personally (friends in IT, r/chrome_extensions). "0 to 100 is usually just you talking to people one at a time."
- [ ] P1.4 [G] Write the store listing: title with "extension security checker", description, permission justification for `management`, first screenshot shows a real alert and explains the warning.
- [ ] P1.5 [O] Privacy policy text (also used by the site in Phase 3).
- [ ] P1.6 [G] Store screenshots and a 30-second demo video.

Exit: 10 beta users ran it for a week; no false-positive complaints open.

## Phase 2: Live feed and public launch (weeks 5 to 7)

- [ ] P2.1 [O] Build the first tracked list (target 10,000 ids, top by users from public top charts) as CSV.
- [ ] P2.2 [B] plans/2026-12-16-02-feed-crawler.md
- [ ] P2.3 [B] Extension release pointing at the live feed (config change plus store upload).
- [ ] P2.4 [G] Launch: Show HN ("open source, local, alerts when an extension you have changes owner"), r/chrome_extensions and r/SideProject "why I built it" post, r/privacy where rules allow.
- [ ] P2.5 [G] Incident playbook written: watch sources (security news, Chromium extensions group, r/cybersecurity), add incident via admin API, post within hours.

Exit: feed publishes daily for 7 days without manual fixes; 500 installs.

## Phase 3: Safety site and content engine (weeks 8 to 10)

- [ ] P3.1 [B] plans/2026-12-16-03-safety-site.md (landing page matches docs/design/landing-hero-mockup.jpeg)
- [ ] P3.2 [G] Submit sitemap to Google Search Console and Bing Webmaster Tools.
- [ ] P3.3 [G] For every new incident: incident page, short post on Reddit and X with the "how to check" steps, link to the extension.
- [ ] P3.4 [G] Answer "is X safe?" questions on Reddit with the relevant fact page (helpful first, link second).

Exit: 2,000 installs; safety pages indexed; at least one incident cycle executed end to end.

## Phase 4: Team plan and revenue (weeks 11 to 15)

- [ ] P4.1 [B] plans/2026-12-16-04-team-plan.md
- [ ] P4.2 [G] Pricing section on the site; "Watchdog for teams" landing page with a Chrome policy example for MSP rollout.
- [ ] P4.3 [G] List 20 MSPs (Romania first, then EU) on LinkedIn; personal outreach offering a free month for feedback.
- [ ] P4.4 [G] Monthly report email doubles as a sales tool: send a sample report to prospects.
- [ ] P4.5 [O] Data processing agreement template, terms of service, Stripe tax settings.

Exit: 5 paying teams.

## Metrics to track from Phase 2

Installs, first-scan completion, share of users with a medium-or-higher finding in 30 days, week-4 retention, installs per incident post, safety page visits, paying teams, devices.
