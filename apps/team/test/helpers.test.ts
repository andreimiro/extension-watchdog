import { describe, expect, it } from 'vitest';
import { resendSender } from '../src/lib/email';
import { postSlack } from '../src/lib/slack';
import { hashToken, newToken } from '../src/lib/tokens';
import { fakeEnv, fakeFetch } from './helpers';

const EMAIL_ENV = fakeEnv();

describe('newToken', () => {
  it('returns 43 base64url characters', () => {
    expect(newToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('returns a different token on each call', () => {
    expect(newToken()).not.toBe(newToken());
  });
});

describe('hashToken', () => {
  it('hashes with SHA-256 hex', async () => {
    expect(await hashToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('is stable for the same input', async () => {
    const token = newToken();
    expect(await hashToken(token)).toBe(await hashToken(token));
  });
});

describe('resendSender', () => {
  it('posts the message to Resend with the API key and from address', async () => {
    const fetchFn = fakeFetch();
    const sender = resendSender(EMAIL_ENV, fetchFn);
    await sender.send({
      to: ['admin@example.com'],
      subject: 'Your Extension Watchdog sign-in link',
      text: 'Sign in here: https://team.example/auth/callback?token=abc',
    });
    expect(fetchFn.calls.length).toBe(1);
    const call = fetchFn.calls[0]!;
    expect(String(call.input)).toBe('https://api.resend.com/emails');
    expect((call.init as { method?: string }).method).toBe('POST');
    const headers = new Headers((call.init as { headers?: Record<string, string> }).headers);
    expect(headers.get('Authorization')).toBe('Bearer re_test_key');
    expect(JSON.parse(String((call.init as { body?: string }).body))).toEqual({
      from: 'Watchdog <team@watchdog.example>',
      to: ['admin@example.com'],
      subject: 'Your Extension Watchdog sign-in link',
      text: 'Sign in here: https://team.example/auth/callback?token=abc',
    });
  });

  it('throws with the status when Resend rejects the request', async () => {
    const fetchFn = fakeFetch(() => new Response('denied', { status: 422 }));
    const sender = resendSender(EMAIL_ENV, fetchFn);
    await expect(sender.send({ to: ['a@example.com'], subject: 's', text: 't' })).rejects.toThrow(
      'Resend request failed: 422',
    );
  });
});

describe('postSlack', () => {
  it('posts the text as JSON to the webhook', async () => {
    const fetchFn = fakeFetch();
    await postSlack('https://hooks.slack.com/services/T/B/X', 'hello', fetchFn);
    const call = fetchFn.calls[0]!;
    expect(String(call.input)).toBe('https://hooks.slack.com/services/T/B/X');
    expect((call.init as { method?: string }).method).toBe('POST');
    expect(JSON.parse(String((call.init as { body?: string }).body))).toEqual({ text: 'hello' });
  });

  it('throws with the status when Slack rejects the request', async () => {
    const fetchFn = fakeFetch(() => new Response('no', { status: 404 }));
    await expect(postSlack('https://hooks.slack.com/services/T/B/X', 'hello', fetchFn)).rejects.toThrow(
      'Slack request failed: 404',
    );
  });
});
