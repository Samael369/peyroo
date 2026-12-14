import { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../shared/errors.js';

export function requireMentor(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new UnauthorizedError());
    return;
  }
  if (!req.user.isMentorEnabled) {
    next(new ForbiddenError('MENTOR_CAPABILITY_REQUIRED', 'ابتدا باید پروفایل منتور خود را فعال کنید.'));
    return;
  }
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new UnauthorizedError());
    return;
  }
  if (!req.user.isAdmin) {
    next(new ForbiddenError('ADMIN_REQUIRED', 'دسترسی ادمین برای انجام این عملیات الزامی است.'));
    return;
  }
  next();
}
