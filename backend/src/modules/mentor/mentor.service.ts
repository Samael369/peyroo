import { withTransaction } from '../../infrastructure/db/pool.js';
import { ConflictError, NotFoundError } from '../../shared/errors.js';
import { reconcileExpiredHolds } from '../../shared/reconcileHolds.js';
import {
  enableMentorCapability,
  findMentorProfileByUserId,
  findPublicMentorById,
  findPublicOpenSlotsByMentorId,
  insertMentorProfile,
  queryMentorCatalog,
  serializeMentorProfile,
  updateMentorProfileByUserId,
} from './mentor.repository.js';

export async function activateMentorProfile(
  userId: string,
  input: {
    headline: string;
    biography: string;
    expertiseTags: string[];
    baseSessionRate: number;
    currency: string;
    defaultMeetingUrl: string;
  },
) {
  const profile = await withTransaction(async (client) => {
    const existing = await findMentorProfileByUserId(userId, client);
    if (existing) {
      throw new ConflictError('MENTOR_PROFILE_EXISTS', 'Mentor profile is already configured.');
    }
    const created = await insertMentorProfile({ userId, ...input }, client);
    await enableMentorCapability(userId, client);
    return created;
  });

  return {
    isMentorEnabled: true,
    mentorProfile: serializeMentorProfile(profile, true),
  };
}

export async function updateMentorProfile(
  userId: string,
  patch: Partial<{
    headline: string;
    biography: string;
    expertiseTags: string[];
    baseSessionRate: number;
    currency: string;
    defaultMeetingUrl: string;
  }>,
) {
  const updated = await updateMentorProfileByUserId(userId, patch);
  if (!updated) {
    throw new NotFoundError('MENTOR_PROFILE_NOT_FOUND', 'Mentor profile not found.');
  }
  return {
    isMentorEnabled: true,
    mentorProfile: serializeMentorProfile(updated, true),
  };
}

export async function listPublicMentors(opts: { tag?: string; page: number; limit: number }) {
  await reconcileExpiredHolds();
  const { rows, totalCount } = await queryMentorCatalog(opts);
  return {
    mentors: rows.map((row) => ({
      mentorId: row.mentor_id,
      fullName: row.full_name,
      headline: row.headline,
      expertiseTags: row.expertise_tags,
      baseSessionRate: row.base_session_rate,
      currency: row.currency,
      averageRating: Number(row.average_rating),
      totalReviewsCount: row.total_reviews_count,
      nextAvailableSlot: row.next_available_slot ? row.next_available_slot.toISOString() : null,
    })),
    pagination: {
      page: opts.page,
      limit: opts.limit,
      totalCount,
    },
  };
}

export async function getPublicMentorDetail(mentorId: string) {
  await reconcileExpiredHolds();
  const mentor = await findPublicMentorById(mentorId);
  if (!mentor) {
    throw new NotFoundError('MENTOR_NOT_FOUND', 'Mentor not found.');
  }

  const slots = await findPublicOpenSlotsByMentorId(mentorId);
  return {
    mentorId: mentor.mentor_id,
    fullName: mentor.full_name,
    headline: mentor.headline,
    biography: mentor.biography,
    expertiseTags: mentor.expertise_tags,
    baseSessionRate: mentor.base_session_rate,
    currency: mentor.currency,
    averageRating: Number(mentor.average_rating),
    totalReviewsCount: mentor.total_reviews_count,
    // NFR-005: meetingUrl strictly omitted on public catalog endpoints
    openSlots: slots.map((s) => ({
      id: s.id,
      mentorId: s.mentor_id,
      startTime: s.start_time.toISOString(),
      endTime: s.end_time.toISOString(),
      durationMinutes: s.duration_minutes,
      status: s.status,
      sessionRate: s.session_rate,
      currency: s.currency,
    })),
  };
}
