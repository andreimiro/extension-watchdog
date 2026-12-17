# Landing page hero: build spec

Source mockup: `landing-hero-mockup.jpeg` (same folder). Colors, fonts, sizes and component classes come from `design-system.md`; this file says where each piece goes. Where the words and the picture disagree, the words win.

## 1. What to build

The site header and the hero of the landing page `/`, in the safety site (Astro, static output, no client-side JavaScript; see `docs/prd/03-safety-site.md`). The sections below the hero are listed in section 7.

Do not build the browser window around the page in the mockup (traffic-light dots, address bar, tab icons). That frame is part of the image only.

## 2. Copy

Use the "Ship" column. The "Mockup" column is what the image shows; those lines make claims the product cannot back up (section 8).

| Slot | Mockup | Ship |
|---|---|---|
| Logo wordmark | Extension Watchdog | Extension Watchdog |
| Nav links (in order) and targets | How it works, What we check, Extension database, Pricing, FAQ | same text; `/#how-it-works`, `/#what-we-check`, `/extensions/`, `/#pricing`, `/#faq` |
| Header button | Scan free → | Add to Chrome → |
| Chip | Built for Chrome users | Built for Chrome users |
| H1 line 1 | Are your Chrome | Are your Chrome |
| H1 line 2 | extensions safe? | extensions safe? |
| Lead paragraph | Extension Watchdog checks permissions, trackers, and risky behavior in seconds — so you know exactly what your Chrome extensions can do. | Extension Watchdog warns you when an extension you already use changes owner, gains new permissions, or gets pulled from the store, so you find out before it turns on you. |
| Primary button | Scan my extensions → | Add to Chrome, it's free → |
| Secondary button | See how it works | See how it works |
| Trust item 1 | No install needed | Your list never leaves your browser |
| Trust item 2 | Results in seconds | Checks daily |
| Trust item 3 | Private by design | Open source (MIT) |
| Social proof | ★★★★★ Trusted by 120,000+ Chrome users | Omit until real numbers exist (keep the 24px of space empty so the hero height matches) |
| Preview card title | Your extensions | Your extensions |
| Preview card subtitle | 4 installed · Scanned just now | 4 installed |
| Preview pill | Last scan: 2m ago | Last check: 2m ago |
| Floating card A | 3 extensions / Marked Safe | 3 extensions / No issues found |
| Floating card B | 12 trackers / Blocked this week | 1 owner change / Caught this week |
| Risk footer | Overall risk / Low / 1 extension needs review | Overall risk / Medium / 1 extension worth a look |
| Info bar | Permissions, trackers & risky code checked | Owner, permissions, ratings & store status checked |

Preview rows (sample data, not real extensions):

| # | Tile | Name | Description | Pill |
|---|---|---|---|---|
| 1 | `ew-tile--blue`, letter "a" | AdBlock Lite | Blocks ads & pop-ups | ok, `No issues` |
| 2 | `ew-tile--green`, letter "G" | Grammar Helper | Writing & grammar checks | ok, `No issues` |
| 3 | `ew-tile--navy`, `moon` icon | Dark Mode Pro | Dark themes for any site | warn, `Review` (row tone warn) |
| 4 | `ew-tile--purple`, `scissors` icon | Screenshot Pro | Capture & annotate pages | ok, `No issues` |

The preview uses the same status mapping as the extension (design-system section 7), so it shows what the real side panel shows: one row to review makes the overall risk Medium, with the gauge marker at 50%.

## 3. Tokens used here

Everything below names tokens and classes from `design-system.md`. Page CSS may not contain hex values.

## 4. Layout

Content container: max width 1200px, centered, 32px side padding. Page background `--ew-bg`.

**Header** (height 80px): one row, items vertically centered.
- Left: `ew-logo` (40px mark, wordmark).
- Center: the five nav links, 32px apart, nav link style; the link for the current page uses `--ew-ink` and `aria-current="page"`.
- Right: `ew-btn ew-btn--primary ew-btn--pill` with the text and an `arrow-right` icon after it.

**Hero**: two columns, 48px gap, top padding 64px, bottom padding 96px. Left column 46% wide, right column the rest. Both columns vertically centered against each other.

Left column, top to bottom, left aligned:
1. `ew-chip` with the `shield` icon. 24px below it:
2. H1 on two lines exactly as in the copy table (each line a block `<span>`). The word "extensions" uses `--ew-gradient-text` as its text fill (`background-clip: text; color: transparent`). Under that word only, a hand-drawn swoosh: an inline SVG path, 4px round-capped stroke, filled with the same gradient, curving slightly up to the right, 10px below the baseline, as wide as the word. 24px below:
3. Lead paragraph, lead style, max width 480px. 32px below:
4. Button row, 12px gap: `ew-btn ew-btn--primary` (`shield-check` icon, text, `arrow-right`) linking to the store listing; `ew-btn ew-btn--secondary` with a 28px `--ew-chip-bg` circle holding a `--ew-brand-500` `play` icon, then the text, linking to `#how-it-works`. 24px below:
5. Trust row: three items, 24px apart, each a 16px icon (`circle-check` in `--ew-teal-500`, `zap` in `--ew-brand-500`, `lock` in `--ew-teal-500`) and a 14px `--ew-text-muted` label.

Right column: a relative-positioned area about 560px wide holding:
1. **Preview card**, `ew-card`:
   - `ew-card__header`: `ew-tile ew-tile--soft` with `shield`; title and subtitle; right slot `ew-pill ew-pill--ok ew-pill--dot` with the preview pill text.
   - 16px below: the four `ew-row`s from the table. Each row: tile; text block (name, description, then `ew-glyphs` with `eye`, `code`, and `shield`, or `triangle-alert` with `ew-glyph--warn` on row 3); flexible space; pill.
   - 20px below, after a 1px `--ew-border` top border and 16px padding: the risk footer. Left: `Overall risk` (small label), the risk word (big number style, `--ew-warning-600`), the subtitle (small label). Right: `ew-gauge` 200px wide with `--ew-gauge-pos: 50%`.
   - 12px below the risk footer, still inside the card: `ew-infobar` with `shield`, the info bar text, `chevron-right`.
2. **Floating card A**, `ew-float`, absolute, top -48px, right -32px: `ew-tile ew-tile--soft` recolored with `--ew-success-100` and a `--ew-success-500` `shield-check`; two lines (14px 700 `--ew-ink`, then small label); a `--ew-success-500` `check` at the right.
3. **Floating card B**, `ew-float`, absolute, anchored below the info bar at the preview card's bottom-left corner, left -40px, top flush with the card's bottom edge (`bottom: -88px`, B's own height, so the anchor holds if B's height changes — never overlapping the info bar's text): `target` in `--ew-brand-500` at top left and `trending-up` in `--ew-teal-500` at top right, then the two lines in the same styles as card A, about 150px wide. (Round 1 placed card B at left -130px, which pushed it into the hero copy column over the "See how it works" button and the "Open source (MIT)" label; the corner anchor keeps it over the preview card's own lower-left corner. The earlier alternative — indenting the risk footer text — was rejected: at a 66px indent the risk word would still sit under card B's right edge.)

**Decoration** (`ew-blob`, `ew-dots`, `ew-sparkle`): two blobs behind the right column (`--ew-blob-blue` top right, `--ew-blob-cyan` bottom center, each about 480px wide); one 6x6 dot grid top right of the header and one bottom left of the hero (3px `--ew-dot` dots, 14px apart); four `--ew-sparkle` plus signs (10px) around the preview card.

The preview card is a picture of the product, so mark it inert: `aria-hidden="true"` on its inner content and a `<figure>` with a visually hidden `<figcaption>`: "Example of the Extension Watchdog panel with one extension to review".

## 5. Responsive

- 1024px and wider: as above.
- 768 to 1023px: nav links move into a `<details>` menu (summary is a `menu` icon button labelled "Menu"); the hero stacks, left column first, right column centered below at max width 560px; H1 48px.
- Below 768px: H1 40px; buttons full width and stacked; trust items on separate lines; floating cards, dot grids and sparkles hidden.

## 6. Logo

`ew-logo`: the logo mark from `@watchdog/brand/assets/logo-mark.svg` inlined at 40px, then the wordmark as text.

## 7. Sections below the hero

Each section: `id` as listed, 64px vertical padding, centered H2, content in the container.

1. `how-it-works`: H2 `How it works`; three `ew-card`s in a row (stacked below 768px), each with an `ew-tile--soft` icon, an H3 and one sentence: `Install` (`shield-check`): `Add Watchdog to Chrome. It reads your extension list on your device.`; `Compare` (`refresh-cw`): `Every day it checks that list against a public, signed feed of store changes.`; `Get warned` (`bell`): `If an extension changes owner, gains permissions or is pulled, you get a notification.`
2. `what-we-check`: H2 `What we check`; a 2-column list of five `ew-row`s: owner changes, new permissions, rating drops, removals from the store, known incidents, each with one sentence from PRD 01 FR-E5.
3. `pricing`: H2 `Pricing`; two `ew-card`s: `Personal` / `Free, forever` / `All checks, notifications, no account`; `Teams` / `$3 per device per month, first 3 devices free` / `Coming soon` pill (neutral) / `A dashboard and alerts for every browser in your company.`
4. `faq`: H2 `FAQ`; `<details>` items. Must include: `Why does Chrome say Watchdog can "Manage your apps, extensions, and themes"?` answered with the management sentence from plan 03 Task 4; `Does my extension list leave my computer?` answered `No. Watchdog downloads one public file and compares it on your device. Nothing about your browser is sent anywhere.`; `Is it open source?` answered with the GitHub link.
5. Footer: logo, links (Methodology, Privacy, Incidents, GitHub), `© {year} Extension Watchdog`.

## 8. Why some copy differs from the mockup

- "No install needed" and "Scan my extensions": a web page cannot read which extensions a browser has installed. The product only works as an installed extension.
- "12 trackers blocked" and "trackers & risky code checked": the product does not block trackers or analyze code. It checks owner changes, new permissions, rating drops, store removals and known incidents.
- "Trusted by 120,000+ Chrome users" and five stars: there are no users yet. A made-up number is a false claim and breaks Chrome Web Store and advertising rules.
- Scores out of 100: the product reports four severity levels, not a number.
- Risk "Low" next to a row that needs review: the product would show "Medium" for that state.
- "Safe" pills: Watchdog reports facts and does not certify anything as safe (PRD 00 principles), so the ok pill reads `No issues`.

## 9. Acceptance checks (no vision needed)

A Playwright test against the built site (`astro preview`) at 1440x900 and 390x844:
1. Text: every "Ship" string from section 2 is present; none of these are present: `No install needed`, `trackers`, `120,000`, `/100`, `Marked Safe`.
2. Order: header, then chip, H1, lead, buttons and trust row in that vertical order (compare `boundingBox().y`).
3. Columns: at 1440px the preview card's left edge is right of the H1's right edge; at 390px it is below the trust row.
4. Sizes: H1 computed `font-size` is `60px` at 1440 and `40px` at 390; both hero buttons are 56px tall; H1 computed `font-family` starts with `"Plus Jakarta Sans Variable"`; the lead's starts with `"Inter Variable"`.
5. Colors: the H1 line 1 computed color is `rgb(10, 22, 64)` (`--ew-ink`); the warn row's background is `rgb(254, 242, 226)` (`--ew-warning-50`) and contains "Dark Mode Pro"; exactly one row has that background.
6. Fonts load locally: every request the page makes for a font goes to the site's own origin, and `document.fonts.check('800 60px "Plus Jakarta Sans Variable"')` is true.
7. Accessibility: `@axe-core/playwright` reports zero violations; exactly one `h1`.
8. No JavaScript: the built `index.html` has no `<script>` tags other than `application/ld+json`.
9. Visual: save `test-results/hero-1440.png`. A person or a vision-capable model compares it with `landing-hero-mockup.jpeg` and lists differences; each one is fixed or explained in section 8.
