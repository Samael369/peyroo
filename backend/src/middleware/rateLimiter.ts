import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { incrementRateLimit } from '../infrastructure/redis/client.js';
import { sendError } from '../shared/response.js';

interface RateLimitOptions {
  namespace: string;
  windowSeconds: number;
  maxRequests: number;
  keyByUser?: boolean;
}

export function createRateLimiter(options: RateLimitOptions) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // Keep test suite fast & deterministic unless explicitly testing rate limiting.
      if (env.NODE_ENV === 'test' && req.get('X-Test-Rate-Limit') !== '1') {
        next();
        return;
      }

      const subject =
        options.keyByUser && req.user?.id
          ? `user:${req.user.id}`
          : `ip:${req.ip || 'unknown'}`;
      const { count, ttl } = await incrementRateLimit(
        `${options.namespace}:${subject}`,
        options.windowSeconds,
      );

      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.maxRequests - count)));

      if (count > options.maxRequests) {
        res.setHeader('Retry-After', String(Math.max(1, ttl)));
        sendError(
          res,
          429,
          'RATE_LIMIT_EXCEEDED',
          'تعداد درخواست‌های شما بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.',
        );
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
