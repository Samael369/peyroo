import { withTransaction } from '../../infrastructure/db/pool.js';
import { recordAuditLog } from '../../shared/auditLog.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../shared/errors.js';
import { settleCompletedSessions } from '../booking/booking.service.js';
import { notifyUser } from '../notification/notification.service.js';
import {
  deleteReviewById,
  findBookingForReview,
  insertReview,
  listAllReviewsForAdmin,
  listReviewsByMentorId,
  recalculateMentorRating,
  serializeReview,
} from './review.repository.js';

export async function submitReview(
  userId: string,
  input: {
    bookingId: string;
    starRating: number;
    commentText?: string | null;
  },
) {
  await settleCompletedSessions();

  const outcome = await withTransaction(async (client) => {
    const booking = await findBookingForReview(input.bookingId, client);
    if (!booking) {
      throw new NotFoundError('BOOKING_NOT_FOUND', 'جلسه مورد نظر یافت نشد.');
    }

    if (booking.mentee_id !== userId) {
      throw new ForbiddenError('OWNERSHIP_VIOLATION', 'فقط منتی شرکت‌کننده در جلسه امکان ثبت نظر دارد.');
    }

    if (booking.status !== 'COMPLETED') {
      throw new ConflictError(
        'SESSION_NOT_COMPLETED',
        'امکان ثبت نظر فقط پس از تکمیل جلسه وجود دارد.',
      );
    }

    if (booking.has_review) {
      throw new ConflictError(
        'REVIEW_ALREADY_SUBMITTED',
        'شما قبلاً برای این جلسه امتیاز و نظر ثبت کرده‌اید.',
      );
    }

    const reviewRow = await insertReview(
      {
        bookingId: booking.id,
        mentorId: booking.mentor_id,
        menteeId: userId,
        starRating: input.starRating,
        commentText: input.commentText?.trim() || null,
      },
      client,
    );

    const mentorRating = await recalculateMentorRating(booking.mentor_id, client);

    return {
      mentorUserId: booking.mentor_user_id,
      menteeFullName: booking.mentee_full_name,
      review: serializeReview({ ...reviewRow, mentee_full_name: booking.mentee_full_name }),
      mentorRating,
    };
  });

  await notifyUser({
    userId: outcome.mentorUserId,
    type: 'NEW_REVIEW',
    title: 'امتیاز و نظر جدید ثبت شد',
    body: `${outcome.menteeFullName} امتیاز ${outcome.review.starRating} از ۵ را برای جلسه شما ثبت کرد.`,
    linkUrl: '/dashboard',
  });

  return {
    review: outcome.review,
    mentorRating: outcome.mentorRating,
  };
}

export async function getMentorReviews(mentorId: string) {
  const rows = await listReviewsByMentorId(mentorId);
  return {
    reviews: rows.map(serializeReview),
  };
}

export async function listAdminReviews() {
  const rows = await listAllReviewsForAdmin(100);
  return {
    reviews: rows.map((row) => ({
      ...serializeReview(row),
      mentorFullName: row.mentor_full_name,
    })),
  };
}

export async function deleteReviewAsAdmin(
  adminId: string,
  reviewId: string,
  ipAddress?: string | null,
) {
  return withTransaction(async (client) => {
    const deleted = await deleteReviewById(reviewId, client);
    if (!deleted) {
      throw new NotFoundError('REVIEW_NOT_FOUND', 'نظر مورد نظر یافت نشد.');
    }

    const mentorRating = await recalculateMentorRating(deleted.mentor_id, client);

    await recordAuditLog(
      {
        actorId: adminId,
        action: 'REVIEW_DELETED',
        targetType: 'review',
        targetId: deleted.id,
        metadata: {
          mentorId: deleted.mentor_id,
          menteeId: deleted.mentee_id,
          starRating: deleted.star_rating,
        },
        ipAddress: ipAddress ?? null,
      },
      client,
    );

    return {
      deletedReviewId: deleted.id,
      mentorId: deleted.mentor_id,
      mentorRating,
    };
  });
}
