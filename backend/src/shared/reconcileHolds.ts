import { query, Queryable } from './../infrastructure/db/pool.js';
import { releaseSlotHold } from './../infrastructure/redis/client.js';

interface ExpiredBookingRow {
  booking_id: string;
  slot_id: string;
}

/**
 * Transitions expired PENDING_PAYMENT bookings to EXPIRED and reopens their HELD slots.
 * Runs safely inside an optional existing DB client/transaction or on the default pool.
 */
export async function reconcileExpiredHolds(
  slotId?: string,
  db: Queryable = { query },
): Promise<number> {
  const params: unknown[] = [];
  const slotFilter = slotId ? 'AND b.slot_id = $1' : '';
  if (slotId) {
    params.push(slotId);
  }

  const expiredRes = await db.query<ExpiredBookingRow>(
    `UPDATE bookings b
     SET status = 'EXPIRED', updated_at = NOW()
     WHERE b.status = 'PENDING_PAYMENT'
       AND b.expires_at IS NOT NULL
       AND b.expires_at <= NOW()
       ${slotFilter}
     RETURNING b.id AS booking_id, b.slot_id`,
    params,
  );

  if (expiredRes.rows.length === 0) {
    return 0;
  }

  const slotIds = [...new Set(expiredRes.rows.map((r) => r.slot_id))];
  await db.query(
    `UPDATE availability_slots
     SET status = 'OPEN', updated_at = NOW()
     WHERE id = ANY($1::uuid[]) AND status = 'HELD'`,
    [slotIds],
  );

  await Promise.all(slotIds.map((id) => releaseSlotHold(id)));
  return expiredRes.rows.length;
}
