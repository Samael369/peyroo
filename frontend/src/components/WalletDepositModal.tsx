import React, { useState } from 'react';
import { ApiError, apiFetch, formatToman, sanitizeAmountInput, toPersianDigits } from '../api/client';
import { ModalPortal } from './ModalPortal';

const PRESET_AMOUNTS = [100000, 250000, 500000] as const;

export function WalletDepositModal({
  currentBalance,
  initialAmount,
  onClose,
  onDeposited,
  onError,
}: {
  currentBalance: number;
  initialAmount?: number;
  onClose: () => void;
  onDeposited: (newBalance: number, addedAmount: number) => void;
  onError: (msg: string) => void;
}) {
  const [amountText, setAmountText] = useState(() =>
    String(Math.max(50000, Math.round(initialAmount ?? 250000))),
  );
  const [submitting, setSubmitting] = useState(false);

  const parsedAmount = amountText.trim() ? Math.round(Number(amountText)) : NaN;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parsedAmount;
    if (!Number.isFinite(num) || num < 50000) {
      onError('حداقل مبلغ شارژ ۵۰٬۰۰۰ تومان است.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ walletBalance: number }>('/api/users/me/wallet/deposit', {
        method: 'POST',
        body: JSON.stringify({ amount: num }),
      });
      onDeposited(res.walletBalance, num);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'افزایش موجودی کیف پول ناموفق بود.');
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
          className="liquid-glass-card-frame w-full max-w-md rounded-[28px] p-6 sm:p-7 space-y-5 text-right relative shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar animate-modal-enter"
          onClick={(e) => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-[#DFCFC0]/60 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#EFE3D5]/80 border border-[#DFCFC0] flex items-center justify-center text-[#5E4131] shrink-0">
              <svg className="w-4 h-4 text-[#2C1A11]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <rect width="20" height="14" x="2" y="5" rx="2" />
                <line x1="2" x2="22" y1="10" y2="10" />
              </svg>
            </div>
            <div>
              <h3 className="text-base font-bold text-[#2C1A11]">افزایش موجودی کیف پول</h3>
              <p className="text-[11px] text-[#5E4131]">شارژ آنی اعتبار جهت رزرو سریع نشست‌ها</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="w-8 h-8 rounded-full bg-white hover:bg-stone-100 border border-[#DFCFC0] flex items-center justify-center text-xs cursor-pointer"
          >
            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="bg-[#FBF8F4] p-3.5 rounded-[18px] border border-[#DFCFC0] flex items-center justify-between">
          <span className="text-xs text-[#5E4131]">موجودی فعلی شما:</span>
          <span className="text-sm font-black text-[#2C1A11]">{formatToman(currentBalance)}</span>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#2C1A11]">انتخاب سریع مبلغ شارژ:</label>
            <div className="grid grid-cols-3 gap-2">
              {PRESET_AMOUNTS.map((preset) => {
                const selected = amountText !== '' && parsedAmount === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountText(String(preset))}
                    className={`py-2 px-2 rounded-[14px] border text-xs font-bold transition-all cursor-pointer text-center ${
                      selected
                        ? 'bg-[#2C1A11] text-white border-[#2C1A11]'
                        : 'bg-white hover:bg-[#F2E8DA] border-[#DFCFC0] text-[#2C1A11]'
                    }`}
                  >
                    {formatToman(preset)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="deposit-custom-amount" className="block text-xs font-bold text-[#2C1A11]">
              یا مبلغ دلخواه (تومان):
            </label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                id="deposit-custom-amount"
                dir="ltr"
                placeholder="مثلاً ۲۵۰۰۰۰"
                value={amountText}
                onChange={(e) => setAmountText(sanitizeAmountInput(e.target.value))}
                className="w-full h-11 pl-14 pr-3.5 rounded-[14px] bg-white border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] outline-none focus:border-[#2C1A11] text-left font-mono"
              />
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[#5E4131] pointer-events-none font-semibold">
                تومان
              </span>
            </div>
            <p className="text-[10.5px] text-[#5E4131]">حداقل مبلغ شارژ {toPersianDigits('50,000')} تومان است.</p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#2C1A11]">درگاه پرداخت آنلاین:</label>
            <div className="flex items-center gap-2 p-2.5 rounded-[14px] bg-white border border-[#DFCFC0]">
              <div className="w-7 h-7 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                <svg className="w-3.5 h-3.5 text-emerald-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </div>
              <div className="flex-1 text-right">
                <span className="text-xs font-bold text-[#2C1A11] block">درگاه امن پرداخت پیرو</span>
                <span className="text-[10px] text-[#5E4131]">اتصال رمزنگاری‌شده جهت شارژ آنی اعتبار</span>
              </div>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                امن
              </span>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-[14px] bg-white border border-[#DFCFC0] text-xs font-bold text-[#5E4131] hover:bg-stone-50 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 h-10 px-5 rounded-[14px] bg-[#2C1A11] hover:bg-[#432A1C] disabled:opacity-60 text-white text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
            >
              <span>{submitting ? 'در حال شارژ...' : 'شارژ و افزایش موجودی'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
    </ModalPortal>
  );
}
