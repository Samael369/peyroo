export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly field: string | null;

  constructor(statusCode: number, code: string, message: string, field: string | null = null) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.field = field;
  }
}

export class BadRequestError extends AppError {
  constructor(code: string, message: string, field: string | null = null) {
    super(400, code, message, field);
  }
}

export class UnauthorizedError extends AppError {
  constructor(code = 'UNAUTHORIZED', message = 'برای انجام این عملیات باید وارد حساب کاربری شوید.') {
    super(401, code, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(code = 'FORBIDDEN', message = 'شما مجوز انجام این عملیات را ندارید.') {
    super(403, code, message);
  }
}

export class NotFoundError extends AppError {
  constructor(code = 'NOT_FOUND', message = 'مورد درخواستی یافت نشد.') {
    super(404, code, message);
  }
}

export class ConflictError extends AppError {
  constructor(code = 'CONFLICT', message: string, field: string | null = null) {
    super(409, code, message, field);
  }
}

export class UnprocessableError extends AppError {
  constructor(code = 'VALIDATION_ERROR', message: string, field: string | null = null) {
    super(422, code, message, field);
  }
}
