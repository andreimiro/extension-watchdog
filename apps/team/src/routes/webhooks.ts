import { Hono } from 'hono';
import { FREE_DEVICE_LIMIT } from '../env';
import type { AppEnv } from '../index';

/**
 * Stripe webhook endpoint. Verification goes through the injected Stripe
 * client; the event id is claimed with INSERT OR IGNORE before processing so
 * a redelivered or concurrent event applies exactly once.
 */
export const webhookRoutes = new Hono<AppEnv>();

const ACTIVE_STATUSES = new Set(['trialing', 'active']);
const INACTIVE_STATUSES = new Set(['canceled', 'unpaid']);

webhookRoutes.post('/webhooks/stripe', async (c) => {
  const body = await c.req.text();
  const signature = c.req.header('Stripe-Signature') ?? '';
  const stripe = c.get('deps').stripe(c.env);
  let event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, signature, c.env.STRIPE_WEBHOOK_SECRET);
  } catch (error) {
    console.error('stripe webhook verification failed', error);
    return c.text('Invalid signature', 400);
  }

  const claimed = await c.env.DB.prepare(
    'INSERT OR IGNORE INTO stripe_events (id, processed_at) VALUES (?, ?)',
  )
    .bind(event.id, c.get('deps').now().toISOString())
    .run();
  if ((claimed.meta.changes ?? 0) < 1) {
    return c.text('ok');
  }

  const object = event.data.object;
  const teamId = object.metadata?.teamId;
  if (teamId) {
    const isSubscriptionEvent = event.type.startsWith('customer.subscription.');
    const endsFreePlan =
      event.type === 'customer.subscription.deleted' ||
      (isSubscriptionEvent && object.status !== undefined && INACTIVE_STATUSES.has(object.status));
    const goesPaid =
      isSubscriptionEvent && object.status !== undefined && ACTIVE_STATUSES.has(object.status);

    if (endsFreePlan) {
      await c.env.DB.prepare(
        "UPDATE teams SET plan = 'free', seat_limit = ? WHERE id = ?",
      )
        .bind(FREE_DEVICE_LIMIT, teamId)
        .run();
    } else if (goesPaid) {
      // Seat quantity: modern Stripe API versions put it on the line item,
      // older ones at the top level. Without any quantity the update would
      // silently lock a paying team to one seat, so skip it entirely and let
      // the next correct event set the limit.
      const quantity = object.items?.data?.[0]?.quantity ?? object.quantity;
      if (quantity === undefined) {
        console.error(`stripe webhook ${event.id} carried no quantity; skipping seat update`);
        return c.text('ok');
      }
      await c.env.DB.prepare(
        `UPDATE teams
            SET plan = 'paid', seat_limit = ?, stripe_customer_id = COALESCE(?, stripe_customer_id),
                stripe_subscription_id = COALESCE(?, stripe_subscription_id)
          WHERE id = ?`,
      )
        .bind(quantity, object.customer ?? null, object.id ?? null, teamId)
        .run();
    }
  }

  return c.text('ok');
});
