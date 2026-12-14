import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { ForbiddenError } from '../shared/errors.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function csrfGuard(req: Request, _res: Response, next: NextFunction): void {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  // Webhook callbacks authenticate via HMAC-SHA256 signature, not browser cookies
  if (req.path === '/api/payments/callback') {
    next();
    return;
  }

  const requestedWith = req.get('X-Requested-With');
  if (requestedWith !== 'PeyrooApp') {
    next(new ForbiddenError('CSRF_HEADER_MISSING', 'هدر امنیتی درخواست ارسال نشده است.'));
    return;
  }

  const origin = req.get('Origin');
  if (origin && !env.allowedOriginsList.includes(origin)) {
    next(new ForbiddenError('ORIGIN_NOT_ALLOWED', 'مبدا درخواست مجاز نیست.'));
    return;
  }

  const referer = req.get('Referer');
  if (!origin && referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!env.allowedOriginsList.includes(refOrigin)) {
        next(new ForbiddenError('REFERER_NOT_ALLOWED', 'آدرس ارجاع‌دهنده مجاز نیست.'));
        return;
      }
    } catch {
      next(new ForbiddenError('REFERER_INVALID', 'آدرس ارجاع‌دهنده نامعتبر است.'));
      return;
    }
  }

  next();
}
