import { query, Queryable } from '../../infrastructure/db/pool.js';
import { SlotStatus } from '../../shared/types.js';

export interface MentorProfileRecord {
  id: string;
  user_id: string;
  headline: string;
  biography: string;
  expertise_tags: string[];
  base_session_rate: number;
  currency: string;
  default_meeting_url: string;
  average_rating: string | number;
  total_reviews_count: number;
  created_at: Date;
  updated_at: Date;
}

export interface MentorCatalogRow {
  mentor_id: string;
  full_name: string;
  headline: string;
  expertise_tags: string[];
  base_session_rate: number;
  currency: string;
  average_rating: string | number;
  total_reviews_count: number;
  next_available_slot: Date | null;
}

export interface PublicMentorRow extends MentorCatalogRow {
  biography: string;
}

export interface PublicSlotRow {
  id: string;
  mentor_id: string;
  start_time: Date;
  end_time: Date;
  duration_minutes: number;
  status: SlotStatus;
  session_rate: number;
  currency: string;
}

export function serializeMentorProfile(row: MentorProfileRecord, includePrivateUrl: boolean) {
  const base = {
    id: row.id,
    userId: row.user_id,
    headline: row.headline,
    biography: row.biography,
    expertiseTags: row.expertise_tags,
    baseSessionRate: row.base_session_rate,
    currency: row.currency,
    averageRating: Number(row.average_rating),
    totalReviewsCount: row.total_reviews_count,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
  return includePrivateUrl ? { ...base, defaultMeetingUrl: row.default_meeting_url } : base;
}

export async function findMentorProfileByUserId(
  userId: string,
  db: Queryable = { query },
): Promise<MentorProfileRecord | null> {
  const res = await db.query<MentorProfileRecord>(
    `SELECT * FROM mentor_profiles WHERE user_id = $1`,
    [userId],
  );
  return res.rows[0] ?? null;
}

export async function insertMentorProfile(
  data: {
    userId: string;
    headline: string;
    biography: string;
    expertiseTags: string[];
    baseSessionRate: number;
    currency: string;
    defaultMeetingUrl: string;
  },
  db: Queryable = { query },
): Promise<MentorProfileRecord> {
  const res = await db.query<MentorProfileRecord>(
    `INSERT INTO mentor_profiles
       (user_id, headline, biography, expertise_tags, base_session_rate, currency, default_meeting_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      data.userId,
      data.headline,
      data.biography,
      data.expertiseTags,
      data.baseSessionRate,
      data.currency,
      data.defaultMeetingUrl,
    ],
  );
  return res.rows[0];
}

export async function enableMentorCapability(userId: string, db: Queryable = { query }): Promise<void> {
  await db.query(
    `UPDATE user_accounts SET is_mentor_enabled = TRUE, updated_at = NOW() WHERE id = $1`,
    [userId],
  );
}

export async function updateMentorProfileByUserId(
  userId: string,
  patch: Partial<{
    headline: string;
    biography: string;
    expertiseTags: string[];
    baseSessionRate: number;
    currency: string;
    defaultMeetingUrl: string;
  }>,
  db: Queryable = { query },
): Promise<MentorProfileRecord | null> {
  const fields: string[] = [];
  const values: unknown[] = [];

  const pushField = (col: string, val: unknown) => {
    values.push(val);
    fields.push(`${col} = $${values.length}`);
  };

  if (patch.headline !== undefined) pushField('headline', patch.headline);
  if (patch.biography !== undefined) pushField('biography', patch.biography);
  if (patch.expertiseTags !== undefined) pushField('expertise_tags', patch.expertiseTags);
  if (patch.baseSessionRate !== undefined) pushField('base_session_rate', patch.baseSessionRate);
  if (patch.currency !== undefined) pushField('currency', patch.currency);
  if (patch.defaultMeetingUrl !== undefined) pushField('default_meeting_url', patch.defaultMeetingUrl);

  if (fields.length === 0) {
    return findMentorProfileByUserId(userId, db);
  }

  values.push(userId);
  const res = await db.query<MentorProfileRecord>(
    `UPDATE mentor_profiles
     SET ${fields.join(', ')}, updated_at = NOW()
     WHERE user_id = $${values.length}
     RETURNING *`,
    values,
  );
  return res.rows[0] ?? null;
}

export async function queryMentorCatalog(
  opts: { tag?: string; page: number; limit: number },
  db: Queryable = { query },
): Promise<{ rows: MentorCatalogRow[]; totalCount: number }> {
  const params: unknown[] = [];
  let tagClause = '';
  if (opts.tag) {
    params.push(opts.tag);
    tagClause = `AND EXISTS (SELECT 1 FROM unnest(mp.expertise_tags) t WHERE LOWER(t) = LOWER($${params.length}))`;
  }

  const countRes = await db.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
     FROM mentor_profiles mp
     JOIN user_accounts u ON u.id = mp.user_id
     WHERE u.status = 'ACTIVE' AND u.is_mentor_enabled = TRUE ${tagClause}`,
    params,
  );
  const totalCount = Number(countRes.rows[0]?.count ?? 0);

  const offset = (opts.page - 1) * opts.limit;
  params.push(opts.limit, offset);

  const listRes = await db.query<MentorCatalogRow>(
    `SELECT
       mp.id AS mentor_id,
       u.full_name,
       mp.headline,
       mp.expertise_tags,
       mp.base_session_rate,
       mp.currency,
       mp.average_rating,
       mp.total_reviews_count,
       (
         SELECT MIN(s.start_time)
         FROM availability_slots s
         WHERE s.mentor_id = mp.id AND s.status = 'OPEN' AND s.start_time > NOW() + INTERVAL '2 hours'
       ) AS next_available_slot
     FROM mentor_profiles mp
     JOIN user_accounts u ON u.id = mp.user_id
     WHERE u.status = 'ACTIVE' AND u.is_mentor_enabled = TRUE ${tagClause}
     ORDER BY next_available_slot ASC NULLS LAST, mp.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  return { rows: listRes.rows, totalCount };
}

export async function findPublicMentorById(
  mentorId: string,
  db: Queryable = { query },
): Promise<PublicMentorRow | null> {
  const res = await db.query<PublicMentorRow>(
    `SELECT
       mp.id AS mentor_id,
       u.full_name,
       mp.headline,
       mp.biography,
       mp.expertise_tags,
       mp.base_session_rate,
       mp.currency,
       mp.average_rating,
       mp.total_reviews_count,
       NULL::timestamptz AS next_available_slot
     FROM mentor_profiles mp
     JOIN user_accounts u ON u.id = mp.user_id
     WHERE mp.id = $1 AND u.status = 'ACTIVE' AND u.is_mentor_enabled = TRUE`,
    [mentorId],
  );
  return res.rows[0] ?? null;
}

export async function findPublicOpenSlotsByMentorId(
  mentorId: string,
  db: Queryable = { query },
): Promise<PublicSlotRow[]> {
  const res = await db.query<PublicSlotRow>(
    `SELECT id, mentor_id, start_time, end_time, duration_minutes, status, session_rate, currency
     FROM availability_slots
     WHERE mentor_id = $1 AND status = 'OPEN' AND start_time > NOW() + INTERVAL '2 hours'
     ORDER BY start_time ASC`,
    [mentorId],
  );
  return res.rows;
}
