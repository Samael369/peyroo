import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { withTransaction } from '../../infrastructure/db/pool.js';
import { getSlotHoldTtl, releaseSlotHold } from '../../infrastructure/redis/client.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  UnprocessableError,
} from '../../shared/errors.js';
import { reconcileExpiredHolds } from '../../shared/reconcileHolds.js';
import { findBookingDetailById } from '../booking/booking.repository.js';
import { debitUserWallet, findUserById } from '../identity/identity.repository.js';
import { notifyUser } from '../notification/notification.service.js';
import { insertWalletTransaction } from '../wallet/wallet.repository.js';
import {
  confirmBookingAndSlot,
  expireBookingAndReopenSlot,
  failBookingAndReopenSlot,
  findInitialPaymentTx,
  findPaymentByIdempotencyOrRef,
  insertRefundTransaction,
  lockBookingForPayment,
  markPaymentFinalized,
  serializeTransaction,
} from './payment.repository.js';

async function notifyBookingConfirmed(bookingId: string): Promise<void> {
  const detail = await findBookingDetailById(bookingId);
  if (!detail) return;
  const slotLabel = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Tehran',
  }).format(detail.start_time);

  await Promise.all([
    notifyUser({
      userId: detail.mentor_user_id,
      type: 'BOOKING_CONFIRMED',
      title: 'رزرو جدید ثبت شد — لینک جلسه را اضافه کنید',
      body: `اسلات ${slotLabel} توسط ${detail.mentee_full_name} رزرو شد. لطفاً لینک میت (اتاق جلسه) خود را به اسلات مورد نظر اضافه کنید.`,
      linkUrl: '/dashboard',
    }),
    notifyUser({
      userId: detail.mentee_id,
      type: 'BOOKING_CONFIRMED',
      title: 'جلسه شما قطعی شد',
      body: `رزرو جلسه ${slotLabel} با ${detail.mentor_full_name} با موفقیت تایید شد.`,
      linkUrl: '/dashboard',
    }),
  ]);
}

export function signWebhookPayload(rawPayload: string | Buffer): string {
  return crypto
    .createHmac('sha256', env.WEBHOOK_SIGNING_SECRET)
    .update(rawPayload)
    .digest('hex');
}

export function verifyWebhookSignature(rawBody: Buffer | undefined, signatureHeader: string | undefined): boolean {
  if (!rawBody || !signatureHeader) {
    return false;
  }
  const expectedHex = signWebhookPayload(rawBody);
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const providedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export interface PaymentCallbackPayload {
  bookingId: string;
  externalTxRef: string;
  idempotencyKey: string;
  status: 'SUCCESS' | 'FAILED';
  amountPaid: number;
  timestamp: string;
}

export async function processPaymentCallback(
  rawBody: Buffer | undefined,
  signatureHeader: string | undefined,
  payload: PaymentCallbackPayload,
) {
  if (!verifyWebhookSignature(rawBody, signatureHeader)) {
    throw new UnauthorizedError('INVALID_WEBHOOK_SIGNATURE', 'امضای دیجیتال درگاه پرداخت نامعتبر است.');
  }

  const existing = await findPaymentByIdempotencyOrRef(payload.idempotencyKey, payload.externalTxRef);
  if (existing) {
    return {
      bookingId: existing.booking_id,
      bookingStatus: existing.booking_status ?? 'CONFIRMED',
      idempotentReplay: true,
      transaction: serializeTransaction(existing),
    };
  }

  const outcome = await withTransaction(async (client) => {
    const booking = await lockBookingForPayment(payload.bookingId, client);
    if (!booking) {
      throw new NotFoundError('BOOKING_NOT_FOUND', 'رزرو مورد نظر یافت نشد.');
    }

    const paymentTx = await findInitialPaymentTx(booking.id, client);
    if (!paymentTx) {
      throw new NotFoundError('PAYMENT_RECORD_NOT_FOUND', 'سند پرداخت اولیه برای این رزرو یافت نشد.');
    }

    if (payload.status === 'FAILED') {
      if (booking.status === 'PENDING_PAYMENT') {
        await failBookingAndReopenSlot(booking.id, booking.slot_id, client);
      }
      const updatedTx = await markPaymentFinalized(
        {
          txId: paymentTx.id,
          status: 'FAILED',
          externalTxRef: payload.externalTxRef,
          idempotencyKey: payload.idempotencyKey,
        },
        client,
      );
      return {
        expiredRefunded: false,
        slotId: booking.slot_id,
        bookingId: booking.id,
        bookingStatus: booking.status === 'PENDING_PAYMENT' ? 'PAYMENT_FAILED' : booking.status,
        transaction: serializeTransaction(updatedTx),
      };
    }

    // payload.status === 'SUCCESS'
    if (payload.amountPaid !== paymentTx.total_amount) {
      throw new BadRequestError('AMOUNT_MISMATCH', 'مبلغ پرداختی با مبلغ کل رزرو مطابقت ندارد.', 'amountPaid');
    }

    const isExpired =
      booking.status === 'EXPIRED' ||
      (booking.status === 'PENDING_PAYMENT' &&
        (!booking.expires_at || booking.expires_at.getTime() <= Date.now()));

    if (isExpired) {
      // Policy Option A: Captured payment is recorded as COMPLETED and an immediate linked refund is created
      await expireBookingAndReopenSlot(booking.id, booking.slot_id, client);
      const capturedTx = await markPaymentFinalized(
        {
          txId: paymentTx.id,
          status: 'COMPLETED',
          externalTxRef: payload.externalTxRef,
          idempotencyKey: payload.idempotencyKey,
        },
        client,
      );
      await insertRefundTransaction(capturedTx, client);
      return {
        expiredRefunded: true,
        slotId: booking.slot_id,
        bookingId: booking.id,
        bookingStatus: 'EXPIRED',
        transaction: serializeTransaction(capturedTx),
      };
    }

    if (booking.status !== 'PENDING_PAYMENT') {
      throw new ConflictError(
        'BOOKING_ALREADY_PROCESSED',
        'این رزرو پیش‌تر پردازش شده و امکان پرداخت مجدد وجود ندارد.',
      );
    }

    await confirmBookingAndSlot(booking.id, booking.slot_id, client);
    const completedTx = await markPaymentFinalized(
      {
        txId: paymentTx.id,
        status: 'COMPLETED',
        externalTxRef: payload.externalTxRef,
        idempotencyKey: payload.idempotencyKey,
      },
      client,
    );

    return {
      expiredRefunded: false,
      slotId: booking.slot_id,
      bookingId: booking.id,
      bookingStatus: 'CONFIRMED',
      transaction: serializeTransaction(completedTx),
    };
  });

  await releaseSlotHold(outcome.slotId);

  if (outcome.expiredRefunded) {
    throw new BadRequestError(
      'RESERVATION_EXPIRED_REFUNDED',
      'مهلت پرداخت رزرو پیش از تایید به پایان رسید؛ وجه پرداختی به‌صورت خودکار بازگشت داده شد.',
    );
  }

  if (outcome.bookingStatus === 'CONFIRMED') {
    await notifyBookingConfirmed(outcome.bookingId);
  }

  return {
    bookingId: outcome.bookingId,
    bookingStatus: outcome.bookingStatus,
    idempotentReplay: false,
    transaction: outcome.transaction,
  };
}

export async function getMockCheckoutSummary(userId: string, bookingId: string) {
  await reconcileExpiredHolds();
  const detail = await findBookingDetailById(bookingId);
  if (!detail) {
    throw new NotFoundError('BOOKING_NOT_FOUND', 'رزرو مورد نظر یافت نشد.');
  }
  if (detail.mentee_id !== userId) {
    throw new ForbiddenError('OWNERSHIP_VIOLATION', 'فقط منتی ثبت‌کننده رزرو امکان دسترسی به صفحه پرداخت را دارد.');
  }

  const [user, redisTtlSeconds] = await Promise.all([
    findUserById(userId),
    getSlotHoldTtl(detail.slot_id),
  ]);
  return {
    bookingId: detail.id,
    status: detail.status,
    mentorFullName: detail.mentor_full_name,
    mentorHeadline: detail.mentor_headline,
    startTime: detail.start_time.toISOString(),
    endTime: detail.end_time.toISOString(),
    durationMinutes: detail.duration_minutes,
    walletBalance: user?.wallet_balance ?? 0,
    pricing: {
      mentorFee: detail.mentor_fee,
      platformCommission: detail.platform_commission,
      totalAmount: detail.total_amount,
      currency: detail.currency,
    },
    expiresAt: detail.expires_at ? detail.expires_at.toISOString() : null,
    redisTtlSeconds,
  };
}

export async function payBookingWithWallet(userId: string, bookingId: string) {
  await reconcileExpiredHolds();

  const outcome = await withTransaction(async (client) => {
    const booking = await lockBookingForPayment(bookingId, client);
    if (!booking) {
      throw new NotFoundError('BOOKING_NOT_FOUND', 'رزرو مورد نظر یافت نشد.');
    }

    if (booking.mentee_id !== userId) {
      throw new ForbiddenError('OWNERSHIP_VIOLATION', 'فقط منتی ثبت‌کننده رزرو می‌تواند پرداخت را انجام دهد.');
    }

    const isExpired =
      booking.status === 'EXPIRED' ||
      (booking.status === 'PENDING_PAYMENT' &&
        (!booking.expires_at || booking.expires_at.getTime() <= Date.now()));

    if (isExpired) {
      await expireBookingAndReopenSlot(booking.id, booking.slot_id, client);
      return { expired: true as const, slotId: booking.slot_id };
    }

    if (booking.status !== 'PENDING_PAYMENT') {
      throw new ConflictError(
        'BOOKING_ALREADY_PROCESSED',
        'این رزرو پیش‌تر پردازش شده و امکان پرداخت مجدد وجود ندارد.',
      );
    }

    const paymentTx = await findInitialPaymentTx(booking.id, client);
    if (!paymentTx) {
      throw new NotFoundError('PAYMENT_RECORD_NOT_FOUND', 'سند پرداخت اولیه برای این رزرو یافت نشد.');
    }

    const debitedUser = await debitUserWallet(userId, paymentTx.total_amount, client);
    if (!debitedUser) {
      throw new UnprocessableError(
        'INSUFFICIENT_WALLET_BALANCE',
        'موجودی کیف پول برای پرداخت این جلسه کافی نیست. لطفاً ابتدا کیف پول خود را شارژ کنید.',
      );
    }

    await confirmBookingAndSlot(booking.id, booking.slot_id, client);
    const completedTx = await markPaymentFinalized(
      {
        txId: paymentTx.id,
        status: 'COMPLETED',
        externalTxRef: `WALLET-TX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        idempotencyKey: `WALLET-${booking.id}`,
      },
      client,
    );

    await insertWalletTransaction(
      {
        userId,
        type: 'SESSION_PAYMENT',
        amount: -paymentTx.total_amount,
        balanceAfter: debitedUser.wallet_balance,
        description: 'پرداخت هزینه رزرو جلسه منتورشیپ از کیف پول',
        referenceId: booking.id,
      },
      client,
    );

    return {
      expired: false as const,
      slotId: booking.slot_id,
      bookingId: booking.id,
      bookingStatus: 'CONFIRMED' as const,
      walletBalance: debitedUser.wallet_balance,
      transaction: serializeTransaction(completedTx),
    };
  });

  await releaseSlotHold(outcome.slotId);

  if (outcome.expired) {
    throw new BadRequestError(
      'RESERVATION_EXPIRED',
      'مهلت ۱۵ دقیقه‌ای پرداخت این رزرو به پایان رسیده است.',
    );
  }

  await notifyBookingConfirmed(outcome.bookingId);

  return {
    bookingId: outcome.bookingId,
    bookingStatus: outcome.bookingStatus,
    walletBalance: outcome.walletBalance,
    transaction: outcome.transaction,
  };
}

export async function simulateGatewayPayment(
  userId: string,
  bookingId: string,
  outcome: 'SUCCESS' | 'FAILED',
) {
  const detail = await findBookingDetailById(bookingId);
  if (!detail) {
    throw new NotFoundError('BOOKING_NOT_FOUND', 'Booking not found.');
  }
  if (detail.mentee_id !== userId) {
    throw new ForbiddenError('OWNERSHIP_VIOLATION', 'Only the booking mentee can simulate payment.');
  }

  const nonce = crypto.randomBytes(4).toString('hex').toUpperCase();
  const payload: PaymentCallbackPayload = {
    bookingId,
    externalTxRef: `MOCK-TX-${nonce}`,
    idempotencyKey: `IDEMP-${bookingId}-${nonce}`,
    status: outcome,
    amountPaid: detail.total_amount,
    timestamp: new Date().toISOString(),
  };

  const rawBody = Buffer.from(JSON.stringify(payload), 'utf8');
  const signature = signWebhookPayload(rawBody);
  return processPaymentCallback(rawBody, signature, payload);
}
