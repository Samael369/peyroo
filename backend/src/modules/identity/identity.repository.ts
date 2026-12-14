import { query, Queryable } from '../../infrastructure/db/pool.js';
import { UserStatus } from '../../shared/types.js';

export interface UserAccountRecord {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  status: UserStatus;
  is_mentee_enabled: boolean;
  is_mentor_enabled: boolean;
  is_admin: boolean;
  wallet_balance: number;
  email_verified: boolean;
  created_at: Date;
  updated_at: Date;
}

const USER_COLUMNS = `id, email, password_hash, full_name, status, is_mentee_enabled, is_mentor_enabled, is_admin, wallet_balance, email_verified, created_at, updated_at`;

export async function findUserByEmail(email: string, db: Queryable = { query }): Promise<UserAccountRecord | null> {
  const res = await db.query<UserAccountRecord>(
    `SELECT ${USER_COLUMNS}
     FROM user_accounts
     WHERE LOWER(email) = LOWER($1)`,
    [email],
  );
  return res.rows[0] ?? null;
}

export async function findUserById(id: string, db: Queryable = { query }): Promise<UserAccountRecord | null> {
  const res = await db.query<UserAccountRecord>(
    `SELECT ${USER_COLUMNS}
     FROM user_accounts
     WHERE id = $1`,
    [id],
  );
  return res.rows[0] ?? null;
}

export async function createUser(
  data: { email: string; passwordHash: string; fullName: string },
  db: Queryable = { query },
): Promise<UserAccountRecord> {
  const res = await db.query<UserAccountRecord>(
    `INSERT INTO user_accounts (email, password_hash, full_name)
     VALUES ($1, $2, $3)
     RETURNING ${USER_COLUMNS}`,
    [data.email.toLowerCase(), data.passwordHash, data.fullName],
  );
  return res.rows[0];
}

export async function listUsersForAdmin(
  searchQuery?: string,
  db: Queryable = { query },
): Promise<UserAccountRecord[]> {
  const q = searchQuery?.trim();
  if (q) {
    const pattern = `%${q.toLowerCase()}%`;
    const res = await db.query<UserAccountRecord>(
      `SELECT ${USER_COLUMNS}
       FROM user_accounts
       WHERE LOWER(email) LIKE $1 OR LOWER(full_name) LIKE $1
       ORDER BY is_admin DESC, created_at DESC`,
      [pattern],
    );
    return res.rows;
  }

  const res = await db.query<UserAccountRecord>(
    `SELECT ${USER_COLUMNS}
     FROM user_accounts
     ORDER BY is_admin DESC, created_at DESC`,
  );
  return res.rows;
}

export async function countAdminUsers(db: Queryable = { query }): Promise<number> {
  const res = await db.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM user_accounts WHERE is_admin = TRUE`,
  );
  return Number(res.rows[0]?.count ?? 0);
}

export async function updateUserAdminFlag(
  userId: string,
  isAdmin: boolean,
  db: Queryable = { query },
): Promise<UserAccountRecord | null> {
  const res = await db.query<UserAccountRecord>(
    `UPDATE user_accounts
     SET is_admin = $2, updated_at = NOW()
     WHERE id = $1
     RETURNING ${USER_COLUMNS}`,
    [userId, isAdmin],
  );
  return res.rows[0] ?? null;
}

export async function creditUserWallet(
  userId: string,
  amount: number,
  db: Queryable = { query },
): Promise<UserAccountRecord | null> {
  const res = await db.query<UserAccountRecord>(
    `UPDATE user_accounts
     SET wallet_balance = wallet_balance + $2, updated_at = NOW()
     WHERE id = $1
     RETURNING ${USER_COLUMNS}`,
    [userId, amount],
  );
  return res.rows[0] ?? null;
}

export async function debitUserWallet(
  userId: string,
  amount: number,
  db: Queryable = { query },
): Promise<UserAccountRecord | null> {
  const res = await db.query<UserAccountRecord>(
    `UPDATE user_accounts
     SET wallet_balance = wallet_balance - $2, updated_at = NOW()
     WHERE id = $1 AND wallet_balance >= $2
     RETURNING ${USER_COLUMNS}`,
    [userId, amount],
  );
  return res.rows[0] ?? null;
}

export async function updateUserProfile(
  userId: string,
  fullName: string,
  db: Queryable = { query },
): Promise<UserAccountRecord | null> {
  const res = await db.query<UserAccountRecord>(
    `UPDATE user_accounts
     SET full_name = $2, updated_at = NOW()
     WHERE id = $1
     RETURNING ${USER_COLUMNS}`,
    [userId, fullName],
  );
  return res.rows[0] ?? null;
}

export async function updateUserPasswordHash(
  userId: string,
  passwordHash: string,
  db: Queryable = { query },
): Promise<void> {
  await db.query(
    `UPDATE user_accounts
     SET password_hash = $2, updated_at = NOW()
     WHERE id = $1`,
    [userId, passwordHash],
  );
}

export async function markUserEmailVerified(
  userId: string,
  db: Queryable = { query },
): Promise<UserAccountRecord | null> {
  const res = await db.query<UserAccountRecord>(
    `UPDATE user_accounts
     SET email_verified = TRUE, updated_at = NOW()
     WHERE id = $1
     RETURNING ${USER_COLUMNS}`,
    [userId],
  );
  return res.rows[0] ?? null;
}

export async function updateUserAccountStatus(
  userId: string,
  status: UserStatus,
  db: Queryable = { query },
): Promise<UserAccountRecord | null> {
  const res = await db.query<UserAccountRecord>(
    `UPDATE user_accounts
     SET status = $2, updated_at = NOW()
     WHERE id = $1
     RETURNING ${USER_COLUMNS}`,
    [userId, status],
  );
  return res.rows[0] ?? null;
}

export async function getAdminPlatformAnalytics() {
  const [usersRes, mentorsRes, appsRes, bookingsRes, financialsRes, withdrawalsRes, reviewsRes] =
    await Promise.all([
      query<{ total_users: number; active_users: number; suspended_users: number }>(
        `SELECT COUNT(*)::int AS total_users,
                COUNT(*) FILTER (WHERE status = 'ACTIVE')::int AS active_users,
                COUNT(*) FILTER (WHERE status = 'SUSPENDED')::int AS suspended_users
         FROM user_accounts`,
      ),
      query<{ active_mentors: number }>(
        `SELECT COUNT(*)::int AS active_mentors FROM mentor_profiles`,
      ),
      query<{ pending_applications: number }>(
        `SELECT COUNT(*)::int AS pending_applications FROM mentor_applications WHERE status = 'PENDING'`,
      ),
      query<{
        confirmed_bookings: number;
        completed_bookings: number;
        cancelled_bookings: number;
      }>(
        `SELECT COUNT(*) FILTER (WHERE status = 'CONFIRMED')::int AS confirmed_bookings,
                COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_bookings,
                COUNT(*) FILTER (WHERE status IN ('CANCELLED_REFUNDED', 'CANCELLED_NO_REFUND', 'CANCELLED_BY_MENTOR'))::int AS cancelled_bookings
         FROM bookings`,
      ),
      query<{
        gross_volume: string;
        platform_revenue: string;
        mentor_payouts: string;
      }>(
        `SELECT COALESCE(SUM(total_amount), 0)::text AS gross_volume,
                COALESCE(SUM(platform_commission), 0)::text AS platform_revenue,
                COALESCE(SUM(mentor_fee), 0)::text AS mentor_payouts
         FROM payment_transactions
         WHERE transaction_type = 'SESSION_PAYMENT' AND status = 'COMPLETED'`,
      ),
      query<{ pending_withdrawals_count: number; pending_withdrawals_amount: string }>(
        `SELECT COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending_withdrawals_count,
                COALESCE(SUM(amount) FILTER (WHERE status = 'PENDING'), 0)::text AS pending_withdrawals_amount
         FROM withdrawal_requests`,
      ),
      query<{ total_reviews: number; average_rating: string }>(
        `SELECT COUNT(*)::int AS total_reviews,
                COALESCE(ROUND(AVG(star_rating)::numeric, 2), 0)::text AS average_rating
         FROM reviews`,
      ),
    ]);

  return {
    users: {
      total: usersRes.rows[0]?.total_users ?? 0,
      active: usersRes.rows[0]?.active_users ?? 0,
      suspended: usersRes.rows[0]?.suspended_users ?? 0,
      mentors: mentorsRes.rows[0]?.active_mentors ?? 0,
      pendingMentorApplications: appsRes.rows[0]?.pending_applications ?? 0,
    },
    bookings: {
      confirmed: bookingsRes.rows[0]?.confirmed_bookings ?? 0,
      completed: bookingsRes.rows[0]?.completed_bookings ?? 0,
      cancelled: bookingsRes.rows[0]?.cancelled_bookings ?? 0,
    },
    financials: {
      grossSessionVolume: Number(financialsRes.rows[0]?.gross_volume ?? 0),
      platformRevenue: Number(financialsRes.rows[0]?.platform_revenue ?? 0),
      mentorNetVolume: Number(financialsRes.rows[0]?.mentor_payouts ?? 0),
      pendingWithdrawalsCount: withdrawalsRes.rows[0]?.pending_withdrawals_count ?? 0,
      pendingWithdrawalsAmount: Number(withdrawalsRes.rows[0]?.pending_withdrawals_amount ?? 0),
    },
    reviews: {
      total: reviewsRes.rows[0]?.total_reviews ?? 0,
      averageRating: Number(reviewsRes.rows[0]?.average_rating ?? 0),
    },
  };
}
