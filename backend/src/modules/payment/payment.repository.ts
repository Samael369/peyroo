import { query, Queryable } from '../../infrastructure/db/pool.js';
import { BookingStatus, TransactionStatus, TransactionType } from '../../shared/types.js';

export interface PaymentTxRow {
  id: string;
  booking_id: string;
  parent_transaction_id: string | null;
  external_tx_ref: string | null;
  idempotency_key: string | null;
  transaction_type: TransactionType;
  status: TransactionStatus;
  mentor_fee: number;
  platform_commission: number;
  total_amount: number;
  currency: string;
  created_at: Date;
  updated_at: Date;
  booking_status?: BookingStatus;
}

export interface LockedBookingForPayment {
  id: string;
  slot_id: string;
  mentee_id: string;
  status: BookingStatus;
  expires_at: Date | null;
}

export function serializeTransaction(row: PaymentTxRow) {
  return {
    id: row.id,
    bookingId: row.booking_id,
    parentTransactionId: row.parent_transaction_id,
    externalTxRef: row.external_tx_ref,
    idempotencyKey: row.idempotency_key,
    transactionType: row.transaction_type,
    status: row.status,
    mentorFee: row.mentor_fee,
    platformCommission: row.platform_commission,
    totalAmount: row.total_amount,
    currency: row.currency,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function findPaymentByIdempotencyOrRef(
  idempotencyKey: string,
  externalTxRef: string,
  db: Queryable = { query },
): Promise<PaymentTxRow | null> {
  const res = await db.query<PaymentTxRow>(
    `SELECT pt.*, b.status AS booking_status
     FROM payment_transactions pt
     JOIN bookings b ON b.id = pt.booking_id
     WHERE pt.idempotency_key = $1 OR pt.external_tx_ref = $2
     LIMIT 1`,
    [idempotencyKey, externalTxRef],
  );
  return res.rows[0] ?? null;
}

export async function lockBookingForPayment(
  bookingId: string,
  db: Queryable,
): Promise<LockedBookingForPayment | null> {
  const res = await db.query<LockedBookingForPayment>(
    `SELECT id, slot_id, mentee_id, status, expires_at
     FROM bookings
     WHERE id = $1
     FOR UPDATE`,
    [bookingId],
  );
  return res.rows[0] ?? null;
}

export async function findInitialPaymentTx(
  bookingId: string,
  db: Queryable,
): Promise<PaymentTxRow | null> {
  const res = await db.query<PaymentTxRow>(
    `SELECT * FROM payment_transactions
     WHERE booking_id = $1 AND transaction_type = 'SESSION_PAYMENT'
     LIMIT 1`,
    [bookingId],
  );
  return res.rows[0] ?? null;
}

export async function markPaymentFinalized(
  params: {
    txId: string;
    status: TransactionStatus;
    externalTxRef: string;
    idempotencyKey: string;
  },
  db: Queryable,
): Promise<PaymentTxRow> {
  const res = await db.query<PaymentTxRow>(
    `UPDATE payment_transactions
     SET status = $1, external_tx_ref = $2, idempotency_key = $3, updated_at = NOW()
     WHERE id = $4
     RETURNING *`,
    [params.status, params.externalTxRef, params.idempotencyKey, params.txId],
  );
  return res.rows[0];
}

export async function confirmBookingAndSlot(
  bookingId: string,
  slotId: string,
  db: Queryable,
): Promise<void> {
  await db.query(
    `UPDATE bookings SET status = 'CONFIRMED', confirmed_at = NOW(), updated_at = NOW() WHERE id = $1`,
    [bookingId],
  );
  await db.query(
    `UPDATE availability_slots SET status = 'BOOKED', updated_at = NOW() WHERE id = $1`,
    [slotId],
  );
}

export async function failBookingAndReopenSlot(
  bookingId: string,
  slotId: string,
  db: Queryable,
): Promise<void> {
  await db.query(
    `UPDATE bookings SET status = 'PAYMENT_FAILED', updated_at = NOW() WHERE id = $1`,
    [bookingId],
  );
  await db.query(
    `UPDATE availability_slots SET status = 'OPEN', updated_at = NOW() WHERE id = $1 AND status = 'HELD'`,
    [slotId],
  );
}

export async function expireBookingAndReopenSlot(
  bookingId: string,
  slotId: string,
  db: Queryable,
): Promise<void> {
  await db.query(
    `UPDATE bookings SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1`,
    [bookingId],
  );
  await db.query(
    `UPDATE availability_slots SET status = 'OPEN', updated_at = NOW() WHERE id = $1 AND status = 'HELD'`,
    [slotId],
  );
}

export async function insertRefundTransaction(
  parent: PaymentTxRow,
  db: Queryable,
): Promise<PaymentTxRow> {
  const res = await db.query<PaymentTxRow>(
    `INSERT INTO payment_transactions
       (booking_id, parent_transaction_id, transaction_type, status, mentor_fee, platform_commission, total_amount, currency)
     VALUES ($1, $2, 'CANCELLATION_REFUND', 'REFUNDED', $3, $4, $5, $6)
     RETURNING *`,
    [
      parent.booking_id,
      parent.id,
      parent.mentor_fee,
      parent.platform_commission,
      parent.total_amount,
      parent.currency,
    ],
  );
  return res.rows[0];
}
