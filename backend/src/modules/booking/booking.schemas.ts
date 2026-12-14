import { z } from 'zod';

const optionalHttpsUrl = z
  .union([
    z
      .string()
      .trim()
      .max(500)
      .regex(/^https:\/\/.+$/i, 'لینک مخزن یا مستندات باید با https:// شروع شود.'),
    z.literal(''),
    z.null(),
  ])
  .optional()
  .transform((v) => (v ? v : null));

export const createBookingSchema = z.object({
  slotId: z.string().uuid('شناسه زمان انتخاب‌شده معتبر نیست.'),
  agenda: z.object({
    topicObjective: z.string().trim().min(10, 'موضوع جلسه باید حداقل ۱۰ کاراکتر باشد.'),
    specificQuestions: z.string().trim().min(15, 'سوالات و چالش‌های جلسه باید حداقل ۱۵ کاراکتر باشد.'),
    portfolioRepoUrl: optionalHttpsUrl,
  }),
});

export const mySessionsQuerySchema = z.object({
  mode: z.enum(['mentee', 'mentor']).optional(),
});

export const bookingIdParamSchema = z.object({
  bookingId: z.string().uuid('شناسه رزرو نامعتبر است.'),
});
