import { Router } from 'express';
import { authGuard } from '../../middleware/authGuard.js';
import { requireAdmin, requireMentor } from '../../middleware/capabilityGuard.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../shared/response.js';
import {
  createMentorProfileSchema,
  mentorCatalogQuerySchema,
  mentorIdParamSchema,
  updateMentorProfileSchema,
} from './mentor.schemas.js';
import {
  activateMentorProfile,
  getPublicMentorDetail,
  listPublicMentors,
  updateMentorProfile,
} from './mentor.service.js';

export const mentorProfileRouter = Router();
export const mentorsRouter = Router();

mentorProfileRouter.post(
  '/me/mentor-profile',
  authGuard,
  requireAdmin,
  validate({ body: createMentorProfileSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await activateMentorProfile(req.user!.id, req.body);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

mentorProfileRouter.put(
  '/me/mentor-profile',
  authGuard,
  requireMentor,
  validate({ body: updateMentorProfileSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await updateMentorProfile(req.user!.id, req.body);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

mentorsRouter.get(
  '/',
  validate({ query: mentorCatalogQuerySchema }),
  async (req, res, next) => {
    try {
      const { tag, page, limit } = req.query as unknown as {
        tag?: string;
        page: number;
        limit: number;
      };
      const data = await listPublicMentors({ tag, page, limit });
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

mentorsRouter.get(
  '/:mentorId',
  validate({ params: mentorIdParamSchema }),
  async (req, res, next) => {
    try {
      const data = await getPublicMentorDetail(String(req.params.mentorId));
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);
