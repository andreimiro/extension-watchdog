# PRD 01: Browser extension

Depends on: PRD 00. Build plan: plans/2026-12-16-01-extension.md

## Goal

Within one minute of install, show the user which of their installed extensions show warning signs, and keep watching quietly afterwards.

## User stories

- As a user, when I install it, I see a list of my extensions with any warning signs, without creating an account.
- As a user, I get a notification when an extension I have gets a new high or critical warning.
- As a user, I can disable a flagged extension in one click, open its store page, or dismiss a warning.
- As a user, I can see that nothing about me is sent anywhere.

## Functional requirements

FR-E1 **Inventory.** Read all installed items of type `extension` via `chrome.management.getAll()`, excluding Watchdog itself. Record for each: id, name, version, enabled, installType, mayDisable, permissions, hostPermissions, fromStore (updateUrl starts with `https://clients2.google.com/service/update2/crx`).

FR-E2 **Baseline.** The first scan stores snapshots and produces no permission-change findings and no notifications. After the first scan the dashboard page opens once.

FR-E3 **Local permission changes.** On each scan, compare each extension with its stored snapshot. Added permissions or host permissions (removals ignored, order and duplicates ignored) are recorded as a `PermissionChange` with the scan time. Keep changes for 90 days.

FR-E4 **Feed.** Download `v1/feed.json` and `v1/feed.json.sig` when the cached copy is older than 12 hours. Accept only if the Ed25519 signature verifies against the public key embedded at build time and the JSON parses. On any failure keep the last good feed. Feed is "stale" when its `generatedAt` is older than 7 days.

FR-E5 **Assessment.** Use core `assess()`. Kinds, severities and exact titles:

| Kind | Severity | Title | Condition |
|---|---|---|---|
| `incident` | from incident (`critical` or `high`) | incident title | extension id listed in a feed incident |
| `removed_from_store` | high | Removed from the Chrome Web Store | feed entry `latest.listed === false` |
| `owner_changed_with_permissions` | high | Publisher changed, then asked for more access | owner change within 180 days AND a permission addition (feed signal for the installed version, or local change) detected at or after the owner change |
| `owner_changed` | medium | Publisher changed | owner change within 180 days, no qualifying permission addition |
| `permissions_expanded_sensitive` | medium | Gained access to more of your data | permission addition within 90 days that includes a broad host pattern or a sensitive permission |
| `rating_drop` | medium | Recent reviews are much worse | feed `rating_drop` signal within 60 days |
| `permissions_changed` | info | Permissions changed | other permission additions within 90 days |
| `not_from_store` | info | Not installed from the Chrome Web Store | fromStore false and installType not `admin` |

Detail strings (exact formats):
- owner: `Listed publisher changed from "{from.name}" to "{to.name}" on {YYYY-MM-DD}.`
- owner with permissions: owner sentence + ` Version {version} added: {comma-separated additions}.`
- permissions: `Version {toVersion} added: {comma-separated additions}.`
- rating: `Recent reviews average {recent:1dp} stars, versus {listed:1dp} overall ({count} new ratings).`
- removed: `No longer listed on the Chrome Web Store as of {YYYY-MM-DD}.`
- not from store: `Installed from outside the Chrome Web Store ({installType}).`
- incident: incident summary.

Broad host patterns: `<all_urls>`, `*://*/*`, `http://*/*`, `https://*/*`. Sensitive permissions: `cookies`, `debugger`, `history`, `webRequest`, `webRequestBlocking`, `declarativeNetRequestWithHostAccess`, `proxy`, `management`, `nativeMessaging`, `scripting`, `tabs`, `clipboardRead`, `downloads`, `privacy`, `desktopCapture`, `tabCapture`, `pageCapture`.

FR-E6 **Scan triggers.** On install, on browser startup, every 6 hours (alarm `scan`), and 30 seconds after any management event (alarm `scan-soon`, re-created on each event so bursts collapse into one scan). Only one scan runs at a time.

FR-E7 **Badge.** Count of extensions with a non-dismissed high or critical finding; empty when zero; color `#B42318`.

FR-E8 **Notifications.** After a non-first scan, notify new non-dismissed high or critical findings not notified before. At most 3 per scan; if more, one summary: title `Extension Watchdog`, message `{n} extensions need your attention.` Clicking opens the dashboard page. A setting turns notifications off (default on).

FR-E9 **UI** (side panel on toolbar click; same app at `dashboard.html`):
- Status header: `All clear. No warning signs in your {n} extensions.` / `No warning signs. {k} notes to review.` / `{k} extensions worth a look.` (worst is medium) / `{k} extensions need your attention.` (worst is high or critical). k counts extensions with a non-dismissed finding at or above medium (info header: count of info findings).
- Feed line: ok `Feed updated {YYYY-MM-DD}.`; stale `Feed is more than 7 days old. Showing what we last knew.`; unavailable `Feed unavailable. Showing local checks only.`
- Cards sorted by worst severity, then name. Extensions without findings are collapsed under `No warning signs ({n})`.
- Card: name, version, `Disabled` label when disabled, findings with detail, actions: `Disable` (hidden when disabled or mayDisable false), `Open store page` (fromStore only), `Dismiss` per finding. Uncovered by feed: `Not tracked by the feed yet. Local permission checks still apply.`
- Settings: notifications toggle. Rescan button.
- Footer: `Your extension list never leaves this device. The only network request downloads the public Watchdog feed.` plus `Report a problem` (mailto SUPPORT_EMAIL with subject `Watchdog problem report v{version}`).
- Look and added labels: docs/design/design-system.md section 7 "Extension" (the mockup's "Your extensions" card). Fonts are bundled; nothing is loaded from a font CDN.

FR-E10 **Rating ask.** Once ever, a dismissible banner `Was this useful? A rating helps others find it.` with a store review link, shown when installed for at least 7 days AND the user has dismissed or acted on at least one finding.

FR-E11 **Uninstalled extensions.** Their snapshots, changes and findings are deleted on the next scan; a reinstall starts a new baseline for that extension (no change findings).

## Non-functional

- Manifest V3, Chrome 120+. Permissions exactly `management`, `storage`, `alarms`, `notifications`, `sidePanel`; no host permissions; no content scripts.
- No remote code, no analytics. Only network calls: the two feed files (and team API in PRD 04).
- A scan with 100 extensions completes in under 2 seconds excluding feed download.
- Feed parse plus verify of a 5 MB feed completes in under 1 second on a mid laptop.
- English UI in v1, strings in one module for later translation.

## Out of scope (v1)

Firefox and Edge builds (WXT makes them cheap later), uninstall action (Chrome requires its own prompt; Disable is enough), scanning extension code.

## Acceptance

- Fresh profile with 1 fixture extension listed in a fixture feed with `owner_changed`: dashboard shows `Publisher changed` within 60 seconds of install. (e2e)
- Feed signature invalid: UI shows `Feed unavailable. Showing local checks only.` and local checks still run. (unit + e2e)
- Store listing explains the management warning in its first screenshot (roadmap P1.6).
