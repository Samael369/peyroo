import { Router } from 'express';
import { authGuard } from '../../middleware/authGuard.js';
import { requireAdmin } from '../../middleware/capabilityGuard.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../shared/response.js';
import {
  createReviewSchema,
  mentorIdReviewsParamSchema,
  reviewIdParamSchema,
} from './review.schemas.js';
import {
  deleteReviewAsAdmin,
  getMentorReviews,
  listAdminReviews,
  submitReview,
} from './review.service.js';

export const reviewsRouter = Router();
export const mentorReviewsRouter = Router();
export const adminReviewsRouter = Router();

reviewsRouter.post(
  '/',
  authGuard,
  validate({ body: createReviewSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await submitReview(req.user!.id, req.body);
      sendSuccess(res, data, 201);
    } catch (err) {
      next(err);
    }
  },
);

mentorReviewsRouter.get(
  '/:mentorId/reviews',
  validate({ params: mentorIdReviewsParamSchema }),
  async (req, res, next) => {
    try {
      const data = await getMentorReviews(String(req.params.mentorId));
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

adminReviewsRouter.get('/reviews', authGuard, requireAdmin, async (_req, res, next) => {
  try {
    const data = await listAdminReviews();
    sendSuccess(res, data, 200);
  } catch (err) {
    next(err);
  }
});

adminReviewsRouter.delete(
  '/reviews/:reviewId',
  authGuard,
  requireAdmin,
  validate({ params: reviewIdParamSchema }),
  async (req, res, next) => {
    try {
      const data = await deleteReviewAsAdmin(
        req.user!.id,
        String(req.params.reviewId),
        req.ip,
      );
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);
