import { query, Queryable } from '../../infrastructure/db/pool.js';

export type MentorApplicationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface MentorApplicationRecord {
  id: string;
  user_id: string;
  tracking_code: string;
  status: MentorApplicationStatus;
  full_name: string;
  email: string;
  phone: string;
  province: string;
  city: string;
  motivations: string[];
  headline: string;
  experience_years: string;
  company_select: string;
  company_detail: string;
  linkedin_url: string;
  github_url: string;
  blog_url: string;
  biography: string;
  expertise_tags: string[];
  custom_topic: string;
  default_duration_minutes: number;
  base_session_rate: number;
  currency: string;
  default_meeting_url: string;
  weekly_sessions: number;
  offer_sprint: boolean;
  admin_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface UpsertApplicationInput {
  fullName: string;
  email: string;
  phone: string;
  province: string;
  city: string;
  motivations: string[];
  headline: string;
  experienceYears: string;
  companySelect: string;
  companyDetail: string;
  linkedinUrl: string;
  githubUrl: string;
  blogUrl: string;
  biography: string;
  expertiseTags: string[];
  customTopic: string;
  defaultDurationMinutes: number;
  baseSessionRate: number;
  currency: string;
  defaultMeetingUrl: string;
  weeklySessions: number;
  offerSprint: boolean;
}

export function serializeMentorApplication(row: MentorApplicationRecord) {
  return {
    id: row.id,
    userId: row.user_id,
    trackingCode: row.tracking_code,
    status: row.status,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    province: row.province,
    city: row.city,
    motivations: row.motivations,
    headline: row.headline,
    experienceYears: row.experience_years,
    companySelect: row.company_select,
    companyDetail: row.company_detail,
    linkedinUrl: row.linkedin_url,
    githubUrl: row.github_url,
    blogUrl: row.blog_url,
    biography: row.biography,
    expertiseTags: row.expertise_tags,
    customTopic: row.custom_topic,
    defaultDurationMinutes: row.default_duration_minutes,
    baseSessionRate: row.base_session_rate,
    currency: row.currency,
    defaultMeetingUrl: row.default_meeting_url,
    weeklySessions: row.weekly_sessions,
    offerSprint: row.offer_sprint,
    adminNotes: row.admin_notes,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at ? row.reviewed_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function findApplicationByUserId(
  userId: string,
  db: Queryable = { query },
): Promise<MentorApplicationRecord | null> {
  const res = await db.query<MentorApplicationRecord>(
    `SELECT * FROM mentor_applications WHERE user_id = $1`,
    [userId],
  );
  return res.rows[0] ?? null;
}

export async function findApplicationById(
  id: string,
  db: Queryable = { query },
  forUpdate = false,
): Promise<MentorApplicationRecord | null> {
  const suffix = forUpdate ? ' FOR UPDATE' : '';
  const res = await db.query<MentorApplicationRecord>(
    `SELECT * FROM mentor_applications WHERE id = $1${suffix}`,
    [id],
  );
  return res.rows[0] ?? null;
}

export async function upsertPendingApplication(
  userId: string,
  trackingCode: string,
  data: UpsertApplicationInput,
  db: Queryable = { query },
): Promise<MentorApplicationRecord> {
  const res = await db.query<MentorApplicationRecord>(
    `INSERT INTO mentor_applications (
       user_id, tracking_code, status,
       full_name, email, phone, province, city, motivations,
       headline, experience_years, company_select, company_detail,
       linkedin_url, github_url, blog_url, biography,
       expertise_tags, custom_topic, default_duration_minutes,
       base_session_rate, currency, default_meeting_url, weekly_sessions, offer_sprint
     )
     VALUES (
       $1, $2, 'PENDING',
       $3, $4, $5, $6, $7, $8,
       $9, $10, $11, $12,
       $13, $14, $15, $16,
       $17, $18, $19,
       $20, $21, $22, $23, $24
     )
     ON CONFLICT (user_id) DO UPDATE SET
       status = 'PENDING',
       full_name = EXCLUDED.full_name,
       email = EXCLUDED.email,
       phone = EXCLUDED.phone,
       province = EXCLUDED.province,
       city = EXCLUDED.city,
       motivations = EXCLUDED.motivations,
       headline = EXCLUDED.headline,
       experience_years = EXCLUDED.experience_years,
       company_select = EXCLUDED.company_select,
       company_detail = EXCLUDED.company_detail,
       linkedin_url = EXCLUDED.linkedin_url,
       github_url = EXCLUDED.github_url,
       blog_url = EXCLUDED.blog_url,
       biography = EXCLUDED.biography,
       expertise_tags = EXCLUDED.expertise_tags,
       custom_topic = EXCLUDED.custom_topic,
       default_duration_minutes = EXCLUDED.default_duration_minutes,
       base_session_rate = EXCLUDED.base_session_rate,
       currency = EXCLUDED.currency,
       default_meeting_url = EXCLUDED.default_meeting_url,
       weekly_sessions = EXCLUDED.weekly_sessions,
       offer_sprint = EXCLUDED.offer_sprint,
       admin_notes = NULL,
       reviewed_by = NULL,
       reviewed_at = NULL,
       updated_at = NOW()
     RETURNING *`,
    [
      userId,
      trackingCode,
      data.fullName,
      data.email,
      data.phone,
      data.province,
      data.city,
      data.motivations,
      data.headline,
      data.experienceYears,
      data.companySelect,
      data.companyDetail,
      data.linkedinUrl,
      data.githubUrl,
      data.blogUrl,
      data.biography,
      data.expertiseTags,
      data.customTopic,
      data.defaultDurationMinutes,
      data.baseSessionRate,
      data.currency,
      data.defaultMeetingUrl,
      data.weeklySessions,
      data.offerSprint,
    ],
  );
  return res.rows[0];
}

export async function listApplications(
  status?: MentorApplicationStatus,
  db: Queryable = { query },
): Promise<MentorApplicationRecord[]> {
  if (status) {
    const res = await db.query<MentorApplicationRecord>(
      `SELECT * FROM mentor_applications WHERE status = $1 ORDER BY created_at DESC`,
      [status],
    );
    return res.rows;
  }
  const res = await db.query<MentorApplicationRecord>(
    `SELECT * FROM mentor_applications
     ORDER BY CASE status WHEN 'PENDING' THEN 0 WHEN 'REJECTED' THEN 1 ELSE 2 END, created_at DESC`,
  );
  return res.rows;
}

export async function countApplicationsByStatus(
  db: Queryable = { query },
): Promise<{ pending: number; approved: number; rejected: number; total: number }> {
  const res = await db.query<{ status: MentorApplicationStatus; count: string }>(
    `SELECT status, COUNT(*)::text AS count FROM mentor_applications GROUP BY status`,
  );
  const counts = { pending: 0, approved: 0, rejected: 0, total: 0 };
  for (const row of res.rows) {
    const n = Number(row.count);
    counts.total += n;
    if (row.status === 'PENDING') counts.pending = n;
    else if (row.status === 'APPROVED') counts.approved = n;
    else if (row.status === 'REJECTED') counts.rejected = n;
  }
  return counts;
}

export async function updateApplicationReview(
  id: string,
  status: 'APPROVED' | 'REJECTED',
  reviewedBy: string,
  adminNotes: string | null,
  db: Queryable = { query },
): Promise<MentorApplicationRecord> {
  const res = await db.query<MentorApplicationRecord>(
    `UPDATE mentor_applications
     SET status = $2,
         reviewed_by = $3,
         reviewed_at = NOW(),
         admin_notes = $4,
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [id, status, reviewedBy, adminNotes],
  );
  return res.rows[0];
}

export async function upsertMentorProfileFromApplication(
  app: MentorApplicationRecord,
  db: Queryable = { query },
): Promise<void> {
  await db.query(
    `INSERT INTO mentor_profiles
       (user_id, headline, biography, expertise_tags, base_session_rate, currency, default_meeting_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (user_id) DO UPDATE SET
       headline = EXCLUDED.headline,
       biography = EXCLUDED.biography,
       expertise_tags = EXCLUDED.expertise_tags,
       base_session_rate = EXCLUDED.base_session_rate,
       currency = EXCLUDED.currency,
       default_meeting_url = EXCLUDED.default_meeting_url,
       updated_at = NOW()`,
    [
      app.user_id,
      app.headline,
      app.biography,
      app.expertise_tags,
      app.base_session_rate,
      app.currency,
      app.default_meeting_url,
    ],
  );
}
