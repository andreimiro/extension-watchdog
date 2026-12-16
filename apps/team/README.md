# Watchdog team plan worker

Cloudflare Worker (Hono + D1) for the paid team plan: magic-link dashboard,
device enrollment and reports from the extension's opt-in team mode, alerts to
email and Slack, Stripe billing, and a monthly report email. The extension
side lives in `apps/extension/src/team/team-client.ts`.

Local development:

```sh
pnpm install
pnpm --filter team test        # vitest with @cloudflare/vitest-pool-workers and real D1
pnpm --filter team typecheck
pnpm --filter team dev         # wrangler dev (needs the vars below in .dev.vars)
```

## First deploy

1. **Create the D1 database and migrate it.**

   ```sh
   wrangler d1 create watchdog-team
   # put the printed database_id into wrangler.toml
   wrangler d1 migrations apply watchdog-team --remote
   ```

2. **Rate limiting binding.** `wrangler.toml` already declares the Workers
   Rate Limiting binding `RATE_LIMITER` (10 requests per 60 seconds, used by
   `POST /api/enroll`). It is a beta feature; if `wrangler deploy` rejects the
   `[[unsafe.bindings]]` block, confirm the current syntax in the Cloudflare
   docs (search "Workers rate limiting binding") before deploying.

3. **Set the secrets** (never commit them):

   ```sh
   wrangler secret put RESEND_API_KEY
   wrangler secret put EMAIL_FROM          # e.g. "Watchdog <team@watchdog.example>"
   wrangler secret put STRIPE_SECRET_KEY
   wrangler secret put STRIPE_WEBHOOK_SECRET
   wrangler secret put STRIPE_PRICE_ID
   ```

   `EMAIL_FROM` is also listed in `[vars]` for local dev; for production keep
   it as a secret. `APP_ORIGIN` in `[vars]` must match the domain you deploy
   on (next step).

4. **Custom domain.** Attach a custom domain (for example
   `team.watchdog.example`) to the worker in the Cloudflare dashboard and set
   `APP_ORIGIN` in `wrangler.toml` to exactly that origin. `APP_ORIGIN` builds
   sign-in links, checkout URLs and the same-origin guard for `/app` POSTs,
   so a mismatch breaks login and billing.

5. **Resend.** Add and verify the sending domain in Resend, then use an
   address on that domain for `EMAIL_FROM`. Sign-up, alerts and the monthly
   report all send through `POST https://api.resend.com/emails`.

6. **Stripe.** Create a product "Extension Watchdog team plan" with a
   recurring price of **USD 3 per device per month** (per-unit pricing) and
   put its price id in `STRIPE_PRICE_ID`. Add a webhook endpoint
   `${APP_ORIGIN}/webhooks/stripe` with the events
   `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, and put its signing secret in
   `STRIPE_WEBHOOK_SECRET`. Checkout uses a 14-day trial and the first 3
   devices are free, so the smallest paid quantity is 4.

7. **Deploy.**

   ```sh
   wrangler deploy
   ```

   The cron trigger (`0 8 1 * *`) sends the monthly report on the 1st at
   08:00 UTC.

## Verify on staging

With the extension built with `WXT_TEAM_API_BASE` pointing at the deployed
worker:

1. Open `${APP_ORIGIN}/signup`, sign up, follow the emailed magic link.
2. Create an enrollment token on `/app/enroll` and join from the extension's
   settings (Team mode section); the device appears on `/app/devices`.
3. Let a scan run (or press "Rescan now") with the fixture feed's Tab Tidy
   installed: one email and one Slack message arrive once, even if the
   report is retried.
4. Add a Slack incoming webhook channel on `/app/alerts`.
5. Complete a Stripe test-mode checkout for some device count on
   `/app/billing` and watch the seat limit change after the webhook lands.

## Chrome policy rollout (MSPs)

For company-managed Chrome, force-install the extension and set the team
values via managed storage. The extension's manifest declares
`storage.managed_schema` pointing at `managed_schema.json`, which validates
the policy values. On startup the extension enrolls itself once.

Example policy (Windows registry /
`Google Chrome` management, extension id `EXTENSION_ID`):

```jsonc
{
  "ExtensionSettings": {
    "EXTENSION_ID": {
      "installation_mode": "force_installed",
      "update_url": "https://clients2.google.com/service/update2/crx"
    }
  },
  "3rdparty": {
    "extensions": {
      "EXTENSION_ID": {
        "storage": {
          "managed": {
            "enrollmentToken": "TOKEN_FROM_THE_DASHBOARD",
            "deviceLabel": "Sales laptop 42",
            "apiBase": "https://team.watchdog.example"
          }
        }
      }
    }
  }
}
```

`deviceLabel` is optional (defaults to "Device"); `apiBase` must be set.
Revoking the enrollment token stops new enrollments but never removes
already enrolled devices.

## Operations notes

- Seat limits never tighten retroactively: cancelling a subscription drops
  the team to the free 3 seats, the 3 oldest devices keep reporting and the
  rest receive HTTP 402 without being deleted.
- All tokens (magic links, sessions, enrollment tokens, device keys) are
  stored only as SHA-256 hashes.
- Team deletion with data export (GDPR) is roadmap P4.5; to remove a team
  manually today, delete its rows from `teams`, `admins`, `devices`,
  `device_items`, `device_findings`, `alert_channels`, `alerts_sent` and
  `enrollment_tokens`.
