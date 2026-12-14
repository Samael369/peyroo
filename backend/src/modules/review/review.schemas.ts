import { z } from 'zod';

export const createReviewSchema = z.object({
  bookingId: z.string().uuid('شناسه رزرو نامعتبر است.'),
  starRating: z
    .number()
    .int('امتیاز باید عدد صحیح بین ۱ تا ۵ باشد.')
    .min(1, 'حداقل امتیاز ۱ ستاره است.')
    .max(5, 'حداکثر امتیاز ۵ ستاره است.'),
  commentText: z
    .string()
    .trim()
    .max(1000, 'متن نظر حداکثر می‌تواند ۱۰۰۰ کاراکتر باشد.')
    .nullable()
    .optional(),
});

export const mentorIdReviewsParamSchema = z.object({
  mentorId: z.string().uuid('شناسه منتور نامعتبر است.'),
});

export const reviewIdParamSchema = z.object({
  reviewId: z.string().uuid('شناسه نظر نامعتبر است.'),
});
