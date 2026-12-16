import type { FC } from 'hono/jsx';

export type BillingState = {
  plan: string;
  seatLimit: number;
  devices: number;
  stripeCustomerId: string | null;
};

export const BillingPage: FC<{ state: BillingState; status: string | null }> = ({
  state,
  status,
}) => (
  <>
    <h1>Billing</h1>
    <div class="card">
      <p>
        Current plan: <strong>{state.plan === 'paid' ? 'Paid' : 'Free'}</strong> with a seat limit
        of <strong>{state.seatLimit}</strong> devices; {state.devices} devices are enrolled.
      </p>
      <p class="muted">
        USD 3 per device per month. The first 3 devices are free, and every subscription starts
        with a 14-day trial. Limits are never tightened retroactively: if a subscription ends,
        the 3 oldest devices keep reporting.
      </p>
      {status === 'success' && <p>Checkout complete. Your seat limit updates within a minute.</p>}
    </div>
    <div class="card">
      <h2>Add seats</h2>
      <form method="post" action="/app/billing/checkout">
        <label for="devices">How many devices (including the first 3 free ones)?</label>
        <input type="text" id="devices" name="devices" placeholder="10" required />
        <button type="submit">Continue to checkout</button>
      </form>
    </div>
    {state.stripeCustomerId !== null && (
      <div class="card">
        <h2>Manage subscription</h2>
        <form method="post" action="/app/billing/portal">
          <button type="submit" class="ghost">
            Open billing portal
          </button>
        </form>
      </div>
    )}
  </>
);
