import { ConflictError } from '../../../shared/errors.js';
import { BookingStatus, SlotStatus } from '../../../shared/types.js';

export interface PricingBreakdown {
  mentorFee: number;
  platformCommission: number;
  totalAmount: number;
}

export function calculatePricing(sessionRate: number): PricingBreakdown {
  if (sessionRate < 0 || !Number.isInteger(sessionRate)) {
    throw new Error('mentorFee must be a non-negative integer.');
  }
  const platformCommission = Math.round(sessionRate * 0.05);
  const mentorFee = sessionRate - platformCommission;
  return {
    mentorFee,
    platformCommission,
    totalAmount: sessionRate,
  };
}

export interface CancellationDecision {
  nextBookingStatus: 'CANCELLED_REFUNDED' | 'CANCELLED_NO_REFUND' | 'CANCELLED_BY_MENTOR';
  refundIssued: boolean;
  nextSlotStatus: SlotStatus;
  markPendingPaymentFailed: boolean;
}

export function evaluateCancellation(params: {
  status: BookingStatus;
  slotStartTime: Date;
  actorRole: 'MENTEE' | 'MENTOR';
  now?: Date;
}): CancellationDecision {
  const now = params.now ?? new Date();
  const { status, slotStartTime, actorRole } = params;

  if (status !== 'CONFIRMED' && status !== 'PENDING_PAYMENT') {
    throw new ConflictError(
      'INVALID_STATE_TRANSITION',
      'امکان لغو جلسه در این وضعیت وجود ندارد.',
    );
  }

  const msUntilStart = slotStartTime.getTime() - now.getTime();
  if (msUntilStart <= 0) {
    throw new ConflictError(
      'SESSION_ALREADY_STARTED',
      'پس از شروع زمان جلسه امکان لغو آن وجود ندارد.',
    );
  }

  if (status === 'PENDING_PAYMENT') {
    if (actorRole === 'MENTOR') {
      return {
        nextBookingStatus: 'CANCELLED_BY_MENTOR',
        refundIssued: false,
        nextSlotStatus: 'CANCELLED',
        markPendingPaymentFailed: true,
      };
    }
    return {
      nextBookingStatus: 'CANCELLED_NO_REFUND',
      refundIssued: false,
      nextSlotStatus: 'OPEN',
      markPendingPaymentFailed: true,
    };
  }

  // CONFIRMED booking cancellation rules
  if (actorRole === 'MENTOR') {
    return {
      nextBookingStatus: 'CANCELLED_BY_MENTOR',
      refundIssued: true,
      nextSlotStatus: 'CANCELLED',
      markPendingPaymentFailed: false,
    };
  }

  const hoursUntilStart = msUntilStart / (1000 * 60 * 60);
  if (hoursUntilStart >= 24) {
    return {
      nextBookingStatus: 'CANCELLED_REFUNDED',
      refundIssued: true,
      nextSlotStatus: 'OPEN',
      markPendingPaymentFailed: false,
    };
  }

  return {
    nextBookingStatus: 'CANCELLED_NO_REFUND',
    refundIssued: false,
    nextSlotStatus: 'CANCELLED',
    markPendingPaymentFailed: false,
  };
}
