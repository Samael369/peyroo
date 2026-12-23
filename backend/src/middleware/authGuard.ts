import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../infrastructure/db/pool.js';
import { isTokenRevoked } from '../infrastructure/redis/client.js';
import { ForbiddenError, UnauthorizedError } from '../shared/errors.js';
import { UserStatus } from '../shared/types.js';

export interface JwtClaims {
  sub: string;
  email: string;
  jti: string;
  exp: number;
}

interface UserRow {
  id: string;
  email: string;
  full_name: string;
  status: UserStatus;
  is_mentee_enabled: boolean;
  is_mentor_enabled: boolean;
  is_admin: boolean;
  wallet_balance: number;
  email_verified: boolean;
}

export async function authGuard(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    let token: string | undefined = req.cookies?.peyroo_jwt;
    if (!token) {
      const authHeader = req.get('Authorization');
      if (authHeader?.startsWith('Bearer ')) {
        token = authHeader.slice(7).trim();
      }
    }

    if (!token) {
      throw new UnauthorizedError('AUTH_REQUIRED', 'برای دسترسی به این بخش ابتدا وارد حساب کاربری شوید.');
    }

    let claims: JwtClaims;
    try {
      claims = jwt.verify(token, env.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: 'peyroo-api',
        audience: 'peyroo-web',
      }) as JwtClaims;
    } catch {
      throw new UnauthorizedError('INVALID_TOKEN', 'نشست کاربری شما معتبر نیست یا منقضی شده است.');
    }

    if (!claims.sub || !claims.jti) {
      throw new UnauthorizedError('INVALID_TOKEN', 'اطلاعات نشست کاربری ناقص یا نامعتبر است.');
    }

    if (await isTokenRevoked(claims.jti)) {
      throw new UnauthorizedError('TOKEN_REVOKED', 'شما از حساب کاربری خارج شده‌اید. لطفاً دوباره وارد شوید.');
    }

    const result = await query<UserRow>(
      `SELECT id, email, full_name, status, is_mentee_enabled, is_mentor_enabled, is_admin, wallet_balance, email_verified
       FROM user_accounts
       WHERE id = $1`,
      [claims.sub],
    );

    const row = result.rows[0];
    if (!row) {
      throw new UnauthorizedError('USER_NOT_FOUND', 'حساب کاربری یافت نشد.');
    }

    if (row.status === 'SUSPENDED') {
      throw new ForbiddenError('ACCOUNT_SUSPENDED', 'حساب کاربری شما مسدود شده است.');
    }

    req.user = {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      status: row.status,
      isMenteeEnabled: row.is_mentee_enabled,
      isMentorEnabled: row.is_mentor_enabled,
      isAdmin: row.is_admin,
      walletBalance: row.wallet_balance,
      emailVerified: row.email_verified,
      jti: claims.jti,
      exp: claims.exp,
    };

    next();
  } catch (err) {
    next(err);
  }
}
