import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError, apiFetch, formatJalaliDate, formatTehranTime, formatToman, toPersianDigits } from '../api/client';
import { WalletDepositModal } from '../components/WalletDepositModal';
import { useAuth } from '../context/AuthContext';

interface CheckoutSummary {
  bookingId: string;
  status: string;
  mentorFullName: string;
  mentorHeadline: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  walletBalance: number;
  pricing: {
    mentorFee: number;
    platformCommission: number;
    totalAmount: number;
    currency: string;
  };
  expiresAt: string | null;
  redisTtlSeconds: number;
}

export function MockGatewayPage() {
  const [searchParams] = useSearchParams();
  const bookingId = searchParams.get('bookingId') ?? '';
  const navigate = useNavigate();
  const { refreshUser, showToast } = useAuth();

  const [summary, setSummary] = useState<CheckoutSummary | null>(null);
  const [walletBalance, setWalletBalance] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [depositModalOpen, setDepositModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bookingId) {
      setError('شناسه رزرو نامعتبر است.');
      setLoading(false);
      return;
    }

    apiFetch<CheckoutSummary>(`/api/payments/checkout/${bookingId}`)
      .then((data) => {
        setSummary(data);
        setWalletBalance(data.walletBalance ?? 0);
        if (data.expiresAt) {
          const diff = Math.max(0, Math.floor((new Date(data.expiresAt).getTime() - Date.now()) / 1000));
          setSecondsLeft(diff);
        } else {
          setSecondsLeft(data.redisTtlSeconds);
        }
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'بارگذاری اطلاعات پرداخت ناموفق بود.'))
      .finally(() => setLoading(false));
  }, [bookingId]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const handleWalletPay = async () => {
    setError(null);
    setProcessing(true);
    try {
      await apiFetch('/api/payments/wallet', {
        method: 'POST',
        body: JSON.stringify({ bookingId }),
      });
      await refreshUser();
      showToast('مبلغ جلسه از کیف پول شما کسر شد و رزرو قطعی گردید.', 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'پرداخت از کیف پول با خطا مواجه شد. لطفاً مجدداً تلاش کنید.');
    } finally {
      setProcessing(false);
    }
  };

  const handleCancelReservation = async () => {
    setError(null);
    setProcessing(true);
    try {
      await apiFetch(`/api/bookings/${bookingId}/cancel`, {
        method: 'POST',
      });
      await refreshUser();
      showToast('رزرو لغو شد و نوبت انتخابی آزاد گردید.', 'info');
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'انصراف از رزرو با خطا مواجه شد.');
    } finally {
      setProcessing(false);
    }
  };

  const mm = toPersianDigits(String(Math.floor(secondsLeft / 60)).padStart(2, '0'));
  const ss = toPersianDigits(String(secondsLeft % 60).padStart(2, '0'));

  if (loading) {
    return (
      <main className="max-w-xl mx-auto px-4 py-12">
        <div className="liquid-glass-card-frame rounded-[32px] p-8 text-center text-sm text-[#5E4131]">
          در حال بارگذاری اطلاعات پرداخت و موجودی کیف پول...
        </div>
      </main>
    );
  }

  const totalAmount = summary?.pricing.totalAmount ?? 0;
  const currency = summary?.pricing.currency ?? 'IRR';
  const hasEnoughBalance = walletBalance >= totalAmount;
  const shortfall = Math.max(0, totalAmount - walletBalance);
  const remainingAfterPay = Math.max(0, walletBalance - totalAmount);
  const isPending = summary?.status === 'PENDING_PAYMENT';

  return (
    <main className="max-w-xl mx-auto px-4 py-8 md:py-12">
      <div className="liquid-glass-card-frame w-full rounded-[32px] p-6 sm:p-8 shadow-2xl space-y-5 text-right">
        {/* Wallet Checkout Header */}
        <div className="bg-[#2C1A11] text-[#F2E8DA] rounded-[20px] p-3.5 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <svg className="w-4 h-4 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect width="20" height="14" x="2" y="5" rx="2" />
                <line x1="2" x2="22" y1="10" y2="10" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-white tracking-wide block">
                تایید و پرداخت از کیف پول پیرو
              </span>
              <p className="text-[10px] text-[#DFCFC0]/80 mt-0.5">
                کسر مستقیم از اعتبار کیف پول و تثبیت فوری جلسه
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-white/10 px-2.5 py-1 rounded-xl border border-white/15 shrink-0">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span className="text-xs font-bold text-amber-300 farsi-nums pt-0.5">
              {mm}:{ss}
            </span>
          </div>
        </div>

        {error && (
          <div className="rounded-[16px] p-3.5 text-xs font-bold bg-rose-50 border border-rose-200 text-rose-800">
            {error}
          </div>
        )}

        {summary && (
          <>
            {/* Booking Summary */}
            <div className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[22px] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#2C1A11] flex items-center justify-center shrink-0 shadow-xs">
                    <span className="text-[#F2E8DA] text-base font-bold pt-0.5">پ</span>
                  </div>
                  <div>
                    <h1 className="text-xs sm:text-sm font-bold text-[#2C1A11]">
                      منتور: {summary.mentorFullName}
                    </h1>
                    <p className="text-[10.5px] text-[#5E4131] mt-0.5">
                      {formatJalaliDate(summary.startTime)} • ساعت {formatTehranTime(summary.startTime)} (
                      {toPersianDigits(summary.durationMinutes)} دقیقه)
                    </p>
                  </div>
                </div>
                <div className="text-left shrink-0">
                  <span className="text-[10px] text-[#5E4131] block">مبلغ کل قابل پرداخت</span>
                  <span className="text-lg sm:text-xl font-black text-[#2C1A11] farsi-nums">
                    {formatToman(totalAmount, currency)}
                  </span>
                </div>
              </div>
            </div>

            {/* Wallet Status Card */}
            <div className="bg-white border border-[#DFCFC0] rounded-[22px] p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#5E4131]">موجودی فعلی کیف پول شما:</span>
                <span className="text-base sm:text-lg font-black text-[#2C1A11] farsi-nums">
                  {formatToman(walletBalance, currency)}
                </span>
              </div>

              {!isPending ? (
                <div className="rounded-[14px] p-3 text-xs font-bold bg-amber-50 border border-amber-200 text-amber-900">
                  این رزرو در وضعیت «{summary.status}» است و امکان پرداخت مجدد ندارد.
                </div>
              ) : hasEnoughBalance ? (
                <div className="rounded-[14px] p-3 text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-between gap-2">
                  <span className="font-semibold">مانده کیف پول پس از پرداخت:</span>
                  <span className="font-black farsi-nums">{formatToman(remainingAfterPay, currency)}</span>
                </div>
              ) : (
                <div className="rounded-[14px] p-3 text-xs font-bold bg-rose-50 border border-rose-200 text-rose-800 leading-relaxed">
                  موجودی کیف پول برای پرداخت این جلسه کافی نیست (کمبود: {formatToman(shortfall, currency)}).
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                {isPending && hasEnoughBalance ? (
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => void handleWalletPay()}
                    className="flex-1 h-[50px] rounded-[16px] bg-[#2C1A11] hover:bg-[#432A1C] disabled:opacity-50 text-white font-bold text-xs sm:text-sm transition-all shadow-xs cursor-pointer"
                  >
                    {processing ? 'در حال کسر از کیف پول...' : 'تایید و کسر از کیف پول'}
                  </button>
                ) : isPending ? (
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => setDepositModalOpen(true)}
                    className="flex-1 h-[50px] rounded-[16px] bg-[#8EC5FF] hover:bg-[#78B4F5] disabled:opacity-50 text-[#2C1A11] font-bold text-xs sm:text-sm transition-all shadow-xs cursor-pointer"
                  >
                    + شارژ و افزایش موجودی کیف پول
                  </button>
                ) : null}

                {isPending && (
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => void handleCancelReservation()}
                    className="h-[50px] px-5 rounded-[16px] bg-rose-50 hover:bg-rose-100 disabled:opacity-50 border border-rose-200 text-rose-700 font-bold text-xs transition-all cursor-pointer"
                  >
                    انصراف از رزرو و آزادسازی نوبت
                  </button>
                )}
              </div>
            </div>

            <div className="text-center pt-1">
              <Link to="/dashboard" className="text-xs font-semibold text-[#5E4131] hover:text-[#2C1A11]">
                بازگشت به میز کار من
              </Link>
            </div>
          </>
        )}
      </div>

      {depositModalOpen && (
        <WalletDepositModal
          currentBalance={walletBalance}
          initialAmount={Math.max(50000, shortfall)}
          onClose={() => setDepositModalOpen(false)}
          onDeposited={async (newBalance, addedAmount) => {
            setWalletBalance(newBalance);
            setDepositModalOpen(false);
            setError(null);
            await refreshUser();
            showToast(`کیف پول به مبلغ ${formatToman(addedAmount)} شارژ شد. اکنون می‌توانید پرداخت را تایید کنید.`, 'success');
          }}
          onError={(msg) => showToast(msg, 'error')}
        />
      )}
    </main>
  );
}
