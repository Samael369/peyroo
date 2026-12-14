import { env } from '../config/env.js';
import { logInfo, logWarn } from './logger.js';

export interface TransactionalEmailInput {
  to: string;
  subject: string;
  template: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';
  bodyText: string;
  meta?: Record<string, unknown>;
}

/**
 * Dispatches transactional emails. If EMAIL_WEBHOOK_URL is configured (e.g. an SMTP relay webhook),
 * posts the payload there; otherwise emits a structured log entry without failing local/test flows.
 */
export async function sendTransactionalEmail(input: TransactionalEmailInput): Promise<void> {
  if (env.EMAIL_WEBHOOK_URL) {
    try {
      const response = await fetch(env.EMAIL_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!response.ok) {
        logWarn('mailer.webhook_non_ok', { status: response.status, template: input.template });
      }
      return;
    } catch (error) {
      logWarn('mailer.webhook_failed', {
        template: input.template,
        reason: error instanceof Error ? error.message : String(error),
      });
      return;
    }
  }

  logInfo('mailer.dispatched_local', {
    to: input.to,
    template: input.template,
    subject: input.subject,
  });
}
