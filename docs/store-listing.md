# Chrome Web Store listing

Copy for the extension's store listing (roadmap P1.4). Status: draft.

- The product name is the working name (roadmap P0.1 picks the final one); every field below is written to survive a rename.
- The copy follows the facts-only rules: no banned words in our own words, every dated claim sourced, third-party extensions described by dated facts only.
- Needs the human's legal pass (roadmap P0.6) before submission.

## Listing fields

- Name (max 75): Extension Watchdog - extension security checker
- Summary (max 132): Checks the extensions you already have for warning signs like a changed publisher or new permissions. Local, open source.
- Category: Tools (pick the closest match in the developer dashboard; the list is only selectable there)
- Language: English

## Description

```
Extensions change hands, get new owners, and quietly ask for more access than you granted. Extension Watchdog checks the ones you already have and tells you when something changed.

WHAT IT CHECKS

- Publisher changed: the listed publisher of an extension you have changed recently, with the date and both publisher names.
- New access: an extension added broad or sensitive permissions after you installed it.
- No longer listed on the Chrome Web Store.
- Recent reviews are much worse than the listing's overall rating.
- Public incidents naming one of your extensions, quoted from their published sources with links.

HOW IT WORKS

- Open the side panel: within a minute you see every installed extension with its findings, sorted worst first. Extensions with nothing to note are collapsed.
- The first scan is a silent baseline. It lists your extensions and notifies nothing; findings about permission changes start from the second scan.
- A quiet rescan runs every 6 hours, on browser startup, and shortly after any extension is installed, updated or removed.
- One click on a finding disables that extension, opens its store page, or dismisses the finding.
- Free for individuals, forever. Alerts are never paywalled.

PRIVACY

- Your extension list never leaves this device. The only network request Watchdog makes downloads the public Watchdog feed, a signed data file about extensions that changed. Nothing about you is sent anywhere.
- No analytics, no telemetry, no remote code. The feed is signed with Ed25519 and Watchdog rejects a tampered feed and keeps the last good one.
- Open source (MIT): https://github.com/andreimiro/extension-watchdog

WHY CHROME SAYS "MANAGE YOUR APPS, EXTENSIONS, AND THEMES"

Chrome shows that warning because Watchdog can read your installed extension list, and can disable one when you click Disable yourself. Watchdog never changes, updates or removes anything on its own: every read happens on your device, the extension list is never uploaded, and the only write is the Disable button you click.

THE EVIDENCE

A review of 48 documented extension incidents from 2018 to 2026 found that about 22 of them would have been caught by watching for an owner change or a copycat listing. Source: https://web-highlights.com/blog/are-chrome-extensions-safe/

Something wrong on one of our pages or findings? Email the support address on our site and we will review it within 2 business days.
```

## Permission justifications (submission form)

- management: Reads the list of installed extensions and their permissions so Watchdog can compare each one with its stored baseline and the public Watchdog feed, and disables a single extension when the user clicks the Disable button on a finding card. The read happens entirely on the device; the extension list is never uploaded. Watchdog never installs, updates, enables or removes anything on its own. Without this permission the product cannot work: comparing your installed extensions against the feed is its whole function.
- storage: Stores the first-scan baseline of your extensions and your settings (for example, notifications on or off) on this device only.
- alarms: Schedules the quiet rescan every 6 hours, on browser startup, and shortly after an extension changes.
- notifications: Tells you when an extension you have gets a new high or critical finding. On by default; one tap in settings turns it off, and at most 3 notifications go out per scan (more becomes one summary).
- sidePanel: Opens the dashboard in the browser's side panel so the scan result sits next to what you are doing.

## First screenshot brief (feeds P1.6)

The first screenshot must explain the warning before install (roadmap P1.4):

1. Show the side panel with a real alert from the fixture feed, for example "Publisher changed, then asked for more access" with the detail line "Listed publisher changed from ... on 2026-11-20. Version 2.3 added: <all_urls>."
2. Overlay one caption line: "Watchdog lists what changed, with dates. Your extension list never leaves this device."
3. Further screenshots (P1.6): the all-clear state, the collapsed "No warning signs" group, a Disable click in progress, the settings page with the notifications toggle.

## Remaining before submission (human items)

- Final name (P0.1), developer account (P0.2), support email and site URLs set by the name decision.
- Legal pass on this copy and the privacy policy (P0.6).
- Graphic assets (P1.6): icon 128x128, screenshots 1280x800, small promo tile 440x280.
- Privacy policy URL: the site's /privacy/ page once the site is deployed.
