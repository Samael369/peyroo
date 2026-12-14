import { query, Queryable } from '../../infrastructure/db/pool.js';
import { BookingStatus } from '../../shared/types.js';

export interface ReviewRecord {
  id: string;
  booking_id: string;
  mentor_id: string;
  mentee_id: string;
  mentee_full_name?: string;
  star_rating: number;
  comment_text: string | null;
  created_at: Date;
}

export interface LockedBookingForReview {
  id: string;
  mentee_id: string;
  mentor_id: string;
  mentor_user_id: string;
  mentee_full_name: string;
  status: BookingStatus;
  has_review: boolean;
}

export function serializeReview(row: ReviewRecord) {
  return {
    id: row.id,
    bookingId: row.booking_id,
    mentorId: row.mentor_id,
    menteeId: row.mentee_id,
    menteeFullName: row.mentee_full_name ?? 'کاربر پیرو',
    starRating: row.star_rating,
    commentText: row.comment_text,
    createdAt: row.created_at.toISOString(),
  };
}

export async function findBookingForReview(
  bookingId: string,
  db: Queryable,
): Promise<LockedBookingForReview | null> {
  const res = await db.query<LockedBookingForReview>(
    `SELECT b.id,
            b.mentee_id,
            mp.id AS mentor_id,
            mp.user_id AS mentor_user_id,
            mentee.full_name AS mentee_full_name,
            b.status,
            EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS has_review
     FROM bookings b
     JOIN availability_slots s ON s.id = b.slot_id
     JOIN mentor_profiles mp ON mp.id = s.mentor_id
     JOIN user_accounts mentee ON mentee.id = b.mentee_id
     WHERE b.id = $1
     FOR UPDATE OF b`,
    [bookingId],
  );
  return res.rows[0] ?? null;
}

export async function insertReview(
  data: {
    bookingId: string;
    mentorId: string;
    menteeId: string;
    starRating: number;
    commentText: string | null;
  },
  db: Queryable,
): Promise<ReviewRecord> {
  const res = await db.query<ReviewRecord>(
    `INSERT INTO reviews (booking_id, mentor_id, mentee_id, star_rating, comment_text)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, booking_id, mentor_id, mentee_id, star_rating, comment_text, created_at`,
    [data.bookingId, data.mentorId, data.menteeId, data.starRating, data.commentText],
  );
  return res.rows[0];
}

export async function recalculateMentorRating(
  mentorId: string,
  db: Queryable,
): Promise<{ averageRating: number; totalReviewsCount: number }> {
  const res = await db.query<{ average_rating: string; total_reviews_count: number }>(
    `UPDATE mentor_profiles mp
     SET average_rating = COALESCE((SELECT ROUND(AVG(r.star_rating)::numeric, 2) FROM reviews r WHERE r.mentor_id = $1), 0),
         total_reviews_count = (SELECT COUNT(*)::int FROM reviews r WHERE r.mentor_id = $1),
         updated_at = NOW()
     WHERE mp.id = $1
     RETURNING average_rating::text, total_reviews_count`,
    [mentorId],
  );
  const row = res.rows[0];
  return {
    averageRating: Number(row?.average_rating ?? 0),
    totalReviewsCount: row?.total_reviews_count ?? 0,
  };
}

export async function listReviewsByMentorId(
  mentorId: string,
  db: Queryable = { query },
): Promise<ReviewRecord[]> {
  const res = await db.query<ReviewRecord>(
    `SELECT r.id, r.booking_id, r.mentor_id, r.mentee_id,
            mentee.full_name AS mentee_full_name,
            r.star_rating, r.comment_text, r.created_at
     FROM reviews r
     JOIN user_accounts mentee ON mentee.id = r.mentee_id
     WHERE r.mentor_id = $1
     ORDER BY r.created_at DESC`,
    [mentorId],
  );
  return res.rows;
}

export interface AdminReviewRecord extends ReviewRecord {
  mentor_full_name: string;
}

export async function listAllReviewsForAdmin(limit = 100): Promise<AdminReviewRecord[]> {
  const res = await query<AdminReviewRecord>(
    `SELECT r.id, r.booking_id, r.mentor_id, r.mentee_id,
            mentee.full_name AS mentee_full_name,
            mentor_u.full_name AS mentor_full_name,
            r.star_rating, r.comment_text, r.created_at
     FROM reviews r
     JOIN user_accounts mentee ON mentee.id = r.mentee_id
     JOIN mentor_profiles mp ON mp.id = r.mentor_id
     JOIN user_accounts mentor_u ON mentor_u.id = mp.user_id
     ORDER BY r.created_at DESC
     LIMIT $1`,
    [limit],
  );
  return res.rows;
}

export async function deleteReviewById(
  reviewId: string,
  db: Queryable,
): Promise<ReviewRecord | null> {
  const res = await db.query<ReviewRecord>(
    `DELETE FROM reviews
     WHERE id = $1
     RETURNING id, booking_id, mentor_id, mentee_id, star_rating, comment_text, created_at`,
    [reviewId],
  );
  return res.rows[0] ?? null;
}
