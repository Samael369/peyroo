import type { PoolClient } from 'pg';
import { query, Queryable } from '../../infrastructure/db/pool.js';

export type WalletTransactionType =
  | 'DEPOSIT'
  | 'SESSION_PAYMENT'
  | 'SESSION_PAYOUT'
  | 'CANCELLATION_REFUND'
  | 'WITHDRAWAL_REQUEST'
  | 'WITHDRAWAL_REFUND';

export type WithdrawalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface WalletTransactionRow {
  id: string;
  user_id: string;
  type: WalletTransactionType;
  amount: number;
  balance_after: number;
  description: string;
  reference_id: string | null;
  created_at: Date;
}

export interface WithdrawalRequestRow {
  id: string;
  user_id: string;
  amount: number;
  iban: string;
  account_holder_name: string;
  status: WithdrawalStatus;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: Date | null;
  created_at: Date;
  user_full_name?: string;
  user_email?: string;
}

export function serializeWalletTransaction(row: WalletTransactionRow) {
  return {
    id: row.id,
    type: row.type,
    amount: row.amount,
    balanceAfter: row.balance_after,
    description: row.description,
    referenceId: row.reference_id,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

export function serializeWithdrawalRequest(row: WithdrawalRequestRow) {
  return {
    id: row.id,
    userId: row.user_id,
    userFullName: row.user_full_name,
    userEmail: row.user_email,
    amount: row.amount,
    iban: row.iban,
    accountHolderName: row.account_holder_name,
    status: row.status,
    adminNote: row.admin_note,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at instanceof Date ? row.reviewed_at.toISOString() : row.reviewed_at,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

export async function insertWalletTransaction(
  input: {
    userId: string;
    type: WalletTransactionType;
    amount: number;
    balanceAfter: number;
    description: string;
    referenceId?: string | null;
  },
  db: Queryable = { query },
): Promise<WalletTransactionRow> {
  const res = await db.query<WalletTransactionRow>(
    `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, description, reference_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, user_id, type, amount, balance_after, description, reference_id, created_at`,
    [
      input.userId,
      input.type,
      input.amount,
      input.balanceAfter,
      input.description,
      input.referenceId ?? null,
    ],
  );
  return res.rows[0];
}

export async function listWalletTransactionsByUser(
  userId: string,
  limit = 50,
): Promise<WalletTransactionRow[]> {
  const res = await query<WalletTransactionRow>(
    `SELECT id, user_id, type, amount, balance_after, description, reference_id, created_at
     FROM wallet_transactions
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [userId, limit],
  );
  return res.rows;
}

export async function insertWithdrawalRequest(
  input: {
    userId: string;
    amount: number;
    iban: string;
    accountHolderName: string;
  },
  db: Queryable = { query },
): Promise<WithdrawalRequestRow> {
  const res = await db.query<WithdrawalRequestRow>(
    `INSERT INTO withdrawal_requests (user_id, amount, iban, account_holder_name)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id, amount, iban, account_holder_name, status, admin_note, reviewed_by, reviewed_at, created_at`,
    [input.userId, input.amount, input.iban, input.accountHolderName],
  );
  return res.rows[0];
}

export async function listWithdrawalsByUser(userId: string): Promise<WithdrawalRequestRow[]> {
  const res = await query<WithdrawalRequestRow>(
    `SELECT id, user_id, amount, iban, account_holder_name, status, admin_note, reviewed_by, reviewed_at, created_at
     FROM withdrawal_requests
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId],
  );
  return res.rows;
}

export async function listWithdrawalsForAdmin(
  status?: WithdrawalStatus,
): Promise<WithdrawalRequestRow[]> {
  const res = await query<WithdrawalRequestRow>(
    `SELECT w.id, w.user_id, u.full_name AS user_full_name, u.email AS user_email,
            w.amount, w.iban, w.account_holder_name, w.status, w.admin_note,
            w.reviewed_by, w.reviewed_at, w.created_at
     FROM withdrawal_requests w
     JOIN user_accounts u ON u.id = w.user_id
     WHERE ($1::varchar IS NULL OR w.status = $1)
     ORDER BY w.created_at DESC`,
    [status ?? null],
  );
  return res.rows;
}

export async function lockWithdrawalRequestById(
  id: string,
  client: PoolClient,
): Promise<WithdrawalRequestRow | null> {
  const res = await client.query<WithdrawalRequestRow>(
    `SELECT id, user_id, amount, iban, account_holder_name, status, admin_note, reviewed_by, reviewed_at, created_at
     FROM withdrawal_requests
     WHERE id = $1
     FOR UPDATE`,
    [id],
  );
  return res.rows[0] ?? null;
}

export async function updateWithdrawalStatus(
  input: {
    id: string;
    status: 'APPROVED' | 'REJECTED';
    adminNote?: string | null;
    reviewedBy: string;
  },
  client: PoolClient,
): Promise<WithdrawalRequestRow> {
  const res = await client.query<WithdrawalRequestRow>(
    `UPDATE withdrawal_requests
     SET status = $2, admin_note = $3, reviewed_by = $4, reviewed_at = NOW()
     WHERE id = $1
     RETURNING id, user_id, amount, iban, account_holder_name, status, admin_note, reviewed_by, reviewed_at, created_at`,
    [input.id, input.status, input.adminNote ?? null, input.reviewedBy],
  );
  return res.rows[0];
}
