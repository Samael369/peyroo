import { z } from 'zod';

export const paymentCallbackSchema = z.object({
  bookingId: z.string().uuid('Valid bookingId is required.'),
  externalTxRef: z.string().trim().min(1).max(100),
  idempotencyKey: z.string().trim().min(1).max(100),
  status: z.enum(['SUCCESS', 'FAILED']),
  amountPaid: z.number().int().min(0),
  timestamp: z.string().datetime(),
});

export const simulatePaymentSchema = z.object({
  bookingId: z.string().uuid('Valid bookingId is required.'),
  outcome: z.enum(['SUCCESS', 'FAILED']),
});

export const gatewayBookingParamSchema = z.object({
  bookingId: z.string().uuid('Invalid booking ID.'),
});

export const walletPaySchema = z.object({
  bookingId: z.string().uuid('Valid bookingId is required.'),
});
