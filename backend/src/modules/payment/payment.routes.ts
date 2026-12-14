import { Router } from 'express';
import { authGuard } from '../../middleware/authGuard.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../shared/response.js';
import {
  gatewayBookingParamSchema,
  paymentCallbackSchema,
  simulatePaymentSchema,
  walletPaySchema,
} from './payment.schemas.js';
import {
  getMockCheckoutSummary,
  payBookingWithWallet,
  processPaymentCallback,
  simulateGatewayPayment,
} from './payment.service.js';

export const paymentsRouter = Router();
export const mockGatewayRouter = Router();

paymentsRouter.get(
  '/checkout/:bookingId',
  authGuard,
  validate({ params: gatewayBookingParamSchema }),
  async (req, res, next) => {
    try {
      const data = await getMockCheckoutSummary(req.user!.id, String(req.params.bookingId));
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

paymentsRouter.post(
  '/wallet',
  authGuard,
  validate({ body: walletPaySchema }),
  async (req, res, next) => {
    try {
      const data = await payBookingWithWallet(req.user!.id, req.body.bookingId);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

paymentsRouter.post(
  '/callback',
  validate({ body: paymentCallbackSchema }),
  async (req, res, next) => {
    try {
      const data = await processPaymentCallback(
        req.rawBody,
        req.get('X-Gateway-Signature'),
        req.body,
      );
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

mockGatewayRouter.get(
  '/checkout/:bookingId',
  authGuard,
  validate({ params: gatewayBookingParamSchema }),
  async (req, res, next) => {
    try {
      const data = await getMockCheckoutSummary(req.user!.id, String(req.params.bookingId));
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

mockGatewayRouter.post(
  '/simulate',
  authGuard,
  validate({ body: simulatePaymentSchema }),
  async (req, res, next) => {
    try {
      const data = await simulateGatewayPayment(
        req.user!.id,
        req.body.bookingId,
        req.body.outcome,
      );
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);
