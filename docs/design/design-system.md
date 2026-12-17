# Design system

One visual language for the website, the extension and the team dashboard. The source of truth is the mockup `landing-hero-mockup.jpeg` in this folder. Colors below were measured from its pixels (2026-12-17), not guessed. Code gets every value from the `@watchdog/brand` package (plan `docs/plans/2026-12-17-05-brand.md`); no app defines its own hex values.

## 1. Rules

1. Fills, borders, icons, gradients and backgrounds use the measured value exactly.
2. Text must meet WCAG AA: 4.5:1 for text under 18.66px bold or 24px regular, 3:1 above that. Where a measured text color fails, it is darkened by the smallest step that passes; those values are marked "adjusted" with the measured value beside them. Small text in a JPEG always measures lighter than it was drawn, so the adjusted values are closer to the intent, not further.
3. Fonts are bundled with each app (`@fontsource-variable` packages). Nothing is loaded from Google Fonts or any other CDN, so the extension's "no network calls except the feed" rule holds.
4. All class names start with `ew-`; all custom properties start with `--ew-`.

## 2. Color tokens

| Token | Value | Source | Used for |
|---|---|---|---|
| `--ew-bg` | `#FBFCFE` | measured, page background | page background |
| `--ew-surface` | `#FFFFFF` | measured, card | cards, secondary button, floating cards |
| `--ew-surface-tint` | `#F4F7FE` | measured, area around the card | alternate section background |
| `--ew-blob-blue` | `#E1EEFE` | measured, right blob | decorative blob |
| `--ew-blob-cyan` | `#DEF1FA` | measured, lower blob | decorative blob |
| `--ew-border` | `#E5EAF0` | measured, row border | card, row, input and secondary button borders |
| `--ew-dot` | `#C6D2E8` | measured, dot grid | decorative dot grids |
| `--ew-sparkle` | `#7CC0CB` | measured, plus signs | decorative plus signs |
| `--ew-ink` | `#0A1640` | measured, H1 and wordmark | headings, wordmark, extension names, big numbers, active nav link |
| `--ew-text` | `#3B4556` | measured, lead paragraph | body text, nav links |
| `--ew-text-muted` | `#626A78` | adjusted from `#687180` | descriptions, subtitles, small labels |
| `--ew-brand-600` | `#034BE5` | measured, button gradient start | gradient start, text links |
| `--ew-brand-500` | `#1C66E3` | measured, play icon | icons on light backgrounds |
| `--ew-teal-500` | `#08B1B6` | measured, button gradient end | gradient end, teal icons |
| `--ew-chip-bg` | `#D8E9F9` | measured, chip | chip, soft icon tiles, play circle |
| `--ew-chip-text` | `#1E6CA3` | adjusted from `#1F6FA8` | chip text |
| `--ew-infobar` | `#E2ECF6` | measured, bar under the gauge | info bar |
| `--ew-success-100` | `#D8F6EA` | measured, "Safe" pill | ok pill background, ok icon tile |
| `--ew-success-500` | `#12BD83` | measured, gauge left and status dot | dots, icons, gauge start |
| `--ew-success-600` | `#10A875` | adjusted from `#12BD83` (large text) | the "Low" risk word (20px bold) |
| `--ew-success-700` | `#087C4F` | adjusted from `#0A9F65` | ok pill text |
| `--ew-warning-50` | `#FEF2E2` | measured, highlighted row | warn row background |
| `--ew-warning-100` | `#F8E7CB` | measured, warning pill | warn pill background |
| `--ew-warning-600` | `#A8700F` | measured, score "62" | warning icons, "Medium" risk word |
| `--ew-warning-700` | `#915E08` | adjusted from `#B7770A` | warn pill text |
| `--ew-caution-400` | `#F2CE3C` | measured, gauge middle | gauge middle |
| `--ew-danger-500` | `#FA5E5F` | measured, gauge right | gauge end |
| `--ew-danger-50` | `#FEF3F2` | not in mockup, same lightness as `--ew-warning-50` | danger row background |
| `--ew-danger-100` | `#FEE4E2` | not in mockup, same lightness as `--ew-warning-100` | danger pill background |
| `--ew-danger-700` | `#B42318` | not in mockup; the extension badge color | danger pill text, "High" risk word, toolbar badge |
| `--ew-star` | `#F6C221` | measured, stars | rating stars |
| `--ew-tile-blue` | `#1175E8` | measured, "a" tile | letter tile |
| `--ew-tile-green` | `#0FA96F` | adjusted from `#0FAC71` (white letter at 3:1) | letter tile |
| `--ew-tile-navy` | `#0F2658` | measured, moon tile | letter tile |
| `--ew-tile-purple` | `#7239F6` | measured, scissors tile | letter tile |

Gradients:

| Token | Value | Used for |
|---|---|---|
| `--ew-gradient` | `linear-gradient(90deg, #034BE5 0%, #08B1B6 100%)` | primary buttons, header button, logo shield |
| `--ew-gradient-text` | `linear-gradient(90deg, #0745D7 0%, #08A496 100%)` (end adjusted from `#09B2A3`) | the word "extensions" in the H1, the swoosh |
| `--ew-gradient-gauge` | `linear-gradient(90deg, #12BD83 0%, #F2CE3C 50%, #FA5E5F 100%)` | risk gauge |

Button labels sit over the left and middle of `--ew-gradient` (white on `#034BE5` is 6.68:1, on the midpoint 4.58:1). Only the arrow icon sits over the teal end.

## 3. Typography

Two families, both SIL Open Font License, bundled with every app:

- `--ew-font-display`: `'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, sans-serif` (package `@fontsource-variable/plus-jakarta-sans`). For headings, the wordmark, buttons, big numbers and card titles.
- `--ew-font-body`: `'Inter Variable', 'Inter', system-ui, sans-serif` (package `@fontsource-variable/inter`). For everything else.

A picture does not carry font names. These two are the closest open fonts to the mockup's letterforms (geometric, tight, double-storey "a", straight-tailed "y"). The visual check in section 8 confirms them; if a reviewer finds a closer match, change only these two tokens.

Type scale (sizes for the website at 1440px wide; the extension uses the "Extension" column):

| Role | Family | Website | Extension | Weight | Line height | Letter spacing | Color |
|---|---|---|---|---|---|---|---|
| H1 | display | 60px | n/a | 800 | 1.05 | -0.02em | `--ew-ink` |
| H2 (section title) | display | 40px | n/a | 800 | 1.15 | -0.015em | `--ew-ink` |
| H3 | display | 20px | 15px | 700 | 1.3 | -0.01em | `--ew-ink` |
| Wordmark | display | 20px | 16px | 700 | 1 | -0.01em | `--ew-ink` |
| Lead | body | 18px | n/a | 400 | 1.6 | 0 | `--ew-text` |
| Body | body | 16px | 13px | 400 | 1.6 | 0 | `--ew-text` |
| Nav link | body | 15px | n/a | 500 | 1 | 0 | `--ew-text`, active `--ew-ink` |
| Button | display | 16px | 13px | 600 | 1 | 0 | white or `--ew-ink` |
| Chip | body | 13px | 12px | 600 | 1 | 0 | `--ew-chip-text` |
| Card title | display | 15px | 15px | 700 | 1.3 | 0 | `--ew-ink` |
| Row name | body | 14px | 14px | 600 | 1.3 | 0 | `--ew-ink` |
| Row description | body | 13px | 12px | 400 | 1.4 | 0 | `--ew-text-muted` |
| Pill | body | 12px | 11px | 600 | 1 | 0 | per tone |
| Big number / risk word | display | 20px | 20px | 800 | 1 | -0.01em | per tone |
| Small label | body | 12px | 11px | 500 | 1.3 | 0 | `--ew-text-muted` |

## 4. Space, radius, shadow

- Space scale `--ew-space-1` to `--ew-space-9`: 4, 8, 12, 16, 24, 32, 48, 64, 96 px.
- Radius: `--ew-radius-sm` 8px (icon tiles), `--ew-radius-md` 12px (buttons, rows, floating cards, info bar), `--ew-radius-lg` 16px (cards), `--ew-radius-full` 999px (pills, chip, header button).
- Shadow: `--ew-shadow-card` `0 12px 32px rgba(16, 24, 40, 0.08)`; `--ew-shadow-float` `0 8px 24px rgba(16, 24, 40, 0.12)`; `--ew-shadow-button` `0 6px 16px rgba(3, 75, 229, 0.25)` (primary button only).
- Blobs: `filter: blur(60px)`, opacity 0.7.

## 5. Components (`@watchdog/brand/components.css`)

| Class | Look |
|---|---|
| `ew-btn` | inline-flex, centered, gap 8px, `--ew-radius-md`, display font 600, no border. Height 56px, padding 0 24px. |
| `ew-btn--primary` | `--ew-gradient` background, white text, `--ew-shadow-button`. Hover: `filter: brightness(1.05)`. |
| `ew-btn--secondary` | `--ew-surface` background, 1px `--ew-border`, `--ew-ink` text. |
| `ew-btn--ghost` | transparent, `--ew-text` text, underline on hover. |
| `ew-btn--pill` | `--ew-radius-full`, height 44px, padding 0 22px (the header button). |
| `ew-btn--sm` | height 32px, padding 0 12px, 13px text (extension actions). |
| `ew-chip` | inline-flex, gap 6px, `--ew-chip-bg`, `--ew-chip-text`, padding 6px 12px, `--ew-radius-full`, 16px icon. |
| `ew-pill` | inline-flex, gap 4px, padding 4px 8px, `--ew-radius-full`, pill type. Tones: `ew-pill--ok` (`--ew-success-100` / `--ew-success-700`), `ew-pill--warn` (`--ew-warning-100` / `--ew-warning-700`), `ew-pill--danger` (`--ew-danger-100` / `--ew-danger-700`), `ew-pill--neutral` (`--ew-surface-tint` / `--ew-text-muted`). `ew-pill--dot` adds a 6px `--ew-success-500` dot before the text. |
| `ew-card` | `--ew-surface`, 1px `--ew-border`, `--ew-radius-lg`, `--ew-shadow-card`, padding 20px (16px in the extension). |
| `ew-card__header` | flex row, gap 12px, align center; tile, then title over subtitle, then a right-aligned slot. |
| `ew-tile` | 36px square, `--ew-radius-sm`, centered white glyph or letter (display 800, 20px, so it counts as large text). Colors: `ew-tile--blue`, `--green`, `--navy`, `--purple`, and `ew-tile--soft` (`--ew-chip-bg` with a `--ew-brand-500` icon). |
| `ew-row` | flex row, gap 12px, align center, padding 12px, 1px `--ew-border`, `--ew-radius-md`; rows stack with 8px gap. Tones: `ew-row--warn` (`--ew-warning-50` background, border same color), `ew-row--danger` (`--ew-danger-50`). |
| `ew-glyphs` | flex, gap 6px, 14px icons in `--ew-text-muted`; `ew-glyph--warn` uses `--ew-warning-600`. |
| `ew-gauge` | 8px tall, `--ew-radius-full`, `--ew-gradient-gauge`; a 14px white marker with a 2px `--ew-border` ring centered at `left: var(--ew-gauge-pos)`; three 11px labels (Low, Medium, High) under the left, middle and right. |
| `ew-infobar` | flex row, gap 8px, `--ew-infobar` background, `--ew-radius-md`, padding 10px 14px, 13px `--ew-text`, 16px leading icon, trailing chevron pushed right. |
| `ew-float` | `--ew-surface`, `--ew-radius-md`, `--ew-shadow-float`, padding 12px 16px. |
| `ew-logo` | inline-flex, gap 10px; the logo mark (40px on the site, 28px in the extension) and the wordmark. |
| `ew-blob`, `ew-dots`, `ew-sparkle` | decoration; `aria-hidden="true"`, `pointer-events: none`. |

Focus: every interactive element shows `outline: 2px solid var(--ew-brand-600); outline-offset: 2px` on `:focus-visible`.

## 6. Icons and logo

Icons are Lucide (ISC license), stroke width 2, drawn at 14, 16 or 20px, color from `currentColor`. The brand package ships the SVG inner markup for exactly these names: `shield`, `shield-check`, `arrow-right`, `play`, `circle-check`, `zap`, `lock`, `eye`, `code`, `triangle-alert`, `check`, `chevron-right`, `chevron-down`, `target`, `trending-up`, `moon`, `scissors`, `menu`, `star`, `refresh-cw`, `bell`, `database`, `cookie`, `app-window`, `mouse-pointer-click`, `globe`, `clock`, `puzzle`, `panel-right`. The last eight draw Chrome permission types on extension pages: `database` = storage, `cookie` = cookies, `app-window` = tabs, `mouse-pointer-click` = activeTab, `clock` = alarms, `puzzle` = management, `panel-right` = sidePanel, and `globe` = host patterns; `bell` = notifications.

Logo mark (`@watchdog/brand/assets/logo-mark.svg`, 64x64 viewBox): a shield filled with `--ew-gradient`; inside, a white dog head facing slightly right (pointed ears, snout, one dark `--ew-ink` eye); a 22px `--ew-success-500` circle with a white check overlapping the shield's lower right. Until the final drawing exists, the placeholder is the same shield with a white `shield-check` style checkmark and the green badge. The wordmark is live text ("Extension Watchdog", wordmark style), never part of the SVG.

Toolbar icons: the logo mark rendered to PNG at 16, 32, 48 and 128 px.

## 7. Surfaces

### Website

`docs/design/landing-hero.md` specifies the header and hero box by box. Every other page (extension pages, incidents, methodology, privacy) uses the same header and footer, `--ew-bg` background, a 1200px container, H1 at 48px, content inside `ew-card` blocks, and pills for permission flags (`Every website` = `ew-pill--danger`, `Sensitive` = `ew-pill--warn`).

### Extension

The side panel is the mockup's "Your extensions" card, made real. Layout, top to bottom, inside `--ew-bg` with 12px padding:

1. Rating ask (when shown, PRD 01 FR-E10): an `ew-float` with the PRD text, a `Rate it` link and a `Dismiss` ghost button.
2. One `ew-card`, full width:
   - `ew-card__header`: `ew-tile--soft` with the `shield` icon; title `Your extensions`; subtitle `{n} installed`; right slot `ew-pill ew-pill--ok ew-pill--dot` with `Last check: {relative}`.
   - Rows for extensions with a non-dismissed finding, in PRD order. Each row: letter tile (first letter or digit of the name, uppercased; color by `(sum of the id's char codes) mod 4` over blue, green, navy, purple); name; second line `Version {v}` plus ` · Disabled` when disabled; optional third line `Not tracked by the feed yet. Local permission checks still apply.`; glyphs (`eye` when a host permission is broad, `code` when a permission is sensitive, then `triangle-alert` with `ew-glyph--warn` for warn or danger tone, else `shield`); right-aligned status pill. Under the row, each finding shows its title (14px 600), detail (13px) and actions as `ew-btn--sm`: `Disable` (primary), `Open store page` (secondary), `Dismiss` (ghost).
   - `No warning signs ({n})`: a `<details>` whose rows carry the ok pill.
   - Risk footer (top border 1px `--ew-border`, 16px padding top): `Overall risk` small label; the risk word; the PRD status header sentence as its subtitle; the gauge on the right (full width under the text when the panel is narrower than 420px).
   - `ew-infobar` as a `<details>` summary: `shield` icon, the PRD feed line, `chevron-down`. Opening it shows Settings (notifications toggle) and a `Rescan` secondary small button with the `refresh-cw` icon.
3. Footer below the card: the PRD privacy sentence and `Report a problem`, 12px `--ew-text-muted`.

The dashboard page shows the same app centered at max width 760px, with a header row holding the logo mark and wordmark, plus the two background blobs.

Status mapping (from `presentSeverity` in the brand package):

| Worst finding | Pill tone | Pill label | Row tone | Risk word | Gauge position |
|---|---|---|---|---|---|
| none | ok | `No issues` | default | `Low` (`--ew-success-600`) | 12% |
| info | neutral | `Note` | default | `Low` | 12% |
| medium | warn | `Review` | warn | `Medium` (`--ew-warning-600`) | 50% |
| high | danger | `Needs attention` | danger | `High` (`--ew-danger-700`) | 80% |
| critical | danger | `Act now` | danger | `High` | 95% |

Relative time for `Last check`: under 1 minute `just now`; under 60 minutes `{m}m ago`; under 24 hours `{h}h ago`; else `{d}d ago`.

### Team dashboard

Server-rendered pages link `@watchdog/brand/styles.css`, use the site header without nav links, and show device lists as `ew-row` items with the same pills.

## 8. Checks

- Contrast: the brand package test computes the ratio for every text pair in section 2 and the gradient label pairs, and fails below the rule in section 1.
- No foreign hex values: a test in each app fails if its own CSS contains a hex color (all colors come from `--ew-` tokens).
- No remote fonts: built CSS and HTML contain no `http` URL in `url(...)` or `<link rel="stylesheet">`.
- Visual: the brand package has a static `demo/index.html` showing every component. The site's hero and the extension's side panel are screenshotted in their end-to-end tests. A person or a vision-capable model compares those screenshots with `landing-hero-mockup.jpeg` and lists differences; each difference is fixed or explained in this document.
