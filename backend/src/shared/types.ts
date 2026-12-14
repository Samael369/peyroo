export type UserStatus = 'ACTIVE' | 'SUSPENDED';
export type OperationalMode = 'MENTEE' | 'MENTOR';
export type SlotStatus = 'OPEN' | 'HELD' | 'BOOKED' | 'CANCELLED';

export type BookingStatus =
  | 'INITIATED'
  | 'PENDING_PAYMENT'
  | 'CONFIRMED'
  | 'PAYMENT_FAILED'
  | 'EXPIRED'
  | 'CANCELLED_REFUNDED'
  | 'CANCELLED_NO_REFUND'
  | 'CANCELLED_BY_MENTOR'
  | 'COMPLETED';

export type TransactionType = 'SESSION_PAYMENT' | 'CANCELLATION_REFUND';
export type TransactionStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  status: UserStatus;
  isMenteeEnabled: boolean;
  isMentorEnabled: boolean;
  isAdmin: boolean;
  walletBalance: number;
  emailVerified?: boolean;
  jti: string;
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      rawBody?: Buffer;
    }
  }
}
