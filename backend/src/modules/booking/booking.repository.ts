import { query, Queryable } from '../../infrastructure/db/pool.js';
import { resolveMeetingUrl } from '../../shared/meetingUrl.js';
import { BookingStatus, SlotStatus, TransactionStatus, TransactionType } from '../../shared/types.js';

export interface LockedSlotForBooking {
  id: string;
  mentor_id: string;
  mentor_user_id: string;
  start_time: Date;
  end_time: Date;
  duration_minutes: number;
  status: SlotStatus;
  session_rate: number;
  currency: string;
  meeting_url: string;
}

export interface BookingSummaryRow {
  id: string;
  slot_id: string;
  mentee_id: string;
  mentee_full_name: string;
  mentor_id: string;
  mentor_user_id: string;
  mentor_full_name: string;
  mentor_headline: string;
  status: BookingStatus;
  start_time: Date;
  end_time: Date;
  duration_minutes: number;
  meeting_url: string;
  mentor_fee: number;
  platform_commission: number;
  total_amount: number;
  currency: string;
  expires_at: Date | null;
  confirmed_at: Date | null;
  completed_at: Date | null;
  has_review: boolean;
  review_star_rating?: number | null;
  review_comment_text?: string | null;
  review_created_at?: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface BookingDetailRow extends BookingSummaryRow {
  agenda_id: string;
  topic_objective: string;
  specific_questions: string;
  portfolio_repo_url: string | null;
  agenda_created_at: Date;
}

export interface BookingForCancelRow {
  id: string;
  slot_id: string;
  mentee_id: string;
  mentor_user_id: string;
  status: BookingStatus;
  start_time: Date;
}

export function serializeBookingSummary(row: BookingSummaryRow) {
  return {
    id: row.id,
    slotId: row.slot_id,
    menteeId: row.mentee_id,
    menteeFullName: row.mentee_full_name,
    mentorId: row.mentor_id,
    mentorFullName: row.mentor_full_name,
    mentorHeadline: row.mentor_headline,
    status: row.status,
    startTime: row.start_time.toISOString(),
    endTime: row.end_time.toISOString(),
    durationMinutes: row.duration_minutes,
    // NFR-005 & FR-021: meetingUrl disclosed strictly when CONFIRMED
    meetingUrl: row.status === 'CONFIRMED' ? resolveMeetingUrl(row.meeting_url, row.id) : null,
    pricing: {
      mentorFee: row.mentor_fee,
      platformCommission: row.platform_commission,
      totalAmount: row.total_amount,
      currency: row.currency,
    },
    expiresAt: row.expires_at ? row.expires_at.toISOString() : null,
    confirmedAt: row.confirmed_at ? row.confirmed_at.toISOString() : null,
    completedAt: row.completed_at ? row.completed_at.toISOString() : null,
    hasReview: row.has_review,
    review:
      row.review_star_rating != null
        ? {
            starRating: row.review_star_rating,
            commentText: row.review_comment_text ?? null,
            createdAt: row.review_created_at ? row.review_created_at.toISOString() : null,
          }
        : null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export function serializeBookingDetail(row: BookingDetailRow) {
  return {
    ...serializeBookingSummary(row),
    agenda: {
      id: row.agenda_id,
      bookingId: row.id,
      topicObjective: row.topic_objective,
      specificQuestions: row.specific_questions,
      portfolioRepoUrl: row.portfolio_repo_url,
      createdAt: row.agenda_created_at.toISOString(),
    },
  };
}

export async function lockSlotForBooking(
  slotId: string,
  db: Queryable,
): Promise<LockedSlotForBooking | null> {
  const res = await db.query<LockedSlotForBooking>(
    `SELECT s.id, s.mentor_id, mp.user_id AS mentor_user_id,
            s.start_time, s.end_time, s.duration_minutes, s.status,
            s.session_rate, s.currency, s.meeting_url
     FROM availability_slots s
     JOIN mentor_profiles mp ON mp.id = s.mentor_id
     WHERE s.id = $1
     FOR UPDATE OF s`,
    [slotId],
  );
  return res.rows[0] ?? null;
}

export async function markSlotHeld(slotId: string, db: Queryable): Promise<void> {
  await db.query(
    `UPDATE availability_slots SET status = 'HELD', updated_at = NOW() WHERE id = $1`,
    [slotId],
  );
}

export async function insertBooking(
  data: { slotId: string; menteeId: string; expiresAt: Date },
  db: Queryable,
): Promise<{ id: string; status: BookingStatus; expires_at: Date }> {
  const res = await db.query<{ id: string; status: BookingStatus; expires_at: Date }>(
    `INSERT INTO bookings (slot_id, mentee_id, status, expires_at)
     VALUES ($1, $2, 'PENDING_PAYMENT', $3)
     RETURNING id, status, expires_at`,
    [data.slotId, data.menteeId, data.expiresAt],
  );
  return res.rows[0];
}

export async function insertSessionAgenda(
  data: {
    bookingId: string;
    topicObjective: string;
    specificQuestions: string;
    portfolioRepoUrl: string | null;
  },
  db: Queryable,
): Promise<void> {
  await db.query(
    `INSERT INTO session_agendas (booking_id, topic_objective, specific_questions, portfolio_repo_url)
     VALUES ($1, $2, $3, $4)`,
    [data.bookingId, data.topicObjective, data.specificQuestions, data.portfolioRepoUrl],
  );
}

export async function insertPaymentTransaction(
  data: {
    bookingId: string;
    parentTransactionId?: string | null;
    transactionType: TransactionType;
    status: TransactionStatus;
    mentorFee: number;
    platformCommission: number;
    totalAmount: number;
    currency: string;
  },
  db: Queryable,
): Promise<string> {
  const res = await db.query<{ id: string }>(
    `INSERT INTO payment_transactions
       (booking_id, parent_transaction_id, transaction_type, status, mentor_fee, platform_commission, total_amount, currency)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      data.bookingId,
      data.parentTransactionId ?? null,
      data.transactionType,
      data.status,
      data.mentorFee,
      data.platformCommission,
      data.totalAmount,
      data.currency,
    ],
  );
  return res.rows[0].id;
}

export async function findSessionsForUser(
  userId: string,
  mode?: 'mentee' | 'mentor',
  db: Queryable = { query },
): Promise<BookingSummaryRow[]> {
  let whereClause = `(b.mentee_id = $1 OR mp.user_id = $1)`;
  if (mode === 'mentee') {
    whereClause = `b.mentee_id = $1`;
  } else if (mode === 'mentor') {
    whereClause = `mp.user_id = $1`;
  }

  const res = await db.query<BookingSummaryRow>(
    `SELECT
       b.id, b.slot_id, b.mentee_id, mentee.full_name AS mentee_full_name,
       mp.id AS mentor_id, mp.user_id AS mentor_user_id,
       mentor.full_name AS mentor_full_name, mp.headline AS mentor_headline,
       b.status, s.start_time, s.end_time, s.duration_minutes, s.meeting_url,
       COALESCE(pt.mentor_fee, s.session_rate - ROUND(s.session_rate * 0.05)::int) AS mentor_fee,
       COALESCE(pt.platform_commission, ROUND(s.session_rate * 0.05)::int) AS platform_commission,
       COALESCE(pt.total_amount, s.session_rate) AS total_amount,
       COALESCE(pt.currency, s.currency) AS currency,
       b.expires_at, b.confirmed_at, b.completed_at,
       (rev.id IS NOT NULL) AS has_review,
       rev.star_rating AS review_star_rating,
       rev.comment_text AS review_comment_text,
       rev.created_at AS review_created_at,
       b.created_at, b.updated_at
     FROM bookings b
     JOIN availability_slots s ON s.id = b.slot_id
     JOIN mentor_profiles mp ON mp.id = s.mentor_id
     JOIN user_accounts mentee ON mentee.id = b.mentee_id
     JOIN user_accounts mentor ON mentor.id = mp.user_id
     LEFT JOIN reviews rev ON rev.booking_id = b.id
     LEFT JOIN payment_transactions pt
       ON pt.booking_id = b.id AND pt.transaction_type = 'SESSION_PAYMENT'
     WHERE ${whereClause}
     ORDER BY s.start_time DESC`,
    [userId],
  );
  return res.rows;
}

export async function findBookingDetailById(
  bookingId: string,
  db: Queryable = { query },
): Promise<BookingDetailRow | null> {
  const res = await db.query<BookingDetailRow>(
    `SELECT
       b.id, b.slot_id, b.mentee_id, mentee.full_name AS mentee_full_name,
       mp.id AS mentor_id, mp.user_id AS mentor_user_id,
       mentor.full_name AS mentor_full_name, mp.headline AS mentor_headline,
       b.status, s.start_time, s.end_time, s.duration_minutes, s.meeting_url,
       COALESCE(pt.mentor_fee, s.session_rate - ROUND(s.session_rate * 0.05)::int) AS mentor_fee,
       COALESCE(pt.platform_commission, ROUND(s.session_rate * 0.05)::int) AS platform_commission,
       COALESCE(pt.total_amount, s.session_rate) AS total_amount,
       COALESCE(pt.currency, s.currency) AS currency,
       b.expires_at, b.confirmed_at, b.completed_at,
       (rev.id IS NOT NULL) AS has_review,
       rev.star_rating AS review_star_rating,
       rev.comment_text AS review_comment_text,
       rev.created_at AS review_created_at,
       b.created_at, b.updated_at,
       sa.id AS agenda_id, sa.topic_objective, sa.specific_questions,
       sa.portfolio_repo_url, sa.created_at AS agenda_created_at
     FROM bookings b
     JOIN availability_slots s ON s.id = b.slot_id
     JOIN mentor_profiles mp ON mp.id = s.mentor_id
     JOIN user_accounts mentee ON mentee.id = b.mentee_id
     JOIN user_accounts mentor ON mentor.id = mp.user_id
     JOIN session_agendas sa ON sa.booking_id = b.id
     LEFT JOIN reviews rev ON rev.booking_id = b.id
     LEFT JOIN payment_transactions pt
       ON pt.booking_id = b.id AND pt.transaction_type = 'SESSION_PAYMENT'
     WHERE b.id = $1`,
    [bookingId],
  );
  return res.rows[0] ?? null;
}

export async function lockBookingForCancel(
  bookingId: string,
  db: Queryable,
): Promise<BookingForCancelRow | null> {
  const res = await db.query<BookingForCancelRow>(
    `SELECT b.id, b.slot_id, b.mentee_id, mp.user_id AS mentor_user_id, b.status, s.start_time
     FROM bookings b
     JOIN availability_slots s ON s.id = b.slot_id
     JOIN mentor_profiles mp ON mp.id = s.mentor_id
     WHERE b.id = $1
     FOR UPDATE OF b, s`,
    [bookingId],
  );
  return res.rows[0] ?? null;
}

export async function updateBookingAndSlotOnCancel(
  params: {
    bookingId: string;
    slotId: string;
    nextBookingStatus: BookingStatus;
    nextSlotStatus: SlotStatus;
    markPendingPaymentFailed: boolean;
  },
  db: Queryable,
): Promise<void> {
  await db.query(
    `UPDATE bookings SET status = $1, updated_at = NOW() WHERE id = $2`,
    [params.nextBookingStatus, params.bookingId],
  );
  await db.query(
    `UPDATE availability_slots SET status = $1, updated_at = NOW() WHERE id = $2`,
    [params.nextSlotStatus, params.slotId],
  );
  if (params.markPendingPaymentFailed) {
    await db.query(
      `UPDATE payment_transactions
       SET status = 'FAILED', updated_at = NOW()
       WHERE booking_id = $1 AND transaction_type = 'SESSION_PAYMENT' AND status = 'PENDING'`,
      [params.bookingId],
    );
  }
}

export async function findSessionPaymentByBookingId(
  bookingId: string,
  db: Queryable,
): Promise<{
  id: string;
  mentor_fee: number;
  platform_commission: number;
  total_amount: number;
  currency: string;
  status: TransactionStatus;
} | null> {
  const res = await db.query<{
    id: string;
    mentor_fee: number;
    platform_commission: number;
    total_amount: number;
    currency: string;
    status: TransactionStatus;
  }>(
    `SELECT id, mentor_fee, platform_commission, total_amount, currency, status
     FROM payment_transactions
     WHERE booking_id = $1 AND transaction_type = 'SESSION_PAYMENT'
     LIMIT 1`,
    [bookingId],
  );
  return res.rows[0] ?? null;
}

export async function markBookingCompleted(bookingId: string, db: Queryable): Promise<void> {
  await db.query(
    `UPDATE bookings
     SET status = 'COMPLETED', completed_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND status = 'CONFIRMED'`,
    [bookingId],
  );
}

export async function findAndLockDueConfirmedBookings(
  db: Queryable,
): Promise<
  Array<{
    booking_id: string;
    mentor_user_id: string;
    mentee_id: string;
    mentor_full_name: string;
    mentor_fee: number;
  }>
> {
  const res = await db.query<{
    booking_id: string;
    mentor_user_id: string;
    mentee_id: string;
    mentor_full_name: string;
    mentor_fee: number;
  }>(
    `SELECT b.id AS booking_id,
            mp.user_id AS mentor_user_id,
            b.mentee_id,
            mentor.full_name AS mentor_full_name,
            pt.mentor_fee
     FROM bookings b
     JOIN availability_slots s ON s.id = b.slot_id
     JOIN mentor_profiles mp ON mp.id = s.mentor_id
     JOIN user_accounts mentor ON mentor.id = mp.user_id
     JOIN payment_transactions pt
       ON pt.booking_id = b.id
      AND pt.transaction_type = 'SESSION_PAYMENT'
      AND pt.status = 'COMPLETED'
     WHERE b.status = 'CONFIRMED'
       AND s.end_time <= NOW()
     FOR UPDATE OF b SKIP LOCKED`,
  );
  return res.rows;
}
