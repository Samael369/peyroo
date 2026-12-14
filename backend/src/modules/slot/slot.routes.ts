import { Router } from 'express';
import { authGuard } from '../../middleware/authGuard.js';
import { requireMentor } from '../../middleware/capabilityGuard.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../shared/response.js';
import { SlotStatus } from '../../shared/types.js';
import {
  createSlotSchema,
  mySlotsQuerySchema,
  slotIdParamSchema,
  updateSlotMeetingUrlSchema,
} from './slot.schemas.js';
import { createSlot, deleteSlot, getMySlots, setSlotMeetingUrl } from './slot.service.js';

export const slotsRouter = Router();

slotsRouter.post(
  '/',
  authGuard,
  requireMentor,
  validate({ body: createSlotSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await createSlot(req.user!.id, req.body);
      sendSuccess(res, data, 201);
    } catch (err) {
      next(err);
    }
  },
);

slotsRouter.get(
  '/my-slots',
  authGuard,
  requireMentor,
  validate({ query: mySlotsQuerySchema }),
  async (req, res, next) => {
    try {
      const { status } = req.query as unknown as { status?: SlotStatus };
      const data = await getMySlots(req.user!.id, status);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

slotsRouter.patch(
  '/:slotId/meeting-url',
  authGuard,
  requireMentor,
  validate({ params: slotIdParamSchema, body: updateSlotMeetingUrlSchema, statusCode: 422 }),
  async (req, res, next) => {
    try {
      const data = await setSlotMeetingUrl(
        req.user!.id,
        String(req.params.slotId),
        req.body.meetingUrl,
      );
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

slotsRouter.delete(
  '/:slotId',
  authGuard,
  requireMentor,
  validate({ params: slotIdParamSchema }),
  async (req, res, next) => {
    try {
      const data = await deleteSlot(req.user!.id, String(req.params.slotId));
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);
