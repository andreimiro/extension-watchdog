# PRD 04: Team plan

Depends on: PRD 00, PRD 01 extension, core. Build plan: plans/2026-12-16-04-team-plan.md

## Goal

Let a small company or its IT provider see every extension on every enrolled device and get alerted when one turns bad, for a small per-device fee.

## Pricing (v1)

- Free: up to 3 devices.
- Paid: USD 3 per device per month, quantity chosen at checkout; 14-day trial. Stated on the pricing section before signup.
- Never paywall alerts in the individual extension.

## Functional requirements

FR-T1 **Signup and login** with email magic links (no passwords). `POST /signup {email, teamName}` creates team and admin and emails a link. `POST /login {email}` always shows `Check your email.` (no account enumeration). Links expire after 15 minutes and work once. Sessions last 30 days (HttpOnly, Secure, SameSite=Lax cookie).

FR-T2 **Enrollment tokens.** Admins create tokens (shown once), revoke them. Tokens only enroll; revoking does not remove enrolled devices.

FR-T3 **Enrollment.** Extension team mode: token from managed storage (`enrollmentToken`, `deviceLabel`, `apiBase` via Chrome policy, for MSP mass rollout) or typed in settings. `POST /api/enroll {token, label}` returns `{deviceId, deviceKey, teamName}`. Blocked with HTTP 402 when active devices reach the seat limit. Rate limited to 10 requests per minute per IP.

FR-T4 **Disclosure.** In team mode the extension shows a permanent line: `Team mode: your extension list is shared with {teamName}.` and the footer privacy line changes accordingly.

FR-T5 **Reports.** After each scan an enrolled extension sends `POST /api/report` with `Authorization: Device {deviceId}:{deviceKey}` and `{inventory: LocalSnapshot[], findings: Finding[]}` (max 500 items each, max 1 MB). The server replaces that device's inventory and updates `last_seen_at`. Idempotent.

FR-T6 **Alerts.** On each report, high or critical findings whose key was not alerted for that team are sent once to admins and configured channels (email, Slack incoming webhook). Message: `[Extension Watchdog] {extensionName} on {deviceCount} device(s): {title}. {detail}`.

FR-T7 **Dashboard.** Overview (devices, stale devices, findings by severity, extensions sorted by worst severity then device count), extension detail (devices that have it, findings), devices (label, last seen, stale when over 3 days, remove), enrollment tokens, alert channels, billing.

FR-T8 **Billing.** Stripe Checkout (subscription, per-device price, quantity) and Customer Portal. Webhooks set `plan` and `seat_limit`; idempotent by event id. Cancellation drops the seat limit to 3 at period end; extra devices stop being accepted for reports with HTTP 402 but are not deleted.

FR-T9 **Monthly report** email on the 1st at 08:00 UTC: active devices, extensions, findings by severity, top 5 extensions by severity and device count.

## Non-functional

- Cloudflare Workers (Hono, server-rendered JSX), D1, Rate Limiting binding, Resend for email, Stripe.
- Tokens, device keys and session ids stored only as SHA-256 hashes.
- POST routes under `/app` require `Origin` equal to `APP_ORIGIN`.
- CORS on `/api/*`: `Access-Control-Allow-Origin: *`, headers `Authorization, Content-Type` (auth is a header, not a cookie).
- GDPR: data processing agreement template and data deletion on team deletion (roadmap P4.5).

## Out of scope (v1)

SSO, multiple teams per admin, remote disable of extensions on devices, MSP multi-client console (MSPs create one team per client in v1).

## Acceptance

- Enroll a device, report a fixture finding of severity high, and receive exactly one Slack message and one email, even when the same report is sent twice.
