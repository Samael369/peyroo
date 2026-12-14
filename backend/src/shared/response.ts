import { Response } from 'express';

export function sendSuccess<T>(res: Response, data: T, statusCode = 200): void {
  res.status(statusCode).json({
    success: true,
    data,
    meta: {
      timestamp: new Date().toISOString(),
    },
  });
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  field: string | null = null,
): void {
  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      field,
      timestamp: new Date().toISOString(),
    },
  });
}
