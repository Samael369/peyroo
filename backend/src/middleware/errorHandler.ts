import { NextFunction, Request, Response } from 'express';
import { AppError } from '../shared/errors.js';
import { logError } from '../shared/logger.js';
import { sendError } from '../shared/response.js';

interface PgError extends Error {
  code?: string;
  constraint?: string;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.field);
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    sendError(res, 400, 'INVALID_JSON', 'ساختار JSON درخواست نامعتبر است.');
    return;
  }

  const pgErr = err as PgError;
  if (pgErr?.code === '23P01') {
    sendError(res, 409, 'SLOT_COLLISION', 'زمان انتخاب‌شده با یکی از اسلات‌های قبلی شما تداخل دارد.', 'startTime');
    return;
  }

  if (pgErr?.code === '23505') {
    if (pgErr.constraint === 'uq_active_booking_per_slot') {
      sendError(res, 409, 'SLOT_UNAVAILABLE', 'این اسلات هم‌اکنون دارای رزرو یا قفل فعال است.');
      return;
    }
    sendError(res, 409, 'DUPLICATE_RECORD', 'اطلاعات واردشده تکراری است و قبلاً ثبت شده است.');
    return;
  }

  if (pgErr?.code === '22P02') {
    sendError(res, 400, 'INVALID_IDENTIFIER', 'شناسه ارسال‌شده معتبر نیست.');
    return;
  }

  if (pgErr?.code === '23514') {
    sendError(res, 422, 'DOMAIN_CONSTRAINT_VIOLATION', 'درخواست ارسالی با قوانین و محدودیت‌های سامانه مطابقت ندارد.');
    return;
  }

  logError('http.unhandled_error', err);
  sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'خطای غیرمنتظره‌ای در سرور رخ داد. لطفاً مجدداً تلاش کنید.');
}
