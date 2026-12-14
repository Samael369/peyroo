import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ApiError,
  apiFetch,
  formatJalaliDate,
  formatTehranTime,
  formatToman,
  getMonogram,
  toPersianDigits,
} from '../api/client';
import { AccountSettingsModal } from '../components/AccountSettingsModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { ModalPortal } from '../components/ModalPortal';
import { DashboardSkeleton } from '../components/Skeleton';
import { ReviewModal } from '../components/ReviewModal';
import { SlotPublisher } from '../components/SlotPublisher';
import { WalletDepositModal } from '../components/WalletDepositModal';
import { WalletLedgerModal } from '../components/WalletLedgerModal';
import { useAuth } from '../context/AuthContext';

interface BookingSummary {
  id: string;
  slotId: string;
  menteeFullName: string;
  mentorFullName: string;
  mentorHeadline: string;
  status: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  meetingUrl: string | null;
  hasReview?: boolean;
  review?: {
    starRating: number;
    commentText: string | null;
    createdAt: string | null;
  } | null;
  pricing: {
    mentorFee: number;
    platformCommission: number;
    totalAmount: number;
    currency: string;
  };
}

interface BookingDetail extends BookingSummary {
  agenda: {
    topicObjective: string;
    specificQuestions: string;
    portfolioRepoUrl: string | null;
  };
}

interface MentorSlot {
  id: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  status: 'OPEN' | 'HELD' | 'BOOKED' | 'CANCELLED';
  sessionRate: number;
  currency: string;
  meetingUrl: string;
}

type SessionTab = 'upcoming' | 'past' | 'cancelled';

function isUnsetMeetingLink(url?: string | null): boolean {
  if (!url || !url.trim()) return true;
  const trimmed = url.trim();
  if (trimmed === 'https://meet.google.com/peyroo-room') return true;
  if (trimmed.includes('meet.jit.si/peyroo-')) return true;
  return /peyroo-[a-z0-9-]+-demo$/i.test(trimmed);
}

function statusBadgeStyle(status: string): string {
  if (status === 'CONFIRMED' || status === 'BOOKED' || status === 'COMPLETED') {
    return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }
  if (status === 'PENDING_PAYMENT' || status === 'HELD' || status === 'INITIATED') {
    return 'bg-amber-50 text-amber-800 border-amber-300';
  }
  if (status === 'OPEN') {
    return 'bg-[#F3F8FF] text-[#1E3A8A] border-[#8EC5FF]';
  }
  return 'bg-[#F5F0E8] text-[#5E4131] border-[#DFCFC0]';
}

function formatStatusFa(status: string): string {
  const labels: Record<string, string> = {
    OPEN: 'آزاد',
    HELD: 'در انتظار پرداخت',
    BOOKED: 'رزروشده',
    CANCELLED: 'لغوشده',
    INITIATED: 'در انتظار پرداخت',
    PENDING_PAYMENT: 'در انتظار پرداخت',
    CONFIRMED: 'تاییدشده',
    PAYMENT_FAILED: 'پرداخت ناموفق',
    EXPIRED: 'منقضی‌شده',
    CANCELLED_REFUNDED: 'لغوشده (با عودت به کیف پول)',
    CANCELLED_NO_REFUND: 'لغوشده',
    CANCELLED_BY_MENTOR: 'لغوشده توسط منتور',
    COMPLETED: 'برگزارشده',
  };
  return labels[status] ?? status;
}

const CANCELLED_STATUSES = new Set([
  'CANCELLED_REFUNDED',
  'CANCELLED_NO_REFUND',
  'CANCELLED_BY_MENTOR',
  'PAYMENT_FAILED',
  'EXPIRED',
]);

export function DashboardPage() {
  const {
    user,
    mentorProfile,
    mentorApplication,
    loading: authLoading,
    activeMode,
    refreshUser,
    openAuthModal,
    showToast,
  } = useAuth();
  const navigate = useNavigate();

  const [sessions, setSessions] = useState<BookingSummary[]>([]);
  const [slots, setSlots] = useState<MentorSlot[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<BookingDetail | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [showCancelledSlots, setShowCancelledSlots] = useState(false);
  const [sessionTab, setSessionTab] = useState<SessionTab>('upcoming');
  const [quickDiscoverQuery, setQuickDiscoverQuery] = useState('');
  const [depositModalOpen, setDepositModalOpen] = useState(false);
  const [walletModalTab, setWalletModalTab] = useState<'transactions' | 'withdrawals' | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingMeetingTarget, setEditingMeetingTarget] = useState<string | null>(null);
  const [meetingUrlDraft, setMeetingUrlDraft] = useState('');
  const [savingMeetingUrl, setSavingMeetingUrl] = useState(false);
  const [reviewBooking, setReviewBooking] = useState<BookingSummary | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: 'cancel-booking' | 'delete-slot' | 'complete-booking';
    id: string;
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'danger' | 'primary';
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setDataLoading(true);
    try {
      const modeParam = activeMode === 'MENTOR' ? 'mentor' : 'mentee';
      const sessionRes = await apiFetch<{ bookings: BookingSummary[] }>(
        `/api/bookings/my-sessions?mode=${modeParam}`,
      );
      setSessions(sessionRes.bookings);

      if (activeMode === 'MENTOR' && user.isMentorEnabled) {
        const slotRes = await apiFetch<{ slots: MentorSlot[] }>('/api/slots/my-slots');
        setSlots(slotRes.slots);
      }
    } finally {
      setDataLoading(false);
    }
  }, [user, activeMode]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const { upcomingSessions, pastSessions, cancelledSessions } = useMemo(() => {
    const now = Date.now();
    const upcoming: BookingSummary[] = [];
    const past: BookingSummary[] = [];
    const cancelled: BookingSummary[] = [];

    for (const s of sessions) {
      if (CANCELLED_STATUSES.has(s.status)) {
        cancelled.push(s);
      } else if (s.status === 'COMPLETED' || (s.status === 'CONFIRMED' && new Date(s.endTime).getTime() <= now)) {
        past.push(s);
      } else {
        upcoming.push(s);
      }
    }

    return { upcomingSessions: upcoming, pastSessions: past, cancelledSessions: cancelled };
  }, [sessions]);

  const completedSlotIds = useMemo(
    () => new Set(sessions.filter((s) => s.status === 'COMPLETED').map((s) => s.slotId)),
    [sessions],
  );

  if (authLoading || (user && dataLoading && sessions.length === 0)) {
    return <DashboardSkeleton />;
  }

  if (!user) {
    return (
      <main className="max-w-[1000px] mx-auto px-4 py-12">
        <div className="liquid-glass-card rounded-[28px] p-8 text-center space-y-4">
          <h1 className="text-xl font-extrabold text-[#2C1A11]">برای مشاهده میز کار وارد حساب کاربری شوید</h1>
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="h-11 px-6 rounded-full bg-[#8EC5FF] hover:bg-[#78B4F5] text-[#2C1A11] font-bold text-xs cursor-pointer"
          >
            ورود / ثبت‌نام
          </button>
        </div>
      </main>
    );
  }

  const handleDeleteSlot = async (slotId: string) => {
    try {
      await apiFetch(`/api/slots/${slotId}`, { method: 'DELETE' });
      showToast('زمان آزاد انتخابی لغو و بایگانی شد.', 'success');
      await loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'حذف اسلات ناموفق بود.', 'error');
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    try {
      const res = await apiFetch<{ status: string; refundIssued: boolean }>(
        `/api/bookings/${bookingId}/cancel`,
        { method: 'POST' },
      );
      showToast(
        res.refundIssued
          ? 'جلسه با موفقیت لغو شد و ۱۰۰٪ مبلغ به کیف پول شما بازگردانده شد.'
          : 'جلسه لغو شد. با توجه به باقی ماندن کمتر از ۲۴ ساعت تا شروع جلسه، امکان بازگشت وجه وجود ندارد.',
        'success',
      );
      await Promise.all([loadData(), refreshUser()]);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'لغو جلسه ناموفق بود.', 'error');
    }
  };

  const handleCompleteBooking = async (bookingId: string) => {
    try {
      const res = await apiFetch<{ status: string; mentorPayout: number }>(
        `/api/bookings/${bookingId}/complete`,
        { method: 'POST' },
      );
      showToast(
        `جلسه با موفقیت تکمیل شد و مبلغ ${formatToman(res.mentorPayout)} به کیف پول شما واریز گردید.`,
        'success',
      );
      await Promise.all([loadData(), refreshUser()]);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'تکمیل جلسه ناموفق بود.', 'error');
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    try {
      if (confirmAction.type === 'delete-slot') {
        await handleDeleteSlot(confirmAction.id);
      } else if (confirmAction.type === 'cancel-booking') {
        await handleCancelBooking(confirmAction.id);
      } else {
        await handleCompleteBooking(confirmAction.id);
      }
      setConfirmAction(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const openMeetingUrlEditor = (targetKey: string, currentUrl?: string | null) => {
    if (editingMeetingTarget === targetKey) {
      setEditingMeetingTarget(null);
      return;
    }
    setEditingMeetingTarget(targetKey);
    setMeetingUrlDraft(isUnsetMeetingLink(currentUrl) ? '' : (currentUrl ?? ''));
  };

  const handleSaveMeetingUrl = async (slotId: string) => {
    const trimmed = meetingUrlDraft.trim();
    if (!/^https:\/\/.+$/i.test(trimmed)) {
      showToast('لینک اتاق جلسه باید با https:// شروع شود.', 'error');
      return;
    }
    setSavingMeetingUrl(true);
    try {
      await apiFetch(`/api/slots/${slotId}/meeting-url`, {
        method: 'PATCH',
        body: JSON.stringify({ meetingUrl: trimmed }),
      });
      showToast('لینک اتاق جلسه با موفقیت ذخیره شد.', 'success');
      setEditingMeetingTarget(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'ذخیره لینک اتاق جلسه ناموفق بود.', 'error');
    } finally {
      setSavingMeetingUrl(false);
    }
  };

  const renderMeetingUrlEditor = (targetKey: string, slotId: string) => {
    if (editingMeetingTarget !== targetKey) return null;
    return (
      <div className="pt-3 mt-3 border-t border-[#DFCFC0]/70 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full">
        <input
          type="url"
          dir="ltr"
          value={meetingUrlDraft}
          onChange={(e) => setMeetingUrlDraft(e.target.value)}
          placeholder="https://meet.google.com/abc-defg-hij"
          className="flex-1 h-9 px-3 rounded-[12px] bg-[#FBF8F4] border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-mono text-left"
        />
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={savingMeetingUrl}
            onClick={() => void handleSaveMeetingUrl(slotId)}
            className="h-9 px-3.5 rounded-[12px] bg-[#2C1A11] hover:bg-[#432A1C] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            {savingMeetingUrl ? 'در حال ذخیره...' : 'ذخیره لینک'}
          </button>
          <button
            type="button"
            onClick={() => setEditingMeetingTarget(null)}
            className="h-9 px-3 rounded-[12px] bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-[#5E4131] text-xs font-semibold cursor-pointer"
          >
            انصراف
          </button>
        </div>
      </div>
    );
  };

  const handleViewAgenda = async (bookingId: string) => {
    try {
      const data = await apiFetch<{ booking: BookingDetail }>(`/api/bookings/${bookingId}`);
      setSelectedDetail(data.booking);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'دریافت جزئیات جلسه ناموفق بود.', 'error');
    }
  };

  const handleQuickDiscoverySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickDiscoverQuery.trim();
    navigate(q ? `/mentors?q=${encodeURIComponent(q)}` : '/mentors');
  };

  // Metrics
  const confirmedUpcomingCount = upcomingSessions.filter((s) => s.status === 'CONFIRMED').length;
  const pendingUpcomingCount = upcomingSessions.filter(
    (s) => s.status === 'PENDING_PAYMENT' || s.status === 'INITIATED',
  ).length;
  const totalPastMinutes = pastSessions.reduce((acc, s) => acc + s.durationMinutes, 0);
  const totalPastHoursText = toPersianDigits(
    Number.isInteger(totalPastMinutes / 60)
      ? String(totalPastMinutes / 60)
      : (totalPastMinutes / 60).toFixed(1),
  );

  const revenueSessions = [...upcomingSessions, ...pastSessions].filter(
    (s) => s.status === 'CONFIRMED' || s.status === 'COMPLETED',
  );
  const mentorNetRevenue = revenueSessions.reduce((acc, s) => acc + s.pricing.mentorFee, 0);

  const nowMs = Date.now();
  const isCompletedSlot = (slot: MentorSlot) =>
    slot.status === 'BOOKED' &&
    (completedSlotIds.has(slot.id) || new Date(slot.endTime).getTime() <= nowMs);
  const isArchivedSlot = (slot: MentorSlot) => slot.status === 'CANCELLED' || isCompletedSlot(slot);

  const archivedSlotsCount = slots.filter(isArchivedSlot).length;
  const visibleSlots = showCancelledSlots ? slots : slots.filter((s) => !isArchivedSlot(s));

  const activeTabSessions =
    sessionTab === 'upcoming'
      ? upcomingSessions
      : sessionTab === 'past'
        ? pastSessions
        : cancelledSessions;

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-20 space-y-7">
      {/* Top Profile, Mode Banner & 3 Dynamic Metrics Cards */}
      <section className="liquid-glass-card rounded-[32px] p-6 sm:p-8 space-y-6">
        <div className="border-b border-[#DFCFC0]/60 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#2C1A11] text-[#F2E8DA] flex items-center justify-center font-black text-xl shrink-0 border border-[#DFCFC0] shadow-xs">
              {getMonogram(user.fullName)}
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-black text-[#2C1A11] tracking-tight">
                  میز کار {user.fullName}
                </h1>
                <span className="px-3 py-0.5 rounded-full text-xs font-bold bg-[#8EC5FF]/30 text-[#2C1A11] border border-[#8EC5FF]/60 inline-flex items-center justify-center shrink-0">
                  {activeMode === 'MENTOR' ? 'منتور ارشد پیرو' : 'منتی (مهندس نرم‌افزار)'}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>وضعیت: فعال</span>
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#5E4131] leading-relaxed">
                {activeMode === 'MENTOR'
                  ? 'مدیریت اسلات‌های تقویم، جلسات رزروشده، درآمد جلسات و دستورکارهای منتی‌ها'
                  : 'مدیریت نشست‌های مشاوره تخصصی، موجودی کیف پول، اتاق‌های ویدئویی و تاریخچه جلسات'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAccountModalOpen(true)}
            className="h-10 px-4 rounded-full bg-white hover:bg-[#EFE3D5] border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] inline-flex items-center gap-2 cursor-pointer shrink-0 self-start sm:self-center shadow-2xs"
          >
            {user.emailVerified === false && (
              <span className="w-2 h-2 rounded-full bg-amber-500" title="ایمیل تایید نشده" />
            )}
            <span>تنظیمات حساب</span>
          </button>
        </div>

        {activeMode === 'MENTEE' ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white/85 p-5 rounded-[24px] border border-[#DFCFC0] shadow-2xs flex flex-col justify-between min-h-[148px]">
              <span className="text-xs text-[#5E4131] font-semibold">جلسات پیش‌رو و فعال</span>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl font-black text-[#2C1A11]">
                  {toPersianDigits(upcomingSessions.length)} جلسه
                </span>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                    confirmedUpcomingCount > 0
                      ? 'text-emerald-800 bg-emerald-100 border-emerald-200'
                      : pendingUpcomingCount > 0
                        ? 'text-amber-800 bg-amber-100 border-amber-300'
                        : 'text-[#5E4131] bg-[#F2E8DA] border-[#DFCFC0]'
                  }`}
                >
                  {confirmedUpcomingCount > 0
                    ? `${toPersianDigits(confirmedUpcomingCount)} تاییدشده`
                    : pendingUpcomingCount > 0
                      ? `${toPersianDigits(pendingUpcomingCount)} در انتظار پرداخت`
                      : 'بدون نوبت فعال'}
                </span>
              </div>
              <p className="text-[11px] text-[#5E4131] leading-snug">
                {confirmedUpcomingCount > 0
                  ? 'لینک اتاق جلسه و دستورکار در لیست پایین آماده است'
                  : 'می‌توانید از پنل جستجو نوبت جدید رزرو کنید'}
              </p>
            </div>

            <div className="bg-white/85 p-5 rounded-[24px] border border-[#DFCFC0] shadow-2xs flex flex-col justify-between min-h-[148px]">
              <span className="text-xs text-[#5E4131] font-semibold">مجموع ساعات مشاوره دریافت‌شده</span>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl font-black text-[#2C1A11]">{totalPastHoursText} ساعت</span>
                <span className="text-[11px] font-bold text-[#2C1A11] bg-[#F2E8DA] px-2.5 py-0.5 rounded-full border border-[#DFCFC0]">
                  {toPersianDigits(pastSessions.length)} نشست پیشین
                </span>
              </div>
              <p className="text-[11px] text-[#5E4131] leading-snug">
                آرشیو جلسات پایان‌یافته و دستورکارها در دسترس است
              </p>
            </div>

            <div className="bg-[#FFFDFB] p-5 rounded-[24px] border-2 border-[#2C1A11]/20 hover:border-[#2C1A11]/45 shadow-xs flex flex-col justify-between min-h-[148px] transition-all">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <svg className="w-3.5 h-3.5 text-[#2C1A11] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect width="20" height="14" x="2" y="5" rx="2" />
                    <line x1="2" x2="22" y1="10" y2="10" />
                  </svg>
                  <span className="text-xs font-bold text-[#2C1A11] truncate">موجودی کیف پول و اعتبار</span>
                </div>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border shrink-0 ${
                    user.walletBalance > 0
                      ? 'text-emerald-800 bg-emerald-100 border-emerald-200'
                      : 'text-[#5E4131] bg-[#F2E8DA] border-[#DFCFC0]'
                  }`}
                >
                  {user.walletBalance > 0 ? 'اعتبار فعال' : 'اعتبار نقدی'}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl font-black text-[#2C1A11]">
                  {formatToman(user.walletBalance)}
                </span>
                <span className="text-[10.5px] text-[#5E4131]">عودت خودکار لغو</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDepositModalOpen(true)}
                  className="flex-1 h-9 rounded-[13px] bg-[#2C1A11] hover:bg-[#432A1C] text-white text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <svg className="w-3.5 h-3.5 text-[#8EC5FF]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                  </svg>
                  <span>شارژ کیف پول</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWalletModalTab('transactions')}
                  className="h-9 px-3 rounded-[13px] bg-white hover:bg-[#EFE3D5] border border-[#DFCFC0] text-[#2C1A11] text-[11px] font-bold transition-all cursor-pointer shrink-0"
                >
                  تراکنش‌ها
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white/85 p-5 rounded-[24px] border border-[#DFCFC0] shadow-2xs flex flex-col justify-between min-h-[148px]">
              <span className="text-xs text-[#5E4131] font-semibold">درآمد حاصل از جلسات</span>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl font-black text-emerald-800">{formatToman(mentorNetRevenue)}</span>
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-200">
                  {toPersianDigits(revenueSessions.length)} جلسه قطعی
                </span>
              </div>
              <p className="text-[11px] text-[#5E4131] leading-snug">
                مجموع دریافتی خالص از جلسات تایید و تکمیل‌شده
              </p>
            </div>

            <div className="bg-white/85 p-5 rounded-[24px] border border-[#DFCFC0] shadow-2xs flex flex-col justify-between min-h-[148px]">
              <span className="text-xs text-[#5E4131] font-semibold">موجودی کیف پول مشترک</span>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl font-black text-[#2C1A11]">{formatToman(user.walletBalance)}</span>
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-200">
                  قابل برداشت و رزرو
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWalletModalTab('withdrawals')}
                  className="flex-1 h-9 rounded-[13px] bg-[#2C1A11] hover:bg-[#432A1C] text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  درخواست برداشت
                </button>
                <button
                  type="button"
                  onClick={() => setWalletModalTab('transactions')}
                  className="h-9 px-3 rounded-[13px] bg-[#FBF8F4] hover:bg-[#EFE3D5] border border-[#DFCFC0] text-[#2C1A11] text-[11px] font-bold transition-all cursor-pointer shrink-0"
                >
                  تراکنش‌ها
                </button>
              </div>
            </div>

            <div className="bg-white/85 p-5 rounded-[24px] border border-[#DFCFC0] shadow-2xs flex flex-col justify-between min-h-[148px]">
              <span className="text-xs text-[#5E4131] font-semibold">شاخص رضایت و رتبه‌بندی کیفی</span>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl font-black text-[#2C1A11] inline-flex items-center gap-1.5">
                  <svg className="w-5 h-5 text-amber-500 fill-amber-400 shrink-0" viewBox="0 0 24 24">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                  <span>{toPersianDigits((mentorProfile?.averageRating ?? 0).toFixed(1))}</span>
                </span>
                <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full border border-amber-300">
                  از {toPersianDigits(mentorProfile?.totalReviewsCount ?? 0)} نظر
                </span>
              </div>
              <p className="text-[11px] text-[#5E4131] leading-snug">
                {mentorProfile?.headline || 'پروفایل فعال منتورشیپ پیرو'}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Become a Mentor Callout Banner (Mentee Mode Only, when not yet mentor) */}
      {activeMode === 'MENTEE' && !user.isMentorEnabled && (
        <section className="bg-gradient-to-r from-amber-50/95 via-[#FDFBF7] to-[#FBF8F4] py-5 sm:py-6 px-6 sm:px-8 rounded-[28px] border border-amber-200/90 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-5">
          <div className="flex items-center gap-4 text-right">
            <div className="w-12 h-12 rounded-2xl bg-amber-100/90 border border-amber-300 text-amber-900 flex items-center justify-center shrink-0">
              <svg className="w-6 h-6 text-amber-800" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
            </div>
            <div className="space-y-1">
              <h2 className="text-sm sm:text-[15px] font-bold text-[#2C1A11]">
                {mentorApplication?.status === 'PENDING'
                  ? `درخواست مربی‌گری شما (${mentorApplication.trackingCode}) در صف بررسی ادمین است`
                  : mentorApplication?.status === 'REJECTED'
                    ? 'درخواست مربی‌گری شما نیاز به اصلاح و ارسال مجدد دارد'
                    : 'آیا خودتان سابقه ارشدیت یا هدایت تیم نرم‌افزاری دارید؟'}
              </h2>
              <p className="text-xs text-[#5E4131] leading-relaxed">
                {mentorApplication?.status === 'PENDING'
                  ? 'پس از بررسی سوابق و تماس هماهنگی توسط ادمین، قابلیت منتور روی حساب شما فعال خواهد شد.'
                  : 'دانش معماری خود را به اشتراک بگذارید، جامعه مهندسی را توانمند سازید و به صورت منظم کسب درآمد کنید.'}
              </p>
            </div>
          </div>
          <Link
            to="/become-mentor"
            className="h-11 px-6 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs shrink-0 transition-all shadow-xs inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <span>
              {mentorApplication?.status === 'PENDING'
                ? 'پیگیری درخواست مربی‌گری'
                : mentorApplication?.status === 'REJECTED'
                  ? 'اصلاح و ارسال مجدد درخواست'
                  : '+ ورود به فرآیند ثبت‌نام مربیان'}
            </span>
            <svg className="w-3.5 h-3.5 text-[#8EC5FF] rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </Link>
        </section>
      )}

      {/* Mentee Quick Discovery Card (Mentee Mode Only) */}
      {activeMode === 'MENTEE' && (
        <section className="liquid-glass-card rounded-[28px] p-5 sm:p-6 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-black text-[#2C1A11]">
                جستجوی سریع منتور در میان ۸ حوزه و ۴۸ تخصص
              </h2>
              <p className="text-xs text-[#5E4131] mt-0.5">
                مستقیماً بر اساس حوزه، فناوری یا نام منتور به پنل جستجوی منتورها منتقل شوید.
              </p>
            </div>
            <Link to="/mentors" className="text-xs font-bold text-[#2C1A11] hover:underline shrink-0">
              مشاهده کاتالوگ کامل ←
            </Link>
          </div>

          <form onSubmit={handleQuickDiscoverySubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <div className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus-within:border-[#2C1A11] focus-within:ring-2 focus-within:ring-[#8EC5FF]/40 flex items-center gap-2 transition-all">
                <svg width="20" height="20" className="w-5 h-5 text-[#5E4131] shrink-0" viewBox="0 0 20 20" fill="none">
                  <path
                    d="M14.1667 8.75C14.1667 11.7415 11.7415 14.1667 8.75 14.1667C5.75846 14.1667 3.33333 11.7415 3.33333 8.75C3.33333 5.75846 5.75846 3.33333 8.75 3.33333C11.7415 3.33333 14.1667 5.75846 14.1667 8.75Z"
                    stroke="#5E4131"
                    strokeWidth="1.4"
                  />
                  <path d="M12.9167 12.9167L16.6667 16.6667" stroke="#5E4131" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
                <input
                  type="text"
                  value={quickDiscoverQuery}
                  onChange={(e) => setQuickDiscoverQuery(e.target.value)}
                  placeholder="جستجوی تخصص یا حوزه (مثلاً: امنیت، React، PostgreSQL، Kubernetes)..."
                  className="w-full bg-transparent border-none outline-none text-xs text-[#2C1A11] placeholder:text-[#5E4131]/70"
                />
              </div>
            </div>

            <button
              type="submit"
              className="h-11 px-5 rounded-[16px] bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs transition-all shadow-xs cursor-pointer shrink-0"
            >
              جستجو در کاتالوگ
            </button>
          </form>
        </section>
      )}

      {/* Mentor Slot Management Panel (Mentor Mode Only) */}
      {activeMode === 'MENTOR' && user.isMentorEnabled && (
        <section id="mentor-slots-section" className="liquid-glass-card rounded-[28px] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#2C1A11]">انتشار زمان آزاد جدید</h2>
              <p className="text-xs text-[#5E4131] mt-0.5">
                زمان‌های آزاد شما بلافاصله در پروفایل نمایش داده می‌شوند و از تداخل زمانی به‌صورت خودکار جلوگیری می‌شود.
              </p>
            </div>
            <Link
              to="/become-mentor"
              className="text-xs font-bold text-[#2C1A11] bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] px-4 py-2 rounded-full"
            >
              ویرایش پروفایل منتور
            </Link>
          </div>

          <SlotPublisher
            defaultSessionRate={mentorProfile?.baseSessionRate}
            onPublished={async (fb) => {
              showToast(fb.text, fb.type);
              await loadData();
            }}
          />

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#2C1A11]">زمان‌های ثبت‌شده شما</h3>
              {archivedSlotsCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowCancelledSlots((prev) => !prev)}
                  className="h-8 px-3.5 rounded-full bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-[11px] font-bold text-[#5E4131] hover:text-[#2C1A11] transition cursor-pointer"
                >
                  {showCancelledSlots
                    ? 'مخفی کردن بایگانی'
                    : `نمایش بایگانی (${toPersianDigits(archivedSlotsCount)})`}
                </button>
              )}
            </div>
            {visibleSlots.length === 0 ? (
              <div className="bg-white border border-[#DFCFC0] rounded-[18px] p-5 text-xs text-[#5E4131]">
                {archivedSlotsCount > 0
                  ? 'زمان فعال یا رزروشده‌ای ندارید.'
                  : 'هنوز زمان آزادی ثبت نکرده‌اید.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visibleSlots.map((slot) => {
                  const completed = isCompletedSlot(slot);
                  const archived = slot.status === 'CANCELLED' || completed;
                  return (
                    <div
                      key={slot.id}
                      className="bg-white border border-[#DFCFC0] rounded-[18px] p-4"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="text-xs sm:text-sm font-bold text-[#2C1A11]">
                            {formatJalaliDate(slot.startTime)} • {formatTehranTime(slot.startTime)}
                          </div>
                          <div className="text-[11px] text-[#5E4131]">
                            {toPersianDigits(slot.durationMinutes)} دقیقه • {formatToman(slot.sessionRate, slot.currency)}
                          </div>
                          {!archived && slot.status === 'BOOKED' && isUnsetMeetingLink(slot.meetingUrl) ? (
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              نیاز به ثبت لینک میت
                            </span>
                          ) : !archived && !isUnsetMeetingLink(slot.meetingUrl) ? (
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              لینک میت ثبت شده
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border ${
                              completed
                                ? statusBadgeStyle('COMPLETED')
                                : statusBadgeStyle(slot.status)
                            }`}
                          >
                            {completed
                              ? 'برگزار شده'
                              : slot.status === 'CANCELLED'
                                ? 'کنسل شده'
                                : formatStatusFa(slot.status)}
                          </span>
                          {!archived && (
                            <button
                              type="button"
                              onClick={() => openMeetingUrlEditor(`slot-${slot.id}`, slot.meetingUrl)}
                              className="h-8 px-3 rounded-lg bg-[#F3F8FF] hover:bg-[#E1EEFF] border border-[#8EC5FF] text-[#2C1A11] text-[11px] font-bold cursor-pointer"
                            >
                              لینک میت
                            </button>
                          )}
                          {slot.status === 'OPEN' && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  type: 'delete-slot',
                                  id: slot.id,
                                  title: 'حذف و بایگانی زمان آزاد',
                                  description: 'آیا از حذف این زمان آزاد اطمینان دارید؟ پس از حذف، این اسلات دیگر برای منتی‌ها قابل رزرو نخواهد بود.',
                                  confirmLabel: 'تایید و حذف اسلات',
                                  tone: 'danger',
                                })
                              }
                              className="h-8 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer"
                            >
                              حذف
                            </button>
                          )}
                        </div>
                      </div>
                      {!archived && renderMeetingUrlEditor(`slot-${slot.id}`, slot.id)}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Sessions Section with 3 Status Tabs (Upcoming / Past / Cancelled) */}
      <section className="liquid-glass-card rounded-[32px] p-5 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#DFCFC0]/60 pb-5">
          {/* 3 Status Filter Tabs */}
          <div className="grid grid-cols-3 sm:flex items-center gap-1.5 sm:gap-2.5 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setSessionTab('upcoming')}
              className={`h-10 sm:h-11 px-2.5 sm:px-5 rounded-full text-xs sm:text-sm font-bold transition-all inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap ${
                sessionTab === 'upcoming'
                  ? 'bg-[#2C1A11] text-white shadow-xs'
                  : 'bg-white border border-[#DFCFC0] hover:border-[#2C1A11] text-[#5E4131] hover:text-[#2C1A11]'
              }`}
            >
              <span>جلسات پیش‌رو</span>
              <span
                className={`min-w-5 h-5 px-1.5 rounded-full text-[10px] sm:text-[11px] font-bold inline-flex items-center justify-center ${
                  sessionTab === 'upcoming' ? 'bg-white/20 text-white' : 'bg-[#EFE3D5] text-[#2C1A11]'
                }`}
              >
                {toPersianDigits(upcomingSessions.length)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSessionTab('past')}
              className={`h-10 sm:h-11 px-2.5 sm:px-5 rounded-full text-xs sm:text-sm font-bold transition-all inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap ${
                sessionTab === 'past'
                  ? 'bg-[#2C1A11] text-white shadow-xs'
                  : 'bg-white border border-[#DFCFC0] hover:border-[#2C1A11] text-[#5E4131] hover:text-[#2C1A11]'
              }`}
            >
              <span>جلسات پایان‌یافته</span>
              <span
                className={`min-w-5 h-5 px-1.5 rounded-full text-[10px] sm:text-[11px] font-bold inline-flex items-center justify-center ${
                  sessionTab === 'past' ? 'bg-white/20 text-white' : 'bg-[#EFE3D5] text-[#2C1A11]'
                }`}
              >
                {toPersianDigits(pastSessions.length)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSessionTab('cancelled')}
              className={`h-10 sm:h-11 px-2.5 sm:px-5 rounded-full text-xs sm:text-sm font-bold transition-all inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap ${
                sessionTab === 'cancelled'
                  ? 'bg-[#2C1A11] text-white shadow-xs'
                  : 'bg-white border border-[#DFCFC0] hover:border-[#2C1A11] text-[#5E4131] hover:text-[#2C1A11]'
              }`}
            >
              <span>لغو شده</span>
              <span
                className={`min-w-5 h-5 px-1.5 rounded-full text-[10px] sm:text-[11px] font-bold inline-flex items-center justify-center ${
                  sessionTab === 'cancelled' ? 'bg-white/20 text-white' : 'bg-[#EFE3D5] text-[#2C1A11]'
                }`}
              >
                {toPersianDigits(cancelledSessions.length)}
              </span>
            </button>
          </div>

          {/* Left Actions in RTL */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
            {activeMode === 'MENTEE' ? (
              <>
                <button
                  type="button"
                  onClick={() => setDepositModalOpen(true)}
                  className="h-11 px-4 rounded-[16px] bg-[#F2E8DA] hover:bg-[#DFCFC0] text-[#2C1A11] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all border border-[#DFCFC0] cursor-pointer shrink-0"
                >
                  <svg className="w-4 h-4 text-[#2C1A11]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect width="20" height="14" x="2" y="5" rx="2" />
                    <line x1="2" x2="22" y1="10" y2="10" />
                  </svg>
                  <span>شارژ کیف پول</span>
                </button>
                <Link
                  to="/mentors"
                  className="h-11 px-5 rounded-[16px] bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all shadow-xs"
                >
                  <span>+ رزرو جلسه جدید با منتور</span>
                </Link>
              </>
            ) : (
              <button
                type="button"
                onClick={() =>
                  document.getElementById('mentor-slots-section')?.scrollIntoView({ behavior: 'smooth' })
                }
                className="h-11 px-5 rounded-[16px] bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer"
              >
                <span>+ انتشار زمان آزاد جدید</span>
              </button>
            )}
          </div>
        </div>

        <div key={sessionTab} className="animate-panel-enter">
          {activeTabSessions.length === 0 ? (
          <div className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[24px] p-10 text-center space-y-3">
            <h3 className="text-base font-extrabold text-[#2C1A11]">
              {sessionTab === 'upcoming'
                ? 'هیچ جلسه پیش‌رویی ندارید'
                : sessionTab === 'past'
                  ? 'هنوز جلسه پایان‌یافته‌ای ثبت نشده است'
                  : 'هیچ جلسه لغوشده‌ای وجود ندارد'}
            </h3>
            <p className="text-xs sm:text-sm text-[#5E4131] max-w-md mx-auto leading-relaxed">
              {sessionTab === 'upcoming'
                ? activeMode === 'MENTOR'
                  ? 'پس از رزرو زمان‌های آزاد شما توسط منتی‌ها، نشست‌های پیش‌رو در این بخش نمایش داده می‌شوند.'
                  : 'برای رزرو جلسه مشاوره تخصصی جدید، از پنل جستجوی منتورها اقدام نمایید.'
                : sessionTab === 'past'
                  ? 'جلسات تکمیل‌شده پس از پایان زمان نشست به این بخش منتقل می‌شوند.'
                  : 'جلسات لغوشده یا منقضی‌شده شما برای شفافیت سوابق در این بخش ثبت می‌شوند.'}
            </p>
            {sessionTab === 'upcoming' && activeMode === 'MENTEE' && (
              <div className="pt-1">
                <Link
                  to="/mentors"
                  className="inline-flex h-10 px-5 rounded-full bg-[#8EC5FF] hover:bg-[#78B4F5] text-[#2C1A11] text-xs font-bold items-center"
                >
                  کاوش منتورها و رزرو جلسه
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            {activeTabSessions.map((s) => (
              <div
                key={s.id}
                className="bg-white border border-[#DFCFC0] rounded-[22px] p-4 sm:p-5 shadow-2xs"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-sm sm:text-base font-extrabold text-[#2C1A11]">
                        {activeMode === 'MENTOR' ? s.menteeFullName : s.mentorFullName}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusBadgeStyle(s.status)}`}>
                        {formatStatusFa(s.status)}
                      </span>
                    </div>
                    <div className="text-xs text-[#5E4131]">
                      {formatJalaliDate(s.startTime, true)} • ساعت {formatTehranTime(s.startTime)} •{' '}
                      {toPersianDigits(s.durationMinutes)} دقیقه •{' '}
                      <strong className="text-[#2C1A11]">{formatToman(s.pricing.totalAmount, s.pricing.currency)}</strong>
                    </div>

                    {s.meetingUrl ? (
                      isUnsetMeetingLink(s.meetingUrl) ? (
                        <div className="pt-1 text-xs">
                          {activeMode === 'MENTOR' ? (
                            <span className="inline-block px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-semibold text-[11px]">
                              هنوز لینک میت اختصاصی برای این جلسه ثبت نشده است؛ از دکمه «ثبت / ویرایش لینک میت» آن را وارد کنید.
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#5E4131]">
                              منتور هنوز لینک میت اختصاصی جلسه را ثبت نکرده است؛ به محض ثبت به شما اطلاع داده می‌شود.
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="pt-1 text-xs">
                          <span className="font-bold text-emerald-800 ml-2">لینک اتاق جلسه (تاییدشده):</span>
                          <a
                            href={s.meetingUrl}
                            target="_blank"
                            rel="noreferrer"
                            dir="ltr"
                            className="font-mono text-sky-700 underline"
                          >
                            {s.meetingUrl}
                          </a>
                        </div>
                      )
                    ) : sessionTab === 'upcoming' ? (
                      <div className="pt-0.5 text-[11px] text-[#5E4131]">
                        لینک جلسه ویدیویی پس از تکمیل پرداخت و تایید نهایی در دسترس شما قرار می‌گیرد.
                      </div>
                    ) : null}

                    {s.review && (
                      <div className="mt-2 rounded-[14px] bg-[#FBF8F4] border border-[#DFCFC0] px-3.5 py-2.5 space-y-1 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-[#2C1A11]">
                            {activeMode === 'MENTOR' ? 'بازخورد منتی:' : 'نظر ثبت‌شده شما:'}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                            <span>★</span>
                            <span>{toPersianDigits(s.review.starRating)} از ۵</span>
                          </span>
                        </div>
                        {s.review.commentText && (
                          <p className="text-xs text-[#5E4131] leading-relaxed">{s.review.commentText}</p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleViewAgenda(s.id)}
                      className="h-9 px-3.5 rounded-[12px] bg-[#FBF8F4] hover:bg-[#F2E8DA] border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] cursor-pointer"
                    >
                      مشاهده دستور جلسه
                    </button>
                    {s.status === 'PENDING_PAYMENT' && activeMode === 'MENTEE' && (
                      <Link
                        to={`/checkout?bookingId=${s.id}`}
                        className="h-9 px-4 rounded-[12px] bg-[#8EC5FF] hover:bg-[#78B4F5] text-xs font-bold text-[#2C1A11] inline-flex items-center"
                      >
                        تکمیل پرداخت
                      </Link>
                    )}
                    {s.status === 'COMPLETED' && activeMode === 'MENTEE' && sessionTab === 'past' && (
                      s.hasReview ? (
                        <span className="h-9 px-3.5 rounded-[12px] bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center">
                          نظر ثبت‌شده
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setReviewBooking(s)}
                          className="h-9 px-4 rounded-[12px] bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-xs font-bold cursor-pointer"
                        >
                          ثبت امتیاز و نظر
                        </button>
                      )
                    )}
                    {s.status === 'CONFIRMED' && activeMode === 'MENTOR' && sessionTab === 'upcoming' && (
                      <>
                        <button
                          type="button"
                          onClick={() => openMeetingUrlEditor(`session-${s.id}`, s.meetingUrl)}
                          className="h-9 px-3.5 rounded-[12px] bg-[#F3F8FF] hover:bg-[#E1EEFF] border border-[#8EC5FF] text-[#2C1A11] text-xs font-bold cursor-pointer"
                        >
                          ثبت / ویرایش لینک میت
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              type: 'complete-booking',
                              id: s.id,
                              title: 'تکمیل جلسه و تسویه درآمد',
                              description: 'آیا جلسه برگزار شده است؟ با تایید این مورد، وضعیت جلسه به «تکمیل‌شده» تغییر یافته و درآمد خالص به کیف پول شما واریز می‌شود.',
                              confirmLabel: 'تایید تکمیل و تسویه',
                              tone: 'primary',
                            })
                          }
                          className="h-9 px-3.5 rounded-[12px] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold cursor-pointer"
                        >
                          تکمیل جلسه و تسویه
                        </button>
                      </>
                    )}
                    {(s.status === 'CONFIRMED' || s.status === 'PENDING_PAYMENT') && sessionTab === 'upcoming' && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({
                            type: 'cancel-booking',
                            id: s.id,
                            title: 'لغو جلسه مشاوره',
                            description:
                              s.status === 'PENDING_PAYMENT'
                                ? 'آیا مطمئن هستید که می‌خواهید این رزرو در انتظار پرداخت را لغو کنید؟ اسلات دوباره آزاد می‌شود.'
                                : activeMode === 'MENTOR'
                                  ? 'با لغو جلسه توسط منتور، کل مبلغ پرداختی به کیف پول منتی بازگردانده می‌شود. ادامه می‌دهید؟'
                                  : 'در صورت باقی ماندن بیش از ۲۴ ساعت تا شروع جلسه، ۱۰۰٪ مبلغ به کیف پول شما بازمی‌گردد؛ در غیر این صورت امکان استرداد وجود ندارد. ادامه می‌دهید؟',
                            confirmLabel: 'تایید و لغو جلسه',
                            tone: 'danger',
                          })
                        }
                        className="h-9 px-3.5 rounded-[12px] bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold cursor-pointer"
                      >
                        لغو جلسه
                      </button>
                    )}
                  </div>
                </div>
                {renderMeetingUrlEditor(`session-${s.id}`, s.slotId)}
              </div>
            ))}
          </div>
        )}
        </div>
      </section>

      {selectedDetail && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[70] bg-[#2C1A11]/60 backdrop-blur-md flex items-center justify-center p-4 animate-backdrop-enter"
            onClick={() => setSelectedDetail(null)}
          >
            <div
              className="liquid-glass-card-frame w-full max-w-lg rounded-[28px] p-6 sm:p-8 space-y-4 max-h-[90vh] overflow-y-auto no-scrollbar animate-modal-enter"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#2C1A11]">دستور کار و جزئیات جلسه</h3>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="h-8 px-3 rounded-full bg-white border border-[#DFCFC0] text-xs font-bold cursor-pointer"
              >
                بستن
              </button>
            </div>
            <div className="bg-white border border-[#DFCFC0] rounded-[18px] p-4 space-y-2.5 text-xs sm:text-sm">
              <div>
                <span className="font-bold text-[#5E4131] block">موضوع جلسه:</span>
                <p className="text-[#2C1A11] font-semibold mt-0.5">{selectedDetail.agenda.topicObjective}</p>
              </div>
              <div>
                <span className="font-bold text-[#5E4131] block">سوالات مشخص:</span>
                <p className="text-[#2C1A11] leading-relaxed mt-0.5">{selectedDetail.agenda.specificQuestions}</p>
              </div>
              {selectedDetail.agenda.portfolioRepoUrl && (
                <div>
                  <span className="font-bold text-[#5E4131] block">مخزن یا مستندات:</span>
                  <a
                    href={selectedDetail.agenda.portfolioRepoUrl}
                    target="_blank"
                    rel="noreferrer"
                    dir="ltr"
                    className="font-mono text-sky-700 underline text-xs block mt-0.5"
                  >
                    {selectedDetail.agenda.portfolioRepoUrl}
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {depositModalOpen && (
        <WalletDepositModal
          currentBalance={user.walletBalance}
          onClose={() => setDepositModalOpen(false)}
          onError={(msg) => showToast(msg, 'error')}
          onDeposited={async (newBalance, addedAmount) => {
            setDepositModalOpen(false);
            await refreshUser();
            showToast(
              `مبلغ ${formatToman(addedAmount)} به کیف پول اضافه شد. موجودی جدید: ${formatToman(newBalance)}`,
              'success',
            );
          }}
        />
      )}

      {reviewBooking && (
        <ReviewModal
          bookingId={reviewBooking.id}
          mentorName={reviewBooking.mentorFullName}
          onClose={() => setReviewBooking(null)}
          onError={(msg) => showToast(msg, 'error')}
          onSubmitted={async () => {
            setReviewBooking(null);
            showToast('امتیاز و نظر شما با موفقیت ثبت شد.', 'success');
            await loadData();
          }}
        />
      )}

      <WalletLedgerModal
        open={walletModalTab !== null}
        initialTab={walletModalTab ?? 'transactions'}
        onClose={() => setWalletModalTab(null)}
      />

      <AccountSettingsModal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
      />

      {confirmAction && (
        <ConfirmModal
          title={confirmAction.title}
          description={confirmAction.description}
          confirmLabel={confirmAction.confirmLabel}
          tone={confirmAction.tone}
          busy={confirmBusy}
          onClose={() => setConfirmAction(null)}
          onConfirm={() => void executeConfirmedAction()}
        />
      )}
    </main>
  );
}
