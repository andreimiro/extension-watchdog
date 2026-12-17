# Demo video script and store screenshot shot list

The 30-second store demo video and the five store screenshots (roadmap P1.6). The copy follows the facts-only rules; the demo profile uses the fixture feed, so every alert shown is the fixture's own data, not a claim about a real extension.

**Preconditions before recording:**

- The brand re-skin (extension PR #10 / site PR #11) is merged, so the video shows the shipped UI, not the pre-brand one.
- A fresh Chrome profile with the extension built against the fixture feed (`SITE_FIXTURE_DIR` equivalent for the extension build; see apps/extension README) and the fixture extensions installed (Tab Tidy with `owner_changed` + permission expansion, a rating-drop entry, a removed-from-store entry).
- Recording: 1920x1080 for the video, screenshots exported at 1280x800 (the store's required size); hide bookmarks bar, default zoom, clean desktop background, no notifications.

## The 30-second script

Narration pace: about 3 words per second; the table gives the on-screen action for each block. Captions use the brand typography, not raw system text.

| Time | On screen | Narration | Caption |
|---|---|---|---|
| 0-4s | Title card over a blurred browser: the Watchdog logo and name | "Extensions change hands. Their new owners can ask for more access." | "Extension security checker" |
| 4-10s | Install flow; Chrome's permission dialog visible ("Manage your apps, extensions, and themes") | "Chrome will ask for one permission. Watchdog reads your extension list to check it, on your device. It is never uploaded." | "Why 'manage'? It reads the list locally." |
| 10-17s | Side panel opens, first scan runs, the Tab Tidy card appears with a red high finding | "Within a minute, everything you have installed gets checked. Here: the publisher changed on December 20th, and the next update asked for more access." | Quote the card verbatim: "Publisher changed, then asked for more access" |
| 17-22s | Cursor clicks Disable on the finding card; the Disabled label appears | "One click disables it. You can also open its store page, or dismiss the finding." | "Your call, one click" |
| 22-27s | Dashboard scrolls: collapsed "No warning signs" group, the removed-from-store card, the feed line "Feed updated 2026-12-17." | "Watchdog keeps checking quietly, every six hours, and only speaks up when something changes." | "Alerts only when something changes" |
| 27-30s | Footer close-up: "Your extension list never leaves this device." | "Open source. Your extension list never leaves this device." | "MIT licensed. Local first." |

Narration total: about 80 words; if the take runs long, trim scene 22-27s first.

Facts-only compliance: the only dated claim ("publisher changed on December 20th") is the fixture's own record; in a post-launch re-record with a real incident, that sentence must carry its source on screen.

## Store screenshot shot list (1280x800, in listing order)

1. **The warning, explained before install** (per the P1.4 brief): the Tab Tidy alert card at full width, with a one-line overlay caption: "Watchdog lists what changed, with dates. Your extension list never leaves this device."
2. **The all-clear state**: header "All clear. No warning signs in your 12 extensions." with the collapsed group visible.
3. **The medium tier**: header "2 extensions worth a look." with a rating-drop card expanded, showing the exact detail sentence.
4. **Settings and the privacy footer**: notifications toggle, Rescan now, and the footer line "Your extension list never leaves this device. The only network request downloads the public Watchdog feed."
5. **The notification**: the OS notification for a new high finding, with the dashboard behind it.

Editing notes: no cursor-highlight effects; brand colors only; each screenshot's text must be readable at store thumbnail size (check at 50% zoom before export); crop browser chrome, keep the side-panel frame.
