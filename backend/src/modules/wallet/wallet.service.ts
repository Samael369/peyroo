import { withTransaction } from '../../infrastructure/db/pool.js';
import { recordAuditLog } from '../../shared/auditLog.js';
import { ConflictError, NotFoundError, UnprocessableError } from '../../shared/errors.js';
import { creditUserWallet, debitUserWallet } from '../identity/identity.repository.js';
import { notifyUser } from '../notification/notification.service.js';
import {
  insertWalletTransaction,
  insertWithdrawalRequest,
  listWalletTransactionsByUser,
  listWithdrawalsByUser,
  listWithdrawalsForAdmin,
  lockWithdrawalRequestById,
  serializeWalletTransaction,
  serializeWithdrawalRequest,
  updateWithdrawalStatus,
  WithdrawalStatus,
} from './wallet.repository.js';

export async function getMyWalletTransactions(userId: string) {
  const rows = await listWalletTransactionsByUser(userId, 50);
  return { transactions: rows.map(serializeWalletTransaction) };
}

export async function getMyWithdrawals(userId: string) {
  const rows = await listWithdrawalsByUser(userId);
  return { withdrawals: rows.map(serializeWithdrawalRequest) };
}

export async function requestWithdrawal(
  userId: string,
  input: { amount: number; iban: string; accountHolderName: string },
) {
  return withTransaction(async (client) => {
    const debited = await debitUserWallet(userId, input.amount, client);
    if (!debited) {
      throw new UnprocessableError(
        'INSUFFICIENT_WALLET_BALANCE',
        'موجودی کیف پول برای ثبت درخواست برداشت کافی نیست.',
      );
    }

    const withdrawal = await insertWithdrawalRequest({ userId, ...input }, client);

    await insertWalletTransaction(
      {
        userId,
        type: 'WITHDRAWAL_REQUEST',
        amount: -input.amount,
        balanceAfter: debited.wallet_balance,
        description: `ثبت درخواست تسویه به شبا ${input.iban}`,
        referenceId: withdrawal.id,
      },
      client,
    );

    return {
      withdrawal: serializeWithdrawalRequest(withdrawal),
      walletBalance: debited.wallet_balance,
    };
  });
}

export async function listAdminWithdrawals(status?: WithdrawalStatus) {
  const rows = await listWithdrawalsForAdmin(status);
  return { withdrawals: rows.map(serializeWithdrawalRequest) };
}

export async function approveWithdrawal(
  adminId: string,
  withdrawalId: string,
  adminNote?: string,
  ipAddress?: string | null,
) {
  return withTransaction(async (client) => {
    const row = await lockWithdrawalRequestById(withdrawalId, client);
    if (!row) {
      throw new NotFoundError('WITHDRAWAL_NOT_FOUND', 'درخواست برداشت مورد نظر یافت نشد.');
    }
    if (row.status !== 'PENDING') {
      throw new ConflictError('WITHDRAWAL_ALREADY_PROCESSED', 'این درخواست پیش‌تر بررسی شده است.');
    }

    const updated = await updateWithdrawalStatus(
      { id: row.id, status: 'APPROVED', adminNote: adminNote ?? null, reviewedBy: adminId },
      client,
    );

    await recordAuditLog(
      {
        actorId: adminId,
        action: 'WITHDRAWAL_APPROVED',
        targetType: 'withdrawal_request',
        targetId: row.id,
        metadata: { userId: row.user_id, amount: row.amount, iban: row.iban },
        ipAddress: ipAddress ?? null,
      },
      client,
    );

    await notifyUser(
      {
        userId: row.user_id,
        type: 'WITHDRAWAL_APPROVED',
        title: 'درخواست برداشت وجه تایید شد',
        body: `مبلغ ${row.amount.toLocaleString('fa-IR')} تومان به حساب شبای ${row.iban} واریز گردید.`,
        linkUrl: '/dashboard',
      },
      client,
    );

    return { withdrawal: serializeWithdrawalRequest(updated) };
  });
}

export async function rejectWithdrawal(
  adminId: string,
  withdrawalId: string,
  adminNote?: string,
  ipAddress?: string | null,
) {
  return withTransaction(async (client) => {
    const row = await lockWithdrawalRequestById(withdrawalId, client);
    if (!row) {
      throw new NotFoundError('WITHDRAWAL_NOT_FOUND', 'درخواست برداشت مورد نظر یافت نشد.');
    }
    if (row.status !== 'PENDING') {
      throw new ConflictError('WITHDRAWAL_ALREADY_PROCESSED', 'این درخواست پیش‌تر بررسی شده است.');
    }

    const updated = await updateWithdrawalStatus(
      { id: row.id, status: 'REJECTED', adminNote: adminNote ?? null, reviewedBy: adminId },
      client,
    );

    const credited = await creditUserWallet(row.user_id, row.amount, client);
    if (credited) {
      await insertWalletTransaction(
        {
          userId: row.user_id,
          type: 'WITHDRAWAL_REFUND',
          amount: row.amount,
          balanceAfter: credited.wallet_balance,
          description: 'بازگشت وجه به دلیل رد درخواست برداشت',
          referenceId: row.id,
        },
        client,
      );
    }

    await recordAuditLog(
      {
        actorId: adminId,
        action: 'WITHDRAWAL_REJECTED',
        targetType: 'withdrawal_request',
        targetId: row.id,
        metadata: { userId: row.user_id, amount: row.amount, adminNote: adminNote ?? null },
        ipAddress: ipAddress ?? null,
      },
      client,
    );

    await notifyUser(
      {
        userId: row.user_id,
        type: 'WITHDRAWAL_REJECTED',
        title: 'درخواست برداشت وجه رد شد',
        body: `درخواست برداشت به مبلغ ${row.amount.toLocaleString('fa-IR')} تومان تایید نشد و مبلغ به کیف پول شما بازگشت.${adminNote ? ` دلیل: ${adminNote}` : ''}`,
        linkUrl: '/dashboard',
      },
      client,
    );

    return {
      withdrawal: serializeWithdrawalRequest(updated),
      refundedBalance: credited?.wallet_balance ?? null,
    };
  });
}
