import React, { useCallback, useEffect, useState } from 'react';
import {
  ApiError,
  apiFetch,
  formatJalaliDate,
  formatTehranTime,
  formatToman,
  sanitizeAmountInput,
} from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ModalPortal } from './ModalPortal';

export type WalletTransactionType =
  | 'DEPOSIT'
  | 'SESSION_PAYMENT'
  | 'SESSION_PAYOUT'
  | 'CANCELLATION_REFUND'
  | 'WITHDRAWAL_REQUEST'
  | 'WITHDRAWAL_REFUND';

interface WalletTransactionItem {
  id: string;
  type: WalletTransactionType;
  amount: number;
  balanceAfter: number;
  description: string;
  referenceId: string | null;
  createdAt: string;
}

interface WithdrawalItem {
  id: string;
  amount: number;
  iban: string;
  accountHolderName: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  adminNote: string | null;
  createdAt: string;
}

const TX_TYPE_LABELS: Record<WalletTransactionType, string> = {
  DEPOSIT: 'افزایش موجودی',
  SESSION_PAYMENT: 'پرداخت جلسه',
  SESSION_PAYOUT: 'درآمد جلسه',
  CANCELLATION_REFUND: 'عودت لغو جلسه',
  WITHDRAWAL_REQUEST: 'درخواست تسویه',
  WITHDRAWAL_REFUND: 'بازگشت برداشت ردشده',
};

const WITHDRAWAL_STATUS_META: Record<
  WithdrawalItem['status'],
  { label: string; badge: string }
> = {
  PENDING: {
    label: 'در انتظار تایید ادمین',
    badge: 'bg-amber-50 border-amber-300 text-amber-900',
  },
  APPROVED: {
    label: 'تایید و واریزشده',
    badge: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  },
  REJECTED: {
    label: 'ردشده (عودت به کیف پول)',
    badge: 'bg-rose-50 border-rose-200 text-rose-800',
  },
};

export function WalletLedgerModal({
  open,
  initialTab = 'transactions',
  onClose,
}: {
  open: boolean;
  initialTab?: 'transactions' | 'withdrawals';
  onClose: () => void;
}) {
  const { user, refreshUser, showToast } = useAuth();
  const [tab, setTab] = useState<'transactions' | 'withdrawals'>(initialTab);
  const [transactions, setTransactions] = useState<WalletTransactionItem[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [amountText, setAmountText] = useState('');
  const [iban, setIban] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab === 'withdrawals' && user?.isMentorEnabled ? 'withdrawals' : 'transactions');
      setAccountHolderName((prev) => prev || user?.fullName || '');
    }
  }, [open, initialTab, user]);

  const loadData = useCallback(async () => {
    if (!open || !user) return;
    setLoading(true);
    try {
      const txPromise = apiFetch<{ transactions: WalletTransactionItem[] }>('/api/wallet/transactions');
      const wdPromise = user.isMentorEnabled
        ? apiFetch<{ withdrawals: WithdrawalItem[] }>('/api/wallet/withdrawals')
        : Promise.resolve({ withdrawals: [] as WithdrawalItem[] });
      const [txRes, wdRes] = await Promise.all([txPromise, wdPromise]);
      setTransactions(txRes.transactions);
      setWithdrawals(wdRes.withdrawals);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'دریافت اطلاعات کیف پول ناموفق بود.', 'error');
    } finally {
      setLoading(false);
    }
  }, [open, user, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!open || !user) return null;

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(amountText);
    if (!Number.isFinite(amount) || amount < 50000) {
      showToast('حداقل مبلغ برداشت ۵۰٬۰۰۰ تومان است.', 'error');
      return;
    }
    const cleanIban = iban.trim().toUpperCase();
    if (!/^IR\d{24}$/.test(cleanIban)) {
      showToast('شماره شبا باید با IR شروع شود و شامل ۲۴ رقم باشد.', 'error');
      return;
    }
    if (accountHolderName.trim().length < 2) {
      showToast('وارد کردن نام صاحب حساب الزامی است.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/api/wallet/withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          amount,
          iban: cleanIban,
          accountHolderName: accountHolderName.trim(),
        }),
      });
      showToast('درخواست برداشت با موفقیت ثبت شد و پس از بررسی ادمین واریز می‌شود.');
      setAmountText('');
      await Promise.all([refreshUser(), loadData()]);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'ثبت درخواست برداشت ناموفق بود.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[70] bg-[#2C1A11]/75 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-enter"
        onClick={onClose}
      >
        <div
          dir="rtl"
          className="liquid-glass-card-frame w-full max-w-2xl rounded-[28px] p-6 sm:p-7 space-y-5 text-right shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar animate-modal-enter"
          onClick={(e) => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-[#DFCFC0]/60 pb-3.5">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#2C1A11]">
              مدیریت کیف پول و تسویه حساب
            </h3>
            <p className="text-[11px] text-[#5E4131]">
              موجودی فعلی: <strong className="text-[#2C1A11]">{formatToman(user.walletBalance)}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="w-8 h-8 rounded-full bg-white hover:bg-stone-100 border border-[#DFCFC0] flex items-center justify-center text-[#2C1A11] cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="flex items-center gap-2 bg-[#EFE3D5] p-1 rounded-[16px] border border-[#DFCFC0]">
          <button
            type="button"
            onClick={() => setTab('transactions')}
            className={`flex-1 h-9 rounded-[12px] text-xs font-bold transition cursor-pointer ${
              tab === 'transactions'
                ? 'bg-[#2C1A11] text-white shadow-xs'
                : 'text-[#5E4131] hover:text-[#2C1A11]'
            }`}
          >
            تاریخچه تراکنش‌ها
          </button>
          {user.isMentorEnabled && (
            <button
              type="button"
              onClick={() => setTab('withdrawals')}
              className={`flex-1 h-9 rounded-[12px] text-xs font-bold transition cursor-pointer ${
                tab === 'withdrawals'
                  ? 'bg-[#2C1A11] text-white shadow-xs'
                  : 'text-[#5E4131] hover:text-[#2C1A11]'
              }`}
            >
              درخواست برداشت منتور
            </button>
          )}
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-[#5E4131]">در حال دریافت اطلاعات...</div>
        ) : tab === 'transactions' ? (
          transactions.length === 0 ? (
            <div className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[18px] p-6 text-center text-xs text-[#5E4131]">
              هنوز تراکنشی در کیف پول شما ثبت نشده است.
            </div>
          ) : (
            <div className="space-y-2.5">
              {transactions.map((tx) => {
                const isCredit = tx.amount >= 0;
                return (
                  <div
                    key={tx.id}
                    className="bg-white/90 border border-[#DFCFC0] rounded-[18px] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold text-[#2C1A11]">
                          {TX_TYPE_LABELS[tx.type] ?? tx.type}
                        </span>
                        <span className="text-[10.5px] text-[#5E4131]">
                          {formatJalaliDate(tx.createdAt)} • {formatTehranTime(tx.createdAt)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5E4131] truncate">{tx.description}</p>
                    </div>
                    <div className="text-left shrink-0 space-y-0.5">
                      <p
                        className={`text-xs sm:text-sm font-black ${
                          isCredit ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {isCredit ? '+' : '−'} {formatToman(Math.abs(tx.amount))}
                      </p>
                      <p className="text-[10.5px] text-[#5E4131]">
                        مانده: {formatToman(tx.balanceAfter)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="space-y-5">
            <form
              onSubmit={(e) => void handleWithdrawSubmit(e)}
              className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[20px] p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#2C1A11]">مبلغ برداشت (تومان)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    required
                    value={amountText}
                    onChange={(e) => setAmountText(sanitizeAmountInput(e.target.value))}
                    placeholder="مثال: 200000"
                    className="w-full h-10 px-3 rounded-[12px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-left font-bold text-[#2C1A11]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#2C1A11]">نام صاحب حساب</label>
                  <input
                    type="text"
                    required
                    value={accountHolderName}
                    onChange={(e) => setAccountHolderName(e.target.value)}
                    placeholder="نام و نام خانوادگی مطابق شبا"
                    className="w-full h-10 px-3 rounded-[12px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#2C1A11]">شماره شبا (IR + ۲۴ رقم)</label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  maxLength={26}
                  value={iban}
                  onChange={(e) => setIban(e.target.value.toUpperCase())}
                  placeholder="IR123456789012345678901234"
                  className="w-full h-10 px-3 rounded-[12px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs font-mono text-left text-[#2C1A11]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-10 rounded-[12px] bg-[#2C1A11] hover:bg-[#432A1C] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {submitting ? 'در حال ثبت درخواست...' : 'ثبت درخواست تسویه به شبا'}
              </button>
            </form>

            <div className="space-y-2.5">
              <h4 className="text-xs font-extrabold text-[#2C1A11]">سوابق درخواست‌های برداشت</h4>
              {withdrawals.length === 0 ? (
                <div className="bg-white/70 border border-[#DFCFC0] rounded-[16px] p-4 text-center text-xs text-[#5E4131]">
                  هنوز درخواست برداشتی ثبت نکرده‌اید.
                </div>
              ) : (
                withdrawals.map((wd) => {
                  const meta = WITHDRAWAL_STATUS_META[wd.status];
                  return (
                    <div
                      key={wd.id}
                      className="bg-white/90 border border-[#DFCFC0] rounded-[18px] p-4 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-black text-[#2C1A11]">
                          {formatToman(wd.amount)}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5E4131]">
                        <span dir="ltr" className="font-mono">
                          {wd.iban}
                        </span>
                        <span>
                          {formatJalaliDate(wd.createdAt)} • {formatTehranTime(wd.createdAt)}
                        </span>
                      </div>
                      {wd.adminNote && (
                        <p className="text-[11px] text-[#5E4131] bg-[#FBF8F4] rounded-[10px] px-3 py-1.5 border border-[#DFCFC0]/70">
                          یادداشت ادمین: {wd.adminNote}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
    </ModalPortal>
  );
}
