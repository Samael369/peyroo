import { z } from 'zod';

const httpsUrlSchema = z
  .string()
  .trim()
  .max(500)
  .regex(/^https:\/\/.+$/i, 'Meeting URL must start with https://');

export const createMentorProfileSchema = z.object({
  headline: z.string().trim().min(1, 'Headline is required.').max(150),
  biography: z.string().trim().min(20, 'Biography must be at least 20 characters.'),
  expertiseTags: z.array(z.string().trim().min(1)).min(1, 'At least one expertise tag is required.'),
  baseSessionRate: z.number().int().min(0, 'Session rate cannot be negative.'),
  currency: z.string().trim().min(1).max(10).default('IRR'),
  defaultMeetingUrl: httpsUrlSchema,
});

export const updateMentorProfileSchema = createMentorProfileSchema.partial();

export const mentorCatalogQuerySchema = z.object({
  tag: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});

export const mentorIdParamSchema = z.object({
  mentorId: z.string().uuid('Invalid mentor ID.'),
});
