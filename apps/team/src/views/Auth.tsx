import type { FC, PropsWithChildren } from 'hono/jsx';

const PLAN_COPY = (
  <p class="muted">
    Free for up to 3 devices. After that USD 3 per device per month, with a 14-day trial.
    Limits are shown before you sign up and never tightened afterwards. The individual
    extension stays free forever.
  </p>
);

export const SignupPage: FC = () => (
  <div class="card">
    <h1>Create your team</h1>
    {PLAN_COPY}
    <form method="post" action="/signup">
      <label for="teamName">Team name</label>
      <input type="text" id="teamName" name="teamName" required />
      <label for="email">Work email</label>
      <input type="email" id="email" name="email" required />
      <button type="submit">Continue</button>
    </form>
    <p class="muted">
      Already have a team? <a href="/login">Sign in</a>
    </p>
  </div>
);

export const LoginPage: FC = () => (
  <div class="card">
    <h1>Sign in</h1>
    {PLAN_COPY}
    <form method="post" action="/login">
      <label for="email">Email</label>
      <input type="email" id="email" name="email" required />
      <button type="submit">Email me a sign-in link</button>
    </form>
    <p class="muted">
      No team yet? <a href="/signup">Create one</a>
    </p>
  </div>
);

export const CheckEmailPage: FC = () => (
  <div class="card">
    <h1>Check your email.</h1>
    <p>We sent a sign-in link. It expires in 15 minutes and works once.</p>
  </div>
);

export const ExpiredLinkPage: FC = () => (
  <div class="card">
    <h1>That link did not work.</h1>
    <p>This link has expired or was already used.</p>
    <p>
      <a href="/login">Get a new sign-in link</a>
    </p>
  </div>
);

export const RateLimitedPage: FC = () => (
  <div class="card">
    <h1>Too many requests.</h1>
    <p>Wait a minute and try again.</p>
  </div>
);
