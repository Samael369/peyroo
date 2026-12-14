import { describe, expect, it } from 'vitest';
import { ConflictError } from '../../src/shared/errors.js';
import { calculatePricing, evaluateCancellation } from '../../src/modules/booking/domain/policies.js';

describe('Domain Policies — Pricing & Cancellation', () => {
  it('calculates 5% inclusive platform commission accurately', () => {
    expect(calculatePricing(500000)).toEqual({
      mentorFee: 475000,
      platformCommission: 25000,
      totalAmount: 500000,
    });

    expect(calculatePricing(0)).toEqual({
      mentorFee: 0,
      platformCommission: 0,
      totalAmount: 0,
    });
  });

  it('grants full refund and reopens slot when mentee cancels >= 24 hours before start', () => {
    const now = new Date('2026-12-10T10:00:00Z');
    const slotStartTime = new Date('2026-12-11T10:00:00Z'); // exactly 24h ahead

    expect(
      evaluateCancellation({
        status: 'CONFIRMED',
        slotStartTime,
        actorRole: 'MENTEE',
        now,
      }),
    ).toEqual({
      nextBookingStatus: 'CANCELLED_REFUNDED',
      refundIssued: true,
      nextSlotStatus: 'OPEN',
      markPendingPaymentFailed: false,
    });
  });

  it('denies refund and archives slot when mentee cancels < 24 hours before start', () => {
    const now = new Date('2026-12-10T10:00:00Z');
    const slotStartTime = new Date('2026-12-11T09:59:00Z'); // 23h 59m ahead

    expect(
      evaluateCancellation({
        status: 'CONFIRMED',
        slotStartTime,
        actorRole: 'MENTEE',
        now,
      }),
    ).toEqual({
      nextBookingStatus: 'CANCELLED_NO_REFUND',
      refundIssued: false,
      nextSlotStatus: 'CANCELLED',
      markPendingPaymentFailed: false,
    });
  });

  it('issues full refund when mentor cancels at any time before start', () => {
    const now = new Date('2026-12-10T10:00:00Z');
    const slotStartTime = new Date('2026-12-10T11:00:00Z'); // 1h ahead

    expect(
      evaluateCancellation({
        status: 'CONFIRMED',
        slotStartTime,
        actorRole: 'MENTOR',
        now,
      }),
    ).toEqual({
      nextBookingStatus: 'CANCELLED_BY_MENTOR',
      refundIssued: true,
      nextSlotStatus: 'CANCELLED',
      markPendingPaymentFailed: false,
    });
  });

  it('rejects cancellation of COMPLETED or already EXPIRED bookings', () => {
    const now = new Date('2026-12-10T10:00:00Z');
    const slotStartTime = new Date('2026-12-12T10:00:00Z');

    expect(() =>
      evaluateCancellation({
        status: 'COMPLETED',
        slotStartTime,
        actorRole: 'MENTEE',
        now,
      }),
    ).toThrow(ConflictError);

    expect(() =>
      evaluateCancellation({
        status: 'EXPIRED',
        slotStartTime,
        actorRole: 'MENTEE',
        now,
      }),
    ).toThrow(ConflictError);
  });
});
