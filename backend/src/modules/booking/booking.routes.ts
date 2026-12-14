import { Router } from 'express';
import { authGuard } from '../../middleware/authGuard.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../shared/response.js';
import { bookingIdParamSchema, createBookingSchema, mySessionsQuerySchema } from './booking.schemas.js';
import {
  cancelBooking,
  completeBooking,
  createBooking,
  getBookingById,
  getMySessions,
} from './booking.service.js';

export const bookingsRouter = Router();

bookingsRouter.post(
  '/',
  authGuard,
  validate({ body: createBookingSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await createBooking(req.user!.id, req.body);
      sendSuccess(res, data, 201);
    } catch (err) {
      next(err);
    }
  },
);

bookingsRouter.get(
  '/my-sessions',
  authGuard,
  validate({ query: mySessionsQuerySchema }),
  async (req, res, next) => {
    try {
      const { mode } = req.query as unknown as { mode?: 'mentee' | 'mentor' };
      const data = await getMySessions(req.user!.id, mode);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

bookingsRouter.get(
  '/:bookingId',
  authGuard,
  validate({ params: bookingIdParamSchema }),
  async (req, res, next) => {
    try {
      const data = await getBookingById(req.user!, String(req.params.bookingId));
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

bookingsRouter.post(
  '/:bookingId/cancel',
  authGuard,
  validate({ params: bookingIdParamSchema }),
  async (req, res, next) => {
    try {
      const data = await cancelBooking(req.user!.id, String(req.params.bookingId));
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

bookingsRouter.post(
  '/:bookingId/complete',
  authGuard,
  validate({ params: bookingIdParamSchema }),
  async (req, res, next) => {
    try {
      const data = await completeBooking(req.user!.id, String(req.params.bookingId));
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);
