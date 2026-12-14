import crypto from 'node:crypto';
import { ConflictError, ForbiddenError, NotFoundError, UnprocessableError } from '../../shared/errors.js';
import { resolveMeetingUrl } from '../../shared/meetingUrl.js';
import { reconcileExpiredHolds } from '../../shared/reconcileHolds.js';
import { SlotStatus } from '../../shared/types.js';
import { findMentorProfileByUserId } from '../mentor/mentor.repository.js';
import { notifyUser } from '../notification/notification.service.js';
import {
  cancelSlotById,
  expirePastUnbookedSlots,
  findConfirmedBookingParticipantForSlot,
  findSlotsByMentorId,
  findSlotWithOwner,
  insertAvailabilitySlot,
  serializeSlot,
  updateSlotMeetingUrl,
} from './slot.repository.js';

export async function createSlot(
  userId: string,
  input: {
    startTime: string;
    durationMinutes: 30 | 45 | 60;
    customSessionRate?: number | null;
    customMeetingUrl?: string | null;
  },
) {
  const mentorProfile = await findMentorProfileByUserId(userId);
  if (!mentorProfile) {
    throw new ForbiddenError('MENTOR_CAPABILITY_REQUIRED', 'ابتدا باید پروفایل منتور خود را فعال کنید.');
  }

  const startTime = new Date(input.startTime);
  if (Number.isNaN(startTime.getTime()) || startTime.getTime() <= Date.now()) {
    throw new UnprocessableError('INVALID_START_TIME', 'زمان شروع اسلات باید در آینده باشد.', 'startTime');
  }

  const endTime = new Date(startTime.getTime() + input.durationMinutes * 60_000);
  const sessionRate = input.customSessionRate ?? mentorProfile.base_session_rate;
  const meetingUrl = resolveMeetingUrl(
    input.customMeetingUrl ?? mentorProfile.default_meeting_url,
    crypto.randomBytes(6).toString('hex'),
  );

  const created = await insertAvailabilitySlot({
    mentorId: mentorProfile.id,
    startTime,
    endTime,
    durationMinutes: input.durationMinutes,
    sessionRate,
    currency: mentorProfile.currency,
    meetingUrl,
  });

  return { slot: serializeSlot(created) };
}

export async function getMySlots(userId: string, status?: SlotStatus) {
  const mentorProfile = await findMentorProfileByUserId(userId);
  if (!mentorProfile) {
    throw new ForbiddenError('MENTOR_CAPABILITY_REQUIRED', 'پروفایل منتور یافت نشد.');
  }

  await reconcileExpiredHolds();
  await expirePastUnbookedSlots();
  const rows = await findSlotsByMentorId(mentorProfile.id, status);
  return { slots: rows.map(serializeSlot) };
}

export async function deleteSlot(userId: string, slotId: string) {
  await reconcileExpiredHolds(slotId);
  const slot = await findSlotWithOwner(slotId);
  if (!slot) {
    throw new NotFoundError('SLOT_NOT_FOUND', 'اسلات مورد نظر یافت نشد.');
  }

  if (slot.mentor_user_id !== userId) {
    throw new ForbiddenError('OWNERSHIP_VIOLATION', 'شما فقط مجاز به حذف اسلات‌های خود هستید.');
  }

  if (slot.status === 'HELD' || slot.status === 'BOOKED') {
    throw new ConflictError('SLOT_NOT_DELETABLE', 'امکان حذف اسلاتی که در حال رزرو یا تاییدشده است وجود ندارد.');
  }

  if (slot.status === 'CANCELLED') {
    throw new ConflictError('SLOT_ALREADY_CANCELLED', 'این اسلات قبلاً لغو شده است.');
  }

  const cancelled = await cancelSlotById(slotId);
  return { slot: serializeSlot(cancelled) };
}

export async function setSlotMeetingUrl(userId: string, slotId: string, meetingUrl: string) {
  await reconcileExpiredHolds(slotId);
  const slot = await findSlotWithOwner(slotId);
  if (!slot) {
    throw new NotFoundError('SLOT_NOT_FOUND', 'اسلات مورد نظر یافت نشد.');
  }

  if (slot.mentor_user_id !== userId) {
    throw new ForbiddenError('OWNERSHIP_VIOLATION', 'شما فقط مجاز به ویرایش اسلات‌های خود هستید.');
  }

  if (slot.status === 'CANCELLED') {
    throw new ConflictError('SLOT_ALREADY_CANCELLED', 'امکان ویرایش اسلات لغوشده وجود ندارد.');
  }

  const updated = await updateSlotMeetingUrl(slotId, meetingUrl.trim());
  const booked = await findConfirmedBookingParticipantForSlot(slotId);
  if (booked) {
    const slotLabel = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Tehran',
    }).format(booked.start_time);

    await notifyUser({
      userId: booked.mentee_id,
      type: 'MEETING_LINK_UPDATED',
      title: 'لینک اتاق جلسه ثبت شد',
      body: `لینک اتاق جلسه ${slotLabel} توسط ${booked.mentor_full_name} ثبت گردید.`,
      linkUrl: '/dashboard',
    });
  }

  return { slot: serializeSlot(updated) };
}
