# Incident playbook

What to do when a real-world extension incident breaks, so it reaches Watchdog users within hours instead of days. Roadmap P2.5.

**Preconditions (human items, not yet met):** Cloudflare account (P0.3), `ADMIN_TOKEN` and `FEED_PRIVATE_KEY` set as crawler secrets (P0.4), the site deployed. Until then this playbook is a draft procedure; the only live channel is the fixture feed in tests and local dev.

## What qualifies

An **incident** is a documented event affecting one or more Chrome extensions, where at least one credible published source names the extensions or the campaign. Examples: a popular extension's publisher changed and reviews collapsed afterward; a set of extensions was reported for behavior users did not expect; an extension was removed from the store following reports.

Not incidents (the crawler handles these as per-extension signals automatically): a rating drop alone, a single bad review wave, an unconfirmed rumor with no source, a permissions change without any reporting. If the only evidence is our own crawl, it is a signal, never an incident.

## Copy rules (non-negotiable)

- Every claim dated and sourced. The `summary` we write must state what happened and when, and point at the sources in `sourceUrls`.
- Facts-only rule: in our own words, never call a third-party extension malware, malicious, scam, unsafe or dangerous. The store page and extension dashboard display the incident title and summary verbatim, so the same rule applies to them. Words from the cited source may only be used as a direct quotation.
- If reporting uses strong words, quote it or soften to facts: "the extension's publisher changed on {date} and the next version asked for broader permissions" is the style.

## Watch sources

Check at least once a day (fits the loop's cadence):

| Source | Where |
|---|---|
| Chromium extensions community | groups.google.com/g/chromium-extensions (and -announce) |
| Security news | BleepingComputer, The Hacker News, Krebs on Security, Ars Technica security coverage |
| Reddit | r/chrome_extensions, r/cybersecurity, r/netsec (respect each subreddit's rules when posting later) |
| Google | Chrome releases blog and Chrome security blog for removals or disclosures |
| Our own data | a `rating_drop` spike on a widely used extension is a lead to investigate, not a finding to publish on its own |

## Steps, in order

1. **Verify (target: within 1 hour of noticing).** Confirm the story names extensions or a findable campaign. Get extension ids from the store URLs in the reporting. If ids cannot be pinned down, do not publish; note it and wait for better reporting.
2. **Draft.** Fill every field of the incident schema (`@watchdog/core` `IncidentSchema`):
   - `id`: lowercase slug, date-prefixed, e.g. `2026-12-coupon-affiliate-injection`.
   - `title`: factual, e.g. `A well-known extension changed hands in December 2026`.
   - `summary`: what happened, when, with the publisher/version names; quotation from the source only if needed.
   - `publishedAt`: ISO timestamp, UTC, no offset suffix.
   - `extensionIds`: at least one valid store id (32 lowercase a-p chars).
   - `sourceUrls`: at least one credible public URL.
   - `severity`: `high` for user-visible harm or broad reach; `critical` only for active, ongoing harm confirmed by multiple sources. There is no other severity; if it does not earn `high`, it is probably a signal, not an incident.
3. **Publish (target: within 4 hours of confirmation).** The admin endpoint validates, upserts (same id overwrites), and immediately republishes the signed feed, so the incident reaches users within the feed's ~1 hour cache window:

   ```
   curl.exe -X POST -H "Authorization: Bearer <ADMIN_TOKEN>" -H "Content-Type: application/json" --data @incident.json https://watchdog-crawler.<account>.workers.dev/admin/incidents
   ```

   Expect `{"ok":true}`. A 400 names the exact schema problem; a 401 means the token.
4. **Confirm.** `GET /v1/feed.json` shows the incident in `incidents`; the crawler triggers the Pages deploy hook so the incident page and index rebuild within minutes; open the page and read it once. Check one extension dashboard shows the incident finding for an affected id.
5. **Announce (same day).** Per roadmap P3.3: a short post on the relevant Reddit threads and X with the "how to check" steps first (install Watchdog, or open chrome://extensions and search the names), link second. Copy follows the same facts-only rule. Answer follow-up questions there.
6. **Correct or retract.** Same endpoint, same id, updated fields: the upsert replaces the record and republishes. If the story is retracted, update the summary to the retraction with its source and lower or keep severity as the facts support; do not silently delete. Site correction contact (`SUPPORT_EMAIL`, 2 business days) covers disputes.

## Roles

- **Loop/automation:** monitors sources, drafts the incident JSON, runs the publish and confirmation steps, writes the announcement copy for review.
- **Human (founder):** holds `ADMIN_TOKEN`, gives the go for a `critical` severity, approves the announcement copy before it posts externally, and owns the Reddit/X accounts.

## Timing targets recap

Notice to verification: 1 hour. Verification to publish: 4 hours. Publish to announcement: same day. Correction: within 1 business day of a credible correction appearing.
