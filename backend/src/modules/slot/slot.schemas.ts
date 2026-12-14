import { z } from 'zod';

export const createSlotSchema = z.object({
  startTime: z.string().datetime({ message: 'زمان شروع معتبر نیست.' }),
  durationMinutes: z.union([z.literal(30), z.literal(45), z.literal(60)], {
    errorMap: () => ({ message: 'مدت جلسه باید ۳۰، ۴۵ یا ۶۰ دقیقه باشد.' }),
  }),
  customSessionRate: z.number().int().min(0, 'تعرفه جلسه نمی‌تواند منفی باشد.').nullable().optional(),
  customMeetingUrl: z
    .string()
    .trim()
    .max(500)
    .regex(/^https:\/\/.+$/i, 'لینک اتاق جلسه باید با https:// شروع شود.')
    .nullable()
    .optional(),
});

export const mySlotsQuerySchema = z.object({
  status: z.enum(['OPEN', 'HELD', 'BOOKED', 'CANCELLED']).optional(),
});

export const slotIdParamSchema = z.object({
  slotId: z.string().uuid('شناسه اسلات نامعتبر است.'),
});

export const updateSlotMeetingUrlSchema = z.object({
  meetingUrl: z
    .string()
    .trim()
    .max(500)
    .regex(/^https:\/\/.+$/i, 'لینک اتاق جلسه باید با https:// شروع شود.'),
});
