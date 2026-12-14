import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { AppError } from '../shared/errors.js';

interface ValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
  statusCode?: 400 | 422;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const status = schemas.statusCode ?? 400;

    if (schemas.params) {
      const res = schemas.params.safeParse(req.params);
      if (!res.success) {
        const first = res.error.issues[0];
        next(new AppError(400, 'INVALID_PATH_PARAMS', first?.message ?? 'پارامترهای آدرس نامعتبر هستند.', first?.path.join('.') ?? null));
        return;
      }
      req.params = res.data;
    }

    if (schemas.query) {
      const res = schemas.query.safeParse(req.query);
      if (!res.success) {
        const first = res.error.issues[0];
        next(new AppError(400, 'INVALID_QUERY_PARAMS', first?.message ?? 'پارامترهای جستجو نامعتبر هستند.', first?.path.join('.') ?? null));
        return;
      }
      req.query = res.data;
    }

    if (schemas.body) {
      const res = schemas.body.safeParse(req.body);
      if (!res.success) {
        const first = res.error.issues[0];
        next(
          new AppError(
            status,
            status === 422 ? 'VALIDATION_ERROR' : 'BAD_REQUEST',
            first?.message ?? 'اطلاعات ارسالی نامعتبر است.',
            first?.path.join('.') || null,
          ),
        );
        return;
      }
      req.body = res.data;
    }

    next();
  };
}
