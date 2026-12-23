import { Router } from 'express';
import { env } from '../../config/env.js';
import { authGuard } from '../../middleware/authGuard.js';
import { requireAdmin } from '../../middleware/capabilityGuard.js';
import { createRateLimiter } from '../../middleware/rateLimiter.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../shared/response.js';
import {
  activeModeSchema,
  adminUserIdParamSchema,
  adminUserListQuerySchema,
  auditLogsQuerySchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateAdminRoleSchema,
  updateProfileSchema,
  updateUserStatusSchema,
  verifyEmailSchema,
  walletDepositSchema,
} from './identity.schemas.js';
import {
  changeMyPassword,
  depositToWallet,
  forgotPassword,
  getAdminAuditLogs,
  getCurrentUser,
  getPlatformAnalytics,
  listAdminUsers,
  loginUser,
  logoutUser,
  registerUser,
  requestEmailVerification,
  resetPassword,
  setUserAccountStatus,
  setUserAdminRole,
  switchActiveMode,
  updateMyProfile,
  verifyEmailToken,
} from './identity.service.js';

export const authRouter = Router();
export const usersRouter = Router();
export const adminUsersRouter = Router();

const COOKIE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: env.NODE_ENV === 'production',
  path: '/',
  maxAge: COOKIE_MAX_AGE_MS,
};

const loginLimiter = createRateLimiter({
  namespace: 'auth:login',
  windowSeconds: 60,
  maxRequests: 10,
});

const registerLimiter = createRateLimiter({
  namespace: 'auth:register',
  windowSeconds: 60,
  maxRequests: 5,
});

const forgotPasswordLimiter = createRateLimiter({
  namespace: 'auth:forgot',
  windowSeconds: 60,
  maxRequests: 5,
});

const depositLimiter = createRateLimiter({
  namespace: 'wallet:deposit',
  windowSeconds: 60,
  maxRequests: 10,
  keyByUser: true,
});

authRouter.post('/register', registerLimiter, validate({ body: registerSchema }), async (req, res, next) => {
  try {
    const result = await registerUser(req.body);
    sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', loginLimiter, validate({ body: loginSchema }), async (req, res, next) => {
  try {
    const { token, user } = await loginUser(req.body);
    res.cookie('peyroo_jwt', token, COOKIE_OPTIONS);
    sendSuccess(res, { user }, 200);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', authGuard, async (req, res, next) => {
  try {
    await logoutUser(req.user!);
    res.clearCookie('peyroo_jwt', { path: '/' });
    res.clearCookie('peyroo_mode', { path: '/' });
    res.status(200).json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/forgot-password',
  forgotPasswordLimiter,
  validate({ body: forgotPasswordSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await forgotPassword(req.body.email);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/reset-password',
  validate({ body: resetPasswordSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await resetPassword(req.body.token, req.body.newPassword);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/verify-email',
  validate({ body: verifyEmailSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await verifyEmailToken(req.body.token);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

usersRouter.get('/me', authGuard, async (req, res, next) => {
  try {
    const data = await getCurrentUser(req.user!, req.cookies?.peyroo_mode);
    sendSuccess(res, data, 200);
  } catch (err) {
    next(err);
  }
});

usersRouter.patch(
  '/me/profile',
  authGuard,
  validate({ body: updateProfileSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await updateMyProfile(req.user!.id, req.body.fullName);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

usersRouter.post(
  '/me/change-password',
  authGuard,
  validate({ body: changePasswordSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await changeMyPassword(
        req.user!.id,
        req.body.currentPassword,
        req.body.newPassword,
      );
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

usersRouter.post(
  '/me/request-email-verification',
  authGuard,
  async (req, res, next) => {
    try {
      const data = await requestEmailVerification(req.user!.id);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

usersRouter.patch('/me/active-mode', authGuard, validate({ body: activeModeSchema }), async (req, res, next) => {
  try {
    const data = switchActiveMode(req.user!, req.body.activeMode);
    res.cookie('peyroo_mode', data.activeMode, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      path: '/',
      maxAge: COOKIE_MAX_AGE_MS,
    });
    sendSuccess(res, data, 200);
  } catch (err) {
    next(err);
  }
});

usersRouter.post(
  '/me/wallet/deposit',
  authGuard,
  depositLimiter,
  validate({ body: walletDepositSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const { amount } = req.body as { amount: number };
      const data = await depositToWallet(req.user!.id, amount);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

adminUsersRouter.get(
  '/users',
  authGuard,
  requireAdmin,
  validate({ query: adminUserListQuerySchema }),
  async (req, res, next) => {
    try {
      const { q } = req.query as { q?: string };
      const data = await listAdminUsers(q);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

adminUsersRouter.patch(
  '/users/:id/admin-role',
  authGuard,
  requireAdmin,
  validate({ params: adminUserIdParamSchema, body: updateAdminRoleSchema }),
  async (req, res, next) => {
    try {
      const { isAdmin } = req.body as { isAdmin: boolean };
      const data = await setUserAdminRole(req.user!.id, String(req.params.id), isAdmin, req.ip);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

adminUsersRouter.patch(
  '/users/:id/status',
  authGuard,
  requireAdmin,
  validate({ params: adminUserIdParamSchema, body: updateUserStatusSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const { status } = req.body as { status: 'ACTIVE' | 'SUSPENDED' };
      const data = await setUserAccountStatus(req.user!.id, String(req.params.id), status, req.ip);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

adminUsersRouter.get('/analytics', authGuard, requireAdmin, async (_req, res, next) => {
  try {
    const data = await getPlatformAnalytics();
    sendSuccess(res, data, 200);
  } catch (err) {
    next(err);
  }
});

adminUsersRouter.get(
  '/audit-logs',
  authGuard,
  requireAdmin,
  validate({ query: auditLogsQuerySchema }),
  async (req, res, next) => {
    try {
      const limit = Number(req.query.limit ?? 50);
      const data = await getAdminAuditLogs(limit);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);
