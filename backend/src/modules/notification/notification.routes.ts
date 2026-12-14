import { Router } from 'express';
import { z } from 'zod';
import { authGuard } from '../../middleware/authGuard.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../shared/response.js';
import {
  getMyNotifications,
  readAllNotifications,
  readNotification,
} from './notification.service.js';

const notificationIdParamSchema = z.object({
  notificationId: z.string().uuid('Invalid notification ID.'),
});

export const notificationsRouter = Router();

notificationsRouter.get('/', authGuard, async (req, res, next) => {
  try {
    const data = await getMyNotifications(req.user!.id);
    sendSuccess(res, data, 200);
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/read-all', authGuard, async (req, res, next) => {
  try {
    const data = await readAllNotifications(req.user!.id);
    sendSuccess(res, data, 200);
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post(
  '/:notificationId/read',
  authGuard,
  validate({ params: notificationIdParamSchema }),
  async (req, res, next) => {
    try {
      const data = await readNotification(req.user!.id, String(req.params.notificationId));
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);
