import type { Env } from '../env';

/**
 * Outgoing email. Tests inject a fake; the worker wires `resendSender`.
 */
export type EmailSender = {
  send(msg: { to: string[]; subject: string; text: string }): Promise<void>;
};

/** Sends through the Resend HTTP API (https://resend.com/docs/api-reference). */
export function resendSender(env: Env, fetchFn: typeof fetch): EmailSender {
  return {
    async send(msg) {
      const response = await fetchFn('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: env.EMAIL_FROM,
          to: msg.to,
          subject: msg.subject,
          text: msg.text,
        }),
      });
      if (!response.ok) {
        throw new Error(`Resend request failed: ${response.status}`);
      }
    },
  };
}
