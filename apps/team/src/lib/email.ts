/**
 * Outgoing email. Tests inject a fake; the worker wires `resendSender`.
 */
export type EmailSender = {
  send(msg: { to: string[]; subject: string; text: string }): Promise<void>;
};
