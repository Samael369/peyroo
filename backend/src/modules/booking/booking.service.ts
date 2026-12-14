import { withTransaction } from '../../infrastructure/db/pool.js';
import {
  acquireSlotHold,
  releaseSlotHold,
  setSlotHoldValue,
} from '../../infrastructure/redis/client.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnprocessableError,
} from '../../shared/errors.js';
import { reconcileExpiredHolds } from '../../shared/reconcileHolds.js';
import { AuthenticatedUser } from '../../shared/types.js';
import { creditUserWallet } from '../identity/identity.repository.js';
import { notifyUser } from '../notification/notification.service.js';
import { insertWalletTransaction } from '../wallet/wallet.repository.js';
import {
  findAndLockDueConfirmedBookings,
  findBookingDetailById,
  findSessionPaymentByBookingId,
  findSessionsForUser,
  insertBooking,
  insertPaymentTransaction,
  insertSessionAgenda,
  lockBookingForCancel,
  lockSlotForBooking,
  markBookingCompleted,
  markSlotHeld,
  serializeBookingDetail,
  serializeBookingSummary,
  updateBookingAndSlotOnCancel,
} from './booking.repository.js';
import { calculatePricing, evaluateCancellation } from './domain/policies.js';

const HOLD_TTL_SECONDS = 15 * 60;
const MIN_NOTICE_MS = 2 * 60 * 60 * 1000;

export async function createBooking(
  userId: string,
  input: {
    slotId: string;
    agenda: {
      topicObjective: string;
      specificQuestions: string;
      portfolioRepoUrl: string | null;
    };
  },
) {
  await reconcileExpiredHolds(input.slotId);

  const acquired = await acquireSlotHold(input.slotId, 'pending', HOLD_TTL_SECONDS);
  if (!acquired) {
    throw new ConflictError(
      'SLOT_UNAVAILABLE',
      'این اسلات هم‌اکنون توسط کاربر دیگری در حال رزرو است؛ لطفاً زمان دیگری انتخاب کنید.',
    );
  }

  try {
    const expiresAt = new Date(Date.now() + HOLD_TTL_SECONDS * 1000);

    const created = await withTransaction(async (client) => {
      const slot = await lockSlotForBooking(input.slotId, client);
      if (!slot) {
        throw new NotFoundError('SLOT_NOT_FOUND', 'زمان انتخاب‌شده یافت نشد.');
      }

      if (slot.mentor_user_id === userId) {
        throw new ForbiddenError('SELF_BOOKING_FORBIDDEN', 'امکان رزرو اسلات‌های خودتان وجود ندارد.');
      }

      if (slot.status !== 'OPEN') {
        throw new ConflictError(
          'SLOT_UNAVAILABLE',
          'این اسلات دیگر آزاد نیست؛ لطفاً زمان دیگری را انتخاب کنید.',
        );
      }

      if (slot.start_time.getTime() - Date.now() < MIN_NOTICE_MS) {
        throw new UnprocessableError(
          'INSUFFICIENT_NOTICE',
          'رزرو جلسه باید حداقل ۲ ساعت پیش از زمان شروع انجام شود.',
          'slotId',
        );
      }

      const pricing = calculatePricing(slot.session_rate);

      await markSlotHeld(slot.id, client);
      const booking = await insertBooking(
        { slotId: slot.id, menteeId: userId, expiresAt },
        client,
      );
      await insertSessionAgenda(
        {
          bookingId: booking.id,
          topicObjective: input.agenda.topicObjective,
          specificQuestions: input.agenda.specificQuestions,
          portfolioRepoUrl: input.agenda.portfolioRepoUrl,
        },
        client,
      );
      await insertPaymentTransaction(
        {
          bookingId: booking.id,
          transactionType: 'SESSION_PAYMENT',
          status: 'PENDING',
          mentorFee: pricing.mentorFee,
          platformCommission: pricing.platformCommission,
          totalAmount: pricing.totalAmount,
          currency: slot.currency,
        },
        client,
      );

      return {
        bookingId: booking.id,
        status: booking.status,
        expiresAt: booking.expires_at.toISOString(),
        pricing: {
          ...pricing,
          currency: slot.currency,
        },
        paymentRedirectUrl: `/checkout?bookingId=${booking.id}`,
      };
    });

    await setSlotHoldValue(input.slotId, created.bookingId, HOLD_TTL_SECONDS);
    return created;
  } catch (err) {
    await releaseSlotHold(input.slotId);
    throw err;
  }
}

export async function settleCompletedSessions(): Promise<number> {
  return withTransaction(async (client) => {
    const dueRows = await findAndLockDueConfirmedBookings(client);
    for (const row of dueRows) {
      await markBookingCompleted(row.booking_id, client);
      const credited = await creditUserWallet(row.mentor_user_id, row.mentor_fee, client);
      if (credited) {
        await insertWalletTransaction(
          {
            userId: row.mentor_user_id,
            type: 'SESSION_PAYOUT',
            amount: row.mentor_fee,
            balanceAfter: credited.wallet_balance,
            description: 'تسویه خودکار درآمد جلسه منتورشیپ',
            referenceId: row.booking_id,
          },
          client,
        );
      }
      await Promise.all([
        notifyUser(
          {
            userId: row.mentor_user_id,
            type: 'SESSION_COMPLETED',
            title: 'تسویه خودکار جلسه انجام شد',
            body: `پس از پایان زمان جلسه، مبلغ ${row.mentor_fee.toLocaleString('fa-IR')} تومان به کیف پول شما واریز شد.`,
            linkUrl: '/dashboard',
          },
          client,
        ),
        notifyUser(
          {
            userId: row.mentee_id,
            type: 'REVIEW_REMINDER',
            title: 'جلسه به پایان رسید — لطفاً نظر خود را ثبت کنید',
            body: `جلسه مشاوره شما با ${row.mentor_full_name} به پایان رسید. لطفاً امتیاز و نظر خود را درباره این جلسه ثبت کنید.`,
            linkUrl: '/dashboard',
          },
          client,
        ),
      ]);
    }
    return dueRows.length;
  });
}

export async function getMySessions(userId: string, mode?: 'mentee' | 'mentor') {
  await reconcileExpiredHolds();
  await settleCompletedSessions();
  const rows = await findSessionsForUser(userId, mode);
  return { bookings: rows.map(serializeBookingSummary) };
}

export async function getBookingById(user: AuthenticatedUser, bookingId: string) {
  await reconcileExpiredHolds();
  await settleCompletedSessions();
  const row = await findBookingDetailById(bookingId);
  if (!row) {
    throw new NotFoundError('BOOKING_NOT_FOUND', 'رزرو مورد نظر یافت نشد.');
  }

  const isParticipant = row.mentee_id === user.id || row.mentor_user_id === user.id;
  if (!isParticipant && !user.isAdmin) {
    throw new ForbiddenError('OWNERSHIP_VIOLATION', 'شما مجاز به مشاهده جزئیات این رزرو نیستید.');
  }

  return { booking: serializeBookingDetail(row) };
}

export async function cancelBooking(userId: string, bookingId: string) {
  await reconcileExpiredHolds();

  const outcome = await withTransaction(async (client) => {
    const row = await lockBookingForCancel(bookingId, client);
    if (!row) {
      throw new NotFoundError('BOOKING_NOT_FOUND', 'رزرو مورد نظر یافت نشد.');
    }

    let actorRole: 'MENTEE' | 'MENTOR';
    if (row.mentee_id === userId) {
      actorRole = 'MENTEE';
    } else if (row.mentor_user_id === userId) {
      actorRole = 'MENTOR';
    } else {
      throw new ForbiddenError('OWNERSHIP_VIOLATION', 'فقط شرکت‌کنندگان در جلسه امکان لغو آن را دارند.');
    }

    const decision = evaluateCancellation({
      status: row.status,
      slotStartTime: row.start_time,
      actorRole,
    });

    await updateBookingAndSlotOnCancel(
      {
        bookingId: row.id,
        slotId: row.slot_id,
        nextBookingStatus: decision.nextBookingStatus,
        nextSlotStatus: decision.nextSlotStatus,
        markPendingPaymentFailed: decision.markPendingPaymentFailed,
      },
      client,
    );

    if (decision.refundIssued) {
      const payment = await findSessionPaymentByBookingId(row.id, client);
      if (payment && payment.status === 'COMPLETED') {
        await insertPaymentTransaction(
          {
            bookingId: row.id,
            parentTransactionId: payment.id,
            transactionType: 'CANCELLATION_REFUND',
            status: 'REFUNDED',
            mentorFee: payment.mentor_fee,
            platformCommission: payment.platform_commission,
            totalAmount: payment.total_amount,
            currency: payment.currency,
          },
          client,
        );
        const refundedUser = await creditUserWallet(row.mentee_id, payment.total_amount, client);
        if (refundedUser) {
          await insertWalletTransaction(
            {
              userId: row.mentee_id,
              type: 'CANCELLATION_REFUND',
              amount: payment.total_amount,
              balanceAfter: refundedUser.wallet_balance,
              description: 'بازگشت وجه بابت لغو جلسه منتورشیپ',
              referenceId: row.id,
            },
            client,
          );
        }
      }
    }

    return {
      slotId: row.slot_id,
      status: decision.nextBookingStatus,
      refundIssued: decision.refundIssued,
      wasConfirmed: row.status === 'CONFIRMED',
    };
  });

  await releaseSlotHold(outcome.slotId);

  if (outcome.wasConfirmed) {
    const detail = await findBookingDetailById(bookingId);
    if (detail) {
      if (detail.mentee_id === userId) {
        await notifyUser({
          userId: detail.mentor_user_id,
          type: 'BOOKING_CANCELLED',
          title: 'لغو جلسه توسط منتی',
          body: `جلسه مشاوره با ${detail.mentee_full_name} لغو گردید.`,
          linkUrl: '/dashboard',
        });
      } else {
        await notifyUser({
          userId: detail.mentee_id,
          type: 'BOOKING_CANCELLED',
          title: 'لغو جلسه توسط منتور',
          body: outcome.refundIssued
            ? `جلسه مشاوره با ${detail.mentor_full_name} توسط منتور لغو شد و مبلغ جلسه به کیف پول شما بازگشت.`
            : `جلسه مشاوره با ${detail.mentor_full_name} توسط منتور لغو شد.`,
          linkUrl: '/dashboard',
        });
      }
    }
  }

  return {
    status: outcome.status,
    refundIssued: outcome.refundIssued,
  };
}

export async function completeBooking(userId: string, bookingId: string) {
  await reconcileExpiredHolds();

  const result = await withTransaction(async (client) => {
    const row = await lockBookingForCancel(bookingId, client);
    if (!row) {
      throw new NotFoundError('BOOKING_NOT_FOUND', 'رزرو مورد نظر یافت نشد.');
    }

    if (row.mentor_user_id !== userId) {
      throw new ForbiddenError(
        'OWNERSHIP_VIOLATION',
        'فقط منتور جلسه می‌تواند وضعیت آن را به تکمیل‌شده تغییر دهد.',
      );
    }

    if (row.status !== 'CONFIRMED') {
      throw new ConflictError(
        'INVALID_STATUS_TRANSITION',
        'امکان تکمیل جلسه در وضعیت فعلی وجود ندارد.',
      );
    }

    await markBookingCompleted(row.id, client);

    const payment = await findSessionPaymentByBookingId(row.id, client);
    let creditedUser = null;
    if (payment && payment.status === 'COMPLETED') {
      creditedUser = await creditUserWallet(row.mentor_user_id, payment.mentor_fee, client);
      if (creditedUser) {
        await insertWalletTransaction(
          {
            userId: row.mentor_user_id,
            type: 'SESSION_PAYOUT',
            amount: payment.mentor_fee,
            balanceAfter: creditedUser.wallet_balance,
            description: 'تسویه درآمد تکمیل جلسه منتورشیپ',
            referenceId: row.id,
          },
          client,
        );
      }
    }

    return {
      status: 'COMPLETED' as const,
      mentorPayout: payment?.mentor_fee ?? 0,
      walletBalance: creditedUser?.wallet_balance ?? null,
    };
  });

  const detail = await findBookingDetailById(bookingId);
  if (detail) {
    await Promise.all([
      notifyUser({
        userId: detail.mentor_user_id,
        type: 'SESSION_COMPLETED',
        title: 'تسویه درآمد جلسه انجام شد',
        body: `جلسه با ${detail.mentee_full_name} تکمیل شد و مبلغ ${result.mentorPayout.toLocaleString('fa-IR')} تومان به کیف پول شما واریز گردید.`,
        linkUrl: '/dashboard',
      }),
      notifyUser({
        userId: detail.mentee_id,
        type: 'REVIEW_REMINDER',
        title: 'جلسه به پایان رسید — لطفاً نظر خود را ثبت کنید',
        body: `جلسه مشاوره شما با ${detail.mentor_full_name} به پایان رسید. لطفاً امتیاز و نظر خود را درباره این جلسه ثبت کنید.`,
        linkUrl: '/dashboard',
      }),
    ]);
  }

  return result;
}
