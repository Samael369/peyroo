import { Router } from 'express';
import { authGuard } from '../../middleware/authGuard.js';
import { requireAdmin } from '../../middleware/capabilityGuard.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../shared/response.js';
import { MentorApplicationStatus } from './mentorApplication.repository.js';
import {
  adminApplicationListQuerySchema,
  adminReviewActionSchema,
  applicationIdParamSchema,
  submitMentorApplicationSchema,
} from './mentorApplication.schemas.js';
import {
  approveMentorApplication,
  getMyMentorApplication,
  listAdminMentorApplications,
  rejectMentorApplication,
  submitMentorApplication,
} from './mentorApplication.service.js';

export const mentorApplicationsRouter = Router();
export const adminMentorApplicationsRouter = Router();

mentorApplicationsRouter.post(
  '/',
  authGuard,
  validate({ body: submitMentorApplicationSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await submitMentorApplication(req.user!.id, req.user!.isMentorEnabled, req.body);
      sendSuccess(res, data, 201);
    } catch (err) {
      next(err);
    }
  },
);

mentorApplicationsRouter.get('/me', authGuard, async (req, res, next) => {
  try {
    const data = await getMyMentorApplication(req.user!.id);
    sendSuccess(res, data, 200);
  } catch (err) {
    next(err);
  }
});

adminMentorApplicationsRouter.get(
  '/mentor-applications',
  authGuard,
  requireAdmin,
  validate({ query: adminApplicationListQuerySchema }),
  async (req, res, next) => {
    try {
      const { status } = req.query as { status?: MentorApplicationStatus };
      const data = await listAdminMentorApplications(status);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

adminMentorApplicationsRouter.post(
  '/mentor-applications/:id/approve',
  authGuard,
  requireAdmin,
  validate({ params: applicationIdParamSchema, body: adminReviewActionSchema }),
  async (req, res, next) => {
    try {
      const { adminNotes } = req.body as { adminNotes?: string };
      const data = await approveMentorApplication(
        String(req.params.id),
        req.user!.id,
        adminNotes,
        req.ip,
      );
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

adminMentorApplicationsRouter.post(
  '/mentor-applications/:id/reject',
  authGuard,
  requireAdmin,
  validate({ params: applicationIdParamSchema, body: adminReviewActionSchema }),
  async (req, res, next) => {
    try {
      const { adminNotes } = req.body as { adminNotes?: string };
      const data = await rejectMentorApplication(
        String(req.params.id),
        req.user!.id,
        adminNotes,
        req.ip,
      );
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);
