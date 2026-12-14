import { z } from 'zod';

const httpsUrlSchema = z
  .string()
  .trim()
  .max(500)
  .regex(/^https:\/\/.+$/i, 'Meeting URL must start with https://');

export const submitMentorApplicationSchema = z.object({
  fullName: z.string().trim().min(1, 'نام و نام خانوادگی الزامی است.').max(100),
  email: z.string().trim().email('فرمت ایمیل معتبر نیست.').max(255),
  phone: z.string().trim().max(30).optional().default(''),
  province: z.string().trim().max(80).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  motivations: z.array(z.string().trim().min(1)).optional().default([]),
  headline: z.string().trim().min(1, 'عنوان شغلی الزامی است.').max(150),
  experienceYears: z.string().trim().max(20).optional().default(''),
  companySelect: z.string().trim().max(80).optional().default(''),
  companyDetail: z.string().trim().max(150).optional().default(''),
  linkedinUrl: z.string().trim().max(500).optional().default(''),
  githubUrl: z.string().trim().max(500).optional().default(''),
  blogUrl: z.string().trim().max(500).optional().default(''),
  biography: z.string().trim().min(20, 'بیوگرافی حرفه‌ای باید حداقل ۲۰ کاراکتر باشد.'),
  expertiseTags: z
    .array(z.string().trim().min(1))
    .min(3, 'حداقل ۳ حوزه یا مهارت تخصصی الزامی است.')
    .max(8, 'حداکثر ۸ حوزه یا مهارت تخصصی مجاز است.'),
  customTopic: z.string().trim().max(200).optional().default(''),
  defaultDurationMinutes: z.number().int().min(20).max(120).default(45),
  baseSessionRate: z.number().int().min(0, 'تعرفه نمی‌تواند منفی باشد.'),
  currency: z.string().trim().min(1).max(10).default('IRR'),
  defaultMeetingUrl: httpsUrlSchema,
  weeklySessions: z.number().int().min(1).max(20).default(3),
  offerSprint: z.boolean().default(true),
});

export const adminApplicationListQuerySchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
});

export const applicationIdParamSchema = z.object({
  id: z.string().uuid('شناسه درخواست نامعتبر است.'),
});

export const adminReviewActionSchema = z.object({
  adminNotes: z.string().trim().max(1000).optional(),
});
