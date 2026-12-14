import { Router } from 'express';
import { authGuard } from '../../middleware/authGuard.js';
import { requireAdmin, requireMentor } from '../../middleware/capabilityGuard.js';
import { createRateLimiter } from '../../middleware/rateLimiter.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../shared/response.js';
import {
  adminReviewWithdrawalSchema,
  adminWithdrawalsQuerySchema,
  createWithdrawalSchema,
  withdrawalIdParamSchema,
} from './wallet.schemas.js';
import {
  approveWithdrawal,
  getMyWalletTransactions,
  getMyWithdrawals,
  listAdminWithdrawals,
  rejectWithdrawal,
  requestWithdrawal,
} from './wallet.service.js';

export const walletRouter = Router();
export const adminWalletRouter = Router();

const withdrawLimiter = createRateLimiter({
  namespace: 'withdraw',
  windowSeconds: 60,
  maxRequests: 10,
  keyByUser: true,
});

walletRouter.get('/transactions', authGuard, async (req, res, next) => {
  try {
    const data = await getMyWalletTransactions(req.user!.id);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

walletRouter.get('/withdrawals', authGuard, requireMentor, async (req, res, next) => {
  try {
    const data = await getMyWithdrawals(req.user!.id);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

walletRouter.post(
  '/withdrawals',
  authGuard,
  requireMentor,
  withdrawLimiter,
  validate({ body: createWithdrawalSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await requestWithdrawal(req.user!.id, req.body);
      sendSuccess(res, data, 201);
    } catch (err) {
      next(err);
    }
  },
);

adminWalletRouter.get(
  '/withdrawals',
  authGuard,
  requireAdmin,
  validate({ query: adminWithdrawalsQuerySchema }),
  async (req, res, next) => {
    try {
      const status = req.query.status as 'PENDING' | 'APPROVED' | 'REJECTED' | undefined;
      const data = await listAdminWithdrawals(status);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

adminWalletRouter.post(
  '/withdrawals/:id/approve',
  authGuard,
  requireAdmin,
  validate({ params: withdrawalIdParamSchema, body: adminReviewWithdrawalSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await approveWithdrawal(
        req.user!.id,
        String(req.params.id),
        req.body.adminNote,
        req.ip,
      );
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

adminWalletRouter.post(
  '/withdrawals/:id/reject',
  authGuard,
  requireAdmin,
  validate({ params: withdrawalIdParamSchema, body: adminReviewWithdrawalSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await rejectWithdrawal(
        req.user!.id,
        String(req.params.id),
        req.body.adminNote,
        req.ip,
      );
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);
