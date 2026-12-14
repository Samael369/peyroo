import { query, Queryable } from '../../infrastructure/db/pool.js';
import { SlotStatus } from '../../shared/types.js';

export interface SlotRecord {
  id: string;
  mentor_id: string;
  start_time: Date;
  end_time: Date;
  duration_minutes: number;
  status: SlotStatus;
  session_rate: number;
  currency: string;
  meeting_url: string;
  created_at: Date;
  updated_at: Date;
  active_booking_id?: string | null;
  mentor_user_id?: string;
}

export function serializeSlot(row: SlotRecord) {
  return {
    id: row.id,
    mentorId: row.mentor_id,
    startTime: row.start_time.toISOString(),
    endTime: row.end_time.toISOString(),
    durationMinutes: row.duration_minutes,
    status: row.status,
    sessionRate: row.session_rate,
    currency: row.currency,
    meetingUrl: row.meeting_url,
    activeBookingId: row.active_booking_id ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function insertAvailabilitySlot(
  data: {
    mentorId: string;
    startTime: Date;
    endTime: Date;
    durationMinutes: number;
    sessionRate: number;
    currency: string;
    meetingUrl: string;
  },
  db: Queryable = { query },
): Promise<SlotRecord> {
  const res = await db.query<SlotRecord>(
    `INSERT INTO availability_slots
       (mentor_id, start_time, end_time, duration_minutes, session_rate, currency, meeting_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      data.mentorId,
      data.startTime,
      data.endTime,
      data.durationMinutes,
      data.sessionRate,
      data.currency,
      data.meetingUrl,
    ],
  );
  return res.rows[0];
}

export async function findSlotsByMentorId(
  mentorId: string,
  status?: SlotStatus,
  db: Queryable = { query },
): Promise<SlotRecord[]> {
  const params: unknown[] = [mentorId];
  let statusClause = '';
  if (status) {
    params.push(status);
    statusClause = `AND s.status = $2`;
  }

  const res = await db.query<SlotRecord>(
    `SELECT s.*,
            (
              SELECT b.id
              FROM bookings b
              WHERE b.slot_id = s.id
                AND b.status IN ('INITIATED', 'PENDING_PAYMENT', 'CONFIRMED')
              LIMIT 1
            ) AS active_booking_id
     FROM availability_slots s
     WHERE s.mentor_id = $1 ${statusClause}
     ORDER BY s.start_time ASC`,
    params,
  );
  return res.rows;
}

export async function findSlotWithOwner(
  slotId: string,
  db: Queryable = { query },
): Promise<SlotRecord | null> {
  const res = await db.query<SlotRecord>(
    `SELECT s.*, mp.user_id AS mentor_user_id
     FROM availability_slots s
     JOIN mentor_profiles mp ON mp.id = s.mentor_id
     WHERE s.id = $1`,
    [slotId],
  );
  return res.rows[0] ?? null;
}

export async function cancelSlotById(
  slotId: string,
  db: Queryable = { query },
): Promise<SlotRecord> {
  const res = await db.query<SlotRecord>(
    `UPDATE availability_slots
     SET status = 'CANCELLED', updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [slotId],
  );
  return res.rows[0];
}

export async function purgeOldCancelledSlots(
  retentionDays = 30,
  db: Queryable = { query },
): Promise<number> {
  const res = await db.query(
    `DELETE FROM availability_slots s
     WHERE s.status = 'CANCELLED'
       AND s.updated_at < NOW() - ($1::int * INTERVAL '1 day')
       AND NOT EXISTS (
         SELECT 1 FROM bookings b WHERE b.slot_id = s.id
       )`,
    [retentionDays],
  );
  return res.rowCount ?? 0;
}

export async function expirePastUnbookedSlots(db: Queryable = { query }): Promise<number> {
  const res = await db.query(
    `UPDATE availability_slots s
     SET status = 'CANCELLED', updated_at = NOW()
     WHERE s.status = 'OPEN'
       AND s.start_time <= NOW()
       AND NOT EXISTS (
         SELECT 1 FROM bookings b
         WHERE b.slot_id = s.id
           AND b.status IN ('INITIATED', 'PENDING_PAYMENT', 'CONFIRMED')
       )`,
  );
  return res.rowCount ?? 0;
}

export async function updateSlotMeetingUrl(
  slotId: string,
  meetingUrl: string,
  db: Queryable = { query },
): Promise<SlotRecord> {
  const res = await db.query<SlotRecord>(
    `UPDATE availability_slots
     SET meeting_url = $2, updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [slotId, meetingUrl],
  );
  return res.rows[0];
}

export async function findConfirmedBookingParticipantForSlot(
  slotId: string,
  db: Queryable = { query },
): Promise<{
  booking_id: string;
  mentee_id: string;
  mentor_full_name: string;
  start_time: Date;
} | null> {
  const res = await db.query<{
    booking_id: string;
    mentee_id: string;
    mentor_full_name: string;
    start_time: Date;
  }>(
    `SELECT b.id AS booking_id,
            b.mentee_id,
            mentor.full_name AS mentor_full_name,
            s.start_time
     FROM bookings b
     JOIN availability_slots s ON s.id = b.slot_id
     JOIN mentor_profiles mp ON mp.id = s.mentor_id
     JOIN user_accounts mentor ON mentor.id = mp.user_id
     WHERE b.slot_id = $1 AND b.status = 'CONFIRMED'
     LIMIT 1`,
    [slotId],
  );
  return res.rows[0] ?? null;
}
