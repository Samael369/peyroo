import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, apiFetch, formatJalaliDate, formatTehranTime, formatToman, getMonogram, toPersianDigits } from '../api/client';
import { ConfirmModal } from '../components/ConfirmModal';
import { AdminApplicationsSkeleton, AdminUsersSkeleton, DashboardSkeleton } from '../components/Skeleton';
import { MentorApplicationSummary, UserSummary, useAuth } from '../context/AuthContext';
import { COMPANY_GROUPS } from '../data/iranLocations';

interface ApplicationCounts {
  pending: number;
  approved: number;
  rejected: number;
  total: number;
}

interface AdminUserRow extends UserSummary {
  createdAt?: string;
}

interface AdminWithdrawalRow {
  id: string;
  userId: string;
  userFullName?: string;
  userEmail?: string;
  amount: number;
  iban: string;
  accountHolderName: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  adminNote: string | null;
  createdAt: string;
}

interface AdminReviewRow {
  id: string;
  bookingId: string;
  mentorId: string;
  mentorFullName: string;
  menteeId: string;
  menteeFullName: string;
  starRating: number;
  commentText: string | null;
  createdAt: string;
}

interface AdminAnalyticsData {
  users: {
    total: number;
    active: number;
    suspended: number;
    mentors: number;
    pendingMentorApplications: number;
  };
  bookings: {
    confirmed: number;
    completed: number;
    cancelled: number;
  };
  financials: {
    grossSessionVolume: number;
    platformRevenue: number;
    mentorNetVolume: number;
    pendingWithdrawalsCount: number;
    pendingWithdrawalsAmount: number;
  };
  reviews: {
    total: number;
    averageRating: number;
  };
}

interface AuditLogItem {
  id: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_email: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  ip_address: string | null;
  created_at: string;
}

type AdminTab = 'applications' | 'users' | 'withdrawals' | 'reviews' | 'insights';
type StatusFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

const AUDIT_ACTION_LABELS: Record<string, string> = {
  ADMIN_ROLE_UPDATED: 'تغییر دسترسی ادمین',
  USER_STATUS_UPDATED: 'تغییر وضعیت حساب کاربر',
  MENTOR_APPLICATION_APPROVED: 'تایید درخواست منتورشیپ',
  MENTOR_APPLICATION_REJECTED: 'رد درخواست منتورشیپ',
  WITHDRAWAL_APPROVED: 'تایید درخواست برداشت وجه',
  WITHDRAWAL_REJECTED: 'رد درخواست برداشت وجه',
  REVIEW_DELETED: 'حذف نظر توسط ادمین',
};

const COMPANY_LABEL_MAP: Record<string, string> = {};
for (const group of COMPANY_GROUPS) {
  for (const opt of group.options) {
    COMPANY_LABEL_MAP[opt.value] = opt.label;
  }
}

const EXPERIENCE_LABELS: Record<string, string> = {
  '3-5': '۳ تا ۵ سال',
  '5-8': '۵ تا ۸ سال',
  '8+': 'بیش از ۸ سال',
};

function statusMeta(status: MentorApplicationSummary['status']) {
  if (status === 'APPROVED') {
    return {
      label: 'تاییدشده و فعال',
      badge: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    };
  }
  if (status === 'REJECTED') {
    return {
      label: 'ردشده / نیازمند اصلاح',
      badge: 'bg-rose-50 border-rose-200 text-rose-800',
    };
  }
  return {
    label: 'در انتظار بررسی و تماس ادمین',
    badge: 'bg-amber-50 border-amber-300 text-amber-900',
  };
}

export function AdminPage() {
  const { user, loading: authLoading, openAuthModal, showToast } = useAuth();

  const [adminTab, setAdminTab] = useState<AdminTab>('applications');

  const [applications, setApplications] = useState<MentorApplicationSummary[]>([]);
  const [counts, setCounts] = useState<ApplicationCounts>({
    pending: 0,
    approved: 0,
    rejected: 0,
    total: 0,
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [notesByAppId, setNotesByAppId] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Users & Admin Role state
  const [usersList, setUsersList] = useState<AdminUserRow[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Withdrawals state
  const [withdrawals, setWithdrawals] = useState<AdminWithdrawalRow[]>([]);
  const [withdrawalsLoading, setWithdrawalsLoading] = useState(false);
  const [withdrawalFilter, setWithdrawalFilter] = useState<StatusFilter>('ALL');
  const [withdrawalNotes, setWithdrawalNotes] = useState<Record<string, string>>({});
  const [busyWithdrawalId, setBusyWithdrawalId] = useState<string | null>(null);

  // Reviews moderation state
  const [reviewsList, setReviewsList] = useState<AdminReviewRow[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewToDelete, setReviewToDelete] = useState<AdminReviewRow | null>(null);
  const [deletingReview, setDeletingReview] = useState(false);

  // Analytics & Audit Logs state
  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [insightsLoading, setInsightsLoading] = useState(false);

  const loadApplications = useCallback(async () => {
    if (!user?.isAdmin) return;
    setLoading(true);
    try {
      const qs = statusFilter === 'ALL' ? '' : `?status=${statusFilter}`;
      const data = await apiFetch<{
        applications: MentorApplicationSummary[];
        counts: ApplicationCounts;
      }>(`/api/admin/mentor-applications${qs}`);
      setApplications(data.applications);
      setCounts(data.counts);
      setNotesByAppId((prev) => {
        const next = { ...prev };
        for (const app of data.applications) {
          if (next[app.id] === undefined && app.adminNotes) {
            next[app.id] = app.adminNotes;
          }
        }
        return next;
      });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'دریافت فهرست درخواست‌ها ناموفق بود.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, statusFilter, showToast]);

  const loadUsers = useCallback(async () => {
    if (!user?.isAdmin) return;
    setUsersLoading(true);
    try {
      const data = await apiFetch<{ users: AdminUserRow[] }>('/api/admin/users');
      setUsersList(data.users);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'دریافت فهرست کاربران ناموفق بود.', 'error');
    } finally {
      setUsersLoading(false);
    }
  }, [user, showToast]);

  const loadWithdrawals = useCallback(async () => {
    if (!user?.isAdmin) return;
    setWithdrawalsLoading(true);
    try {
      const qs = withdrawalFilter === 'ALL' ? '' : `?status=${withdrawalFilter}`;
      const data = await apiFetch<{ withdrawals: AdminWithdrawalRow[] }>(`/api/admin/withdrawals${qs}`);
      setWithdrawals(data.withdrawals);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'دریافت درخواست‌های برداشت ناموفق بود.', 'error');
    } finally {
      setWithdrawalsLoading(false);
    }
  }, [user, withdrawalFilter, showToast]);

  const loadReviews = useCallback(async () => {
    if (!user?.isAdmin) return;
    setReviewsLoading(true);
    try {
      const data = await apiFetch<{ reviews: AdminReviewRow[] }>('/api/admin/reviews');
      setReviewsList(data.reviews);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'دریافت نظرات ناموفق بود.', 'error');
    } finally {
      setReviewsLoading(false);
    }
  }, [user, showToast]);

  const loadInsights = useCallback(async () => {
    if (!user?.isAdmin) return;
    setInsightsLoading(true);
    try {
      const [analyticsRes, logsRes] = await Promise.all([
        apiFetch<AdminAnalyticsData>('/api/admin/analytics'),
        apiFetch<{ logs: AuditLogItem[] }>('/api/admin/audit-logs?limit=50'),
      ]);
      setAnalytics(analyticsRes);
      setAuditLogs(logsRes.logs);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'دریافت آمار و گزارش‌ها ناموفق بود.', 'error');
    } finally {
      setInsightsLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (adminTab === 'withdrawals') {
      void loadWithdrawals();
    } else if (adminTab === 'reviews') {
      void loadReviews();
    } else if (adminTab === 'insights') {
      void loadInsights();
    }
  }, [adminTab, loadWithdrawals, loadReviews, loadInsights]);

  const adminUsersCount = useMemo(
    () => usersList.filter((u) => u.isAdmin).length,
    [usersList],
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return usersList;
    return usersList.filter(
      (u) => u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
    );
  }, [usersList, userSearch]);

  const handleToggleAdminRole = async (target: AdminUserRow) => {
    const nextAdmin = !target.isAdmin;
    setBusyUserId(target.id);
    try {
      await apiFetch(`/api/admin/users/${target.id}/admin-role`, {
        method: 'PATCH',
        body: JSON.stringify({ isAdmin: nextAdmin }),
      });
      showToast(
        nextAdmin
          ? `دسترسی ادمین به «${target.fullName}» اعطا شد.`
          : `دسترسی ادمین از «${target.fullName}» لغو گردید.`,
        nextAdmin ? 'success' : 'info',
      );
      await loadUsers();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'تغییر سطح دسترسی ناموفق بود.', 'error');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleUserStatus = async (target: AdminUserRow) => {
    const nextStatus = target.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    setBusyUserId(target.id);
    try {
      await apiFetch(`/api/admin/users/${target.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast(
        nextStatus === 'SUSPENDED'
          ? `حساب «${target.fullName}» مسدود شد.`
          : `حساب «${target.fullName}» فعال گردید.`,
        nextStatus === 'SUSPENDED' ? 'info' : 'success',
      );
      await loadUsers();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'تغییر وضعیت حساب ناموفق بود.', 'error');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleWithdrawalAction = async (id: string, action: 'approve' | 'reject') => {
    setBusyWithdrawalId(id);
    try {
      const adminNote = (withdrawalNotes[id] ?? '').trim();
      await apiFetch(`/api/admin/withdrawals/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify(adminNote ? { adminNote } : {}),
      });
      showToast(
        action === 'approve'
          ? 'درخواست برداشت تایید و ثبت شد.'
          : 'درخواست برداشت رد و مبلغ به کیف پول کاربر بازگشت.',
        action === 'approve' ? 'success' : 'info',
      );
      await loadWithdrawals();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'پردازش درخواست برداشت ناموفق بود.', 'error');
    } finally {
      setBusyWithdrawalId(null);
    }
  };

  const confirmDeleteReview = async () => {
    if (!reviewToDelete) return;
    setDeletingReview(true);
    try {
      await apiFetch(`/api/admin/reviews/${reviewToDelete.id}`, {
        method: 'DELETE',
      });
      showToast('نظر حذف و امتیاز منتور به‌روزرسانی شد.', 'info');
      setReviewToDelete(null);
      await loadReviews();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'حذف نظر ناموفق بود.', 'error');
    } finally {
      setDeletingReview(false);
    }
  };

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return applications;
    return applications.filter((app) => {
      const haystack = [
        app.fullName,
        app.email,
        app.phone,
        app.trackingCode,
        app.headline,
        app.province,
        app.city,
        ...app.expertiseTags,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [applications, searchQuery]);

  const handleReview = async (applicationId: string, action: 'approve' | 'reject') => {
    setBusyId(applicationId);
    try {
      const adminNotes = (notesByAppId[applicationId] ?? '').trim();
      await apiFetch(`/api/admin/mentor-applications/${applicationId}/${action}`, {
        method: 'POST',
        body: JSON.stringify(adminNotes ? { adminNotes } : {}),
      });
      showToast(
        action === 'approve'
          ? 'درخواست منتور تایید نهایی شد و پروفایل او اکنون فعال است.'
          : 'درخواست منتور رد شد و نتیجه برای متقاضی ثبت گردید.',
        action === 'approve' ? 'success' : 'info',
      );
      await loadApplications();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'ثبت تصمیم ادمین ناموفق بود.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (authLoading) {
    return <DashboardSkeleton />;
  }

  if (!user) {
    return (
      <main className="max-w-[1000px] mx-auto px-4 py-12">
        <div className="liquid-glass-card rounded-[28px] p-8 text-center space-y-4">
          <h1 className="text-xl font-extrabold text-[#2C1A11]">برای ورود به پنل ادمین وارد حساب کاربری شوید</h1>
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="h-11 px-6 rounded-full bg-[#8EC5FF] hover:bg-[#78B4F5] text-[#2C1A11] font-bold text-xs cursor-pointer"
          >
            ورود به حساب کاربری
          </button>
        </div>
      </main>
    );
  }

  if (!user.isAdmin) {
    return (
      <main className="max-w-[1000px] mx-auto px-4 py-12">
        <div className="liquid-glass-card rounded-[28px] p-8 text-center space-y-3">
          <h1 className="text-xl font-extrabold text-rose-800">دسترسی محدود به ادمین پلتفرم</h1>
          <p className="text-xs sm:text-sm text-[#5E4131]">
            این بخش فقط برای حساب‌های دارای دسترسی مدیریت پیرو جهت بررسی و تایید درخواست‌های مربی‌گری در دسترس است.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-20 py-8 md:py-10 space-y-6">
      {/* Header & KPI Strip */}
      <section className="liquid-glass-card rounded-[28px] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EFE3D5] border border-[#DFCFC0] text-[11px] font-bold text-[#2C1A11]">
            پنل مدیریت و احراز صلاحیت مربیان پیرو
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#2C1A11]">
            بررسی، تماس و تایید درخواست‌های منتورشیپ
          </h1>
          <p className="text-xs sm:text-sm text-[#5E4131]">
            پیش از فعال‌سازی پروفایل منتورها در لیست عمومی، سوابق تخصصی و اطلاعات تماس آن‌ها را بررسی و تایید کنید.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="bg-white border border-amber-300 rounded-[18px] px-4 py-2.5 text-center min-w-[115px]">
            <span className="text-[10.5px] text-[#5E4131] block">در انتظار بررسی</span>
            <span className="text-lg font-black text-amber-700">{toPersianDigits(counts.pending)}</span>
          </div>
          <div className="bg-white border border-emerald-200 rounded-[18px] px-4 py-2.5 text-center min-w-[115px]">
            <span className="text-[10.5px] text-[#5E4131] block">تاییدشده</span>
            <span className="text-lg font-black text-emerald-700">{toPersianDigits(counts.approved)}</span>
          </div>
          <div className="bg-white border border-rose-200 rounded-[18px] px-4 py-2.5 text-center min-w-[115px]">
            <span className="text-[10.5px] text-[#5E4131] block">ردشده</span>
            <span className="text-lg font-black text-rose-700">{toPersianDigits(counts.rejected)}</span>
          </div>
          <div className="bg-white border border-[#DFCFC0] rounded-[18px] px-4 py-2.5 text-center min-w-[115px]">
            <span className="text-[10.5px] text-[#5E4131] block">کل پرونده‌ها</span>
            <span className="text-lg font-black text-[#2C1A11]">{toPersianDigits(counts.total)}</span>
          </div>
        </div>
      </section>

      {/* Main Admin Section Switcher */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setAdminTab('applications')}
          className={`h-11 px-5 rounded-2xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-2 ${
            adminTab === 'applications'
              ? 'bg-[#2C1A11] text-white border-[#2C1A11] shadow-sm'
              : 'bg-white/80 hover:bg-white text-[#5E4131] border-[#DFCFC0]'
          }`}
        >
          <span>درخواست‌های منتورشیپ</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
              adminTab === 'applications' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-900'
            }`}
          >
            {toPersianDigits(counts.pending)} در انتظار
          </span>
        </button>

        <button
          type="button"
          onClick={() => setAdminTab('users')}
          className={`h-11 px-5 rounded-2xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-2 ${
            adminTab === 'users'
              ? 'bg-[#2C1A11] text-white border-[#2C1A11] shadow-sm'
              : 'bg-white/80 hover:bg-white text-[#5E4131] border-[#DFCFC0]'
          }`}
        >
          <span>مدیریت کاربران و ادمین‌ها</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
              adminTab === 'users' ? 'bg-white/20 text-white' : 'bg-[#EFE3D5] text-[#2C1A11]'
            }`}
          >
            {toPersianDigits(adminUsersCount)} ادمین فعال
          </span>
        </button>

        <button
          type="button"
          onClick={() => setAdminTab('withdrawals')}
          className={`h-11 px-5 rounded-2xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-2 ${
            adminTab === 'withdrawals'
              ? 'bg-[#2C1A11] text-white border-[#2C1A11] shadow-sm'
              : 'bg-white/80 hover:bg-white text-[#5E4131] border-[#DFCFC0]'
          }`}
        >
          <span>درخواست‌های برداشت</span>
        </button>

        <button
          type="button"
          onClick={() => setAdminTab('reviews')}
          className={`h-11 px-5 rounded-2xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-2 ${
            adminTab === 'reviews'
              ? 'bg-[#2C1A11] text-white border-[#2C1A11] shadow-sm'
              : 'bg-white/80 hover:bg-white text-[#5E4131] border-[#DFCFC0]'
          }`}
        >
          <span>مدیریت نظرات</span>
        </button>

        <button
          type="button"
          onClick={() => setAdminTab('insights')}
          className={`h-11 px-5 rounded-2xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-2 ${
            adminTab === 'insights'
              ? 'bg-[#2C1A11] text-white border-[#2C1A11] shadow-sm'
              : 'bg-white/80 hover:bg-white text-[#5E4131] border-[#DFCFC0]'
          }`}
        >
          <span>آمار و لاگ ممیزی</span>
        </button>
      </div>

      <div key={adminTab} className="animate-panel-enter">
        {adminTab === 'applications' ? (
        <>
          {/* Filter & Search Toolbar */}
      <section className="liquid-glass-card rounded-[24px] p-4 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'ALL', label: `همه (${toPersianDigits(counts.total)})` },
              { key: 'PENDING', label: `در انتظار بررسی (${toPersianDigits(counts.pending)})` },
              { key: 'APPROVED', label: `تاییدشده (${toPersianDigits(counts.approved)})` },
              { key: 'REJECTED', label: `ردشده (${toPersianDigits(counts.rejected)})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`h-9 px-4 rounded-full text-xs font-bold border transition cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-[#2C1A11] text-white border-[#2C1A11]'
                  : 'bg-white hover:bg-[#F2E8DA] text-[#5E4131] border-[#DFCFC0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجو با نام، موبایل، کد پیگیری یا تخصص..."
            className="w-full md:w-72 h-10 px-3.5 rounded-full bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11]"
          />
          <button
            type="button"
            onClick={() => void loadApplications()}
            className="h-10 px-4 rounded-full bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] cursor-pointer shrink-0"
          >
            به‌روزرسانی
          </button>
        </div>
      </section>

      {/* Applications List */}
      <section className="space-y-4">
        {loading ? (
          <AdminApplicationsSkeleton count={3} />
        ) : filteredApplications.length === 0 ? (
          <div className="liquid-glass-card rounded-[24px] p-8 text-center text-xs sm:text-sm text-[#5E4131]">
            درخواستی با فیلتر فعلی یافت نشد.
          </div>
        ) : (
          filteredApplications.map((app) => {
            const meta = statusMeta(app.status);
            const companyLabel = COMPANY_LABEL_MAP[app.companySelect] || app.companySelect;
            const expLabel = EXPERIENCE_LABELS[app.experienceYears] || app.experienceYears;

            return (
              <article
                key={app.id}
                className="liquid-glass-card rounded-[28px] p-6 space-y-5 border border-white/80"
              >
                {/* Top Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DFCFC0]/70 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base sm:text-lg font-extrabold text-[#2C1A11]">{app.fullName}</h2>
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${meta.badge}`}>
                        {meta.label}
                      </span>
                      <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-white border border-[#DFCFC0] text-[#2C1A11]">
                        {app.trackingCode}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-[#5E4131]">{app.headline}</p>
                  </div>

                  <div className="text-left text-[11px] text-[#5E4131] space-y-0.5">
                    <div>تاریخ ثبت: {formatJalaliDate(app.createdAt)}</div>
                    <div className="font-black text-[#2C1A11]">
                      تعرفه پیشنهادی: {formatToman(app.baseSessionRate, app.currency)} ({toPersianDigits(app.defaultDurationMinutes)} دقیقه)
                    </div>
                  </div>
                </div>

                {/* Contact Info Grid for Admin Calling */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="bg-white border border-[#DFCFC0] rounded-[16px] p-3">
                    <span className="text-[10.5px] text-[#5E4131] block mb-0.5">شماره تماس متقاضی</span>
                    {app.phone ? (
                      <a
                        href={`tel:${app.phone}`}
                        dir="ltr"
                        className="font-mono font-bold text-[#2C1A11] hover:underline inline-block"
                      >
                        {app.phone}
                      </a>
                    ) : (
                      <span className="text-[#5E4131]">ثبت نشده</span>
                    )}
                  </div>

                  <div className="bg-white border border-[#DFCFC0] rounded-[16px] p-3">
                    <span className="text-[10.5px] text-[#5E4131] block mb-0.5">ایمیل کاری</span>
                    <a
                      href={`mailto:${app.email}`}
                      dir="ltr"
                      className="font-mono font-bold text-[#2C1A11] hover:underline block truncate text-right"
                    >
                      {app.email}
                    </a>
                  </div>

                  <div className="bg-white border border-[#DFCFC0] rounded-[16px] p-3">
                    <span className="text-[10.5px] text-[#5E4131] block mb-0.5">موقعیت مکانی</span>
                    <span className="font-bold text-[#2C1A11]">
                      {[app.province, app.city].filter(Boolean).join(' • ') || 'ثبت نشده'}
                    </span>
                  </div>

                  <div className="bg-white border border-[#DFCFC0] rounded-[16px] p-3">
                    <span className="text-[10.5px] text-[#5E4131] block mb-0.5">سابقه و سازمان</span>
                    <span className="font-bold text-[#2C1A11] block truncate">
                      {[expLabel, companyLabel, app.companyDetail].filter(Boolean).join(' • ') || 'ثبت نشده'}
                    </span>
                  </div>
                </div>

                {/* Bio, Links & Expertise */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7 bg-[#FBF8F4] border border-[#DFCFC0] rounded-[18px] p-4 space-y-2.5">
                    <div className="text-xs font-bold text-[#2C1A11]">بیوگرافی حرفه‌ای:</div>
                    <p className="text-xs text-[#5E4131] leading-[1.85] whitespace-pre-line">{app.biography}</p>
                    {app.customTopic && (
                      <p className="text-[11px] font-bold text-[#2C1A11] pt-1">
                        موضوع پیشنهادی جلسات: <span className="font-medium text-[#5E4131]">{app.customTopic}</span>
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {app.expertiseTags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#F3F8FF] border border-[#8EC5FF] text-[#2C1A11]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-5 bg-white border border-[#DFCFC0] rounded-[18px] p-4 space-y-2.5 text-xs">
                    <div className="font-bold text-[#2C1A11]">لینک‌های تایید اعتبار و اتاق جلسه:</div>
                    <div className="space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#5E4131]">لینکدین:</span>
                        {app.linkedinUrl ? (
                          <a
                            href={app.linkedinUrl}
                            target="_blank"
                            rel="noreferrer"
                            dir="ltr"
                            className="font-mono text-sky-700 hover:underline truncate max-w-[230px]"
                          >
                            {app.linkedinUrl}
                          </a>
                        ) : (
                          <span className="text-[#5E4131]">—</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#5E4131]">گیت‌هاب:</span>
                        {app.githubUrl ? (
                          <a
                            href={app.githubUrl}
                            target="_blank"
                            rel="noreferrer"
                            dir="ltr"
                            className="font-mono text-sky-700 hover:underline truncate max-w-[230px]"
                          >
                            {app.githubUrl}
                          </a>
                        ) : (
                          <span className="text-[#5E4131]">—</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#5E4131]">وبلاگ فنی:</span>
                        {app.blogUrl ? (
                          <a
                            href={app.blogUrl}
                            target="_blank"
                            rel="noreferrer"
                            dir="ltr"
                            className="font-mono text-sky-700 hover:underline truncate max-w-[230px]"
                          >
                            {app.blogUrl}
                          </a>
                        ) : (
                          <span className="text-[#5E4131]">—</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#5E4131]">اتاق جلسه:</span>
                        <a
                          href={app.defaultMeetingUrl}
                          target="_blank"
                          rel="noreferrer"
                          dir="ltr"
                          className="font-mono text-sky-700 hover:underline truncate max-w-[230px]"
                        >
                          {app.defaultMeetingUrl}
                        </a>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Admin Decision & Contact Notes */}
                {app.status !== 'APPROVED' ? (
                  <div className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[20px] p-4 space-y-3">
                    <label className="block text-xs font-bold text-[#2C1A11]">
                      یادداشت ادمین (نتیجه تماس تلفنی با منتور، نکات ارزیابی یا دلیل رد درخواست):
                    </label>
                    <textarea
                      rows={2}
                      value={notesByAppId[app.id] ?? ''}
                      onChange={(e) => setNotesByAppId((prev) => ({ ...prev, [app.id]: e.target.value }))}
                      placeholder="مثال: تماس تلفنی انجام شد، سوابق فنی تایید گردید و آماده شروع منتورشیپ است..."
                      className="w-full p-3 rounded-[14px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11]"
                    />
                    <div className="flex flex-wrap items-center justify-end gap-2.5">
                      {app.status === 'PENDING' && (
                        <button
                          type="button"
                          disabled={busyId === app.id}
                          onClick={() => void handleReview(app.id, 'reject')}
                          className="h-10 px-5 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          رد درخواست
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === app.id}
                        onClick={() => void handleReview(app.id, 'approve')}
                        className="h-10 px-6 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs disabled:opacity-50"
                      >
                        {busyId === app.id ? 'در حال ثبت...' : 'تایید نهایی و فعال‌سازی منتور'}
                      </button>
                    </div>
                  </div>
                ) : (
                  app.adminNotes && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-[16px] p-3 text-xs text-emerald-900 font-medium">
                      <strong className="font-bold">یادداشت تایید ادمین:</strong> {app.adminNotes}
                    </div>
                  )
                )}
              </article>
            );
          })
        )}
      </section>
        </>
      ) : adminTab === 'users' ? (
        <section className="space-y-4">
          <div className="liquid-glass-card rounded-[24px] p-4 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold text-[#2C1A11]">
              <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#DFCFC0]">
                کل کاربران: {toPersianDigits(usersList.length)}
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-300 text-amber-900">
                ادمین‌های فعال: {toPersianDigits(adminUsersCount)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="جستجوی کاربر با نام یا ایمیل..."
                className="w-full md:w-72 h-10 px-3.5 rounded-full bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11]"
              />
              <button
                type="button"
                onClick={() => void loadUsers()}
                className="h-10 px-4 rounded-full bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] cursor-pointer shrink-0"
              >
                به‌روزرسانی
              </button>
            </div>
          </div>

          {usersLoading ? (
            <AdminUsersSkeleton count={5} />
          ) : filteredUsers.length === 0 ? (
            <div className="liquid-glass-card rounded-[24px] p-8 text-center text-xs sm:text-sm text-[#5E4131]">
              کاربری با این مشخصات یافت نشد.
            </div>
          ) : (
            <div className="liquid-glass-card rounded-[24px] overflow-hidden divide-y divide-[#DFCFC0]/70">
              {filteredUsers.map((row) => {
                const isSelf = row.id === user.id;
                const isSuspended = row.status === 'SUSPENDED';
                return (
                  <div
                    key={row.id}
                    className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-5 py-4 sm:px-6 hover:bg-white/70 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-[#2C1A11] text-[#F2E8DA] flex items-center justify-center font-bold text-xs shrink-0">
                        {getMonogram(row.fullName)}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-[#2C1A11] truncate">
                            {row.fullName}
                          </span>
                          {isSuspended && (
                            <span className="px-2.5 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-rose-800 text-[10.5px] font-bold">
                              مسدودشده
                            </span>
                          )}
                          {row.isAdmin && (
                            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-950 text-[10.5px] font-bold">
                              ادمین
                            </span>
                          )}
                          {row.isMentorEnabled && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F3F8FF] border border-[#8EC5FF] text-[#2C1A11] text-[10.5px] font-bold">
                              منتور
                            </span>
                          )}
                          {row.isMenteeEnabled && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#EFE3D5] border border-[#DFCFC0] text-[#5E4131] text-[10.5px] font-bold">
                              منتی
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#5E4131]">
                          <span dir="ltr" className="font-mono">
                            {row.email}
                          </span>
                          {row.createdAt && (
                            <span>عضویت: {formatJalaliDate(row.createdAt)}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                      {isSelf ? (
                        <span className="h-9 px-4 rounded-full bg-[#EFE3D5] border border-[#DFCFC0] text-[#5E4131] text-xs font-bold inline-flex items-center">
                          حساب فعلی شما
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busyUserId === row.id}
                            onClick={() => void handleToggleUserStatus(row)}
                            className={`h-9 px-4 rounded-full border text-xs font-bold cursor-pointer disabled:opacity-50 ${
                              isSuspended
                                ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
                                : 'bg-white hover:bg-rose-50 border-[#DFCFC0] hover:border-rose-200 text-rose-700'
                            }`}
                          >
                            {isSuspended ? 'رفع مسدودیت' : 'مسدودسازی'}
                          </button>

                          {row.isAdmin ? (
                            <button
                              type="button"
                              disabled={busyUserId === row.id}
                              onClick={() => void handleToggleAdminRole(row)}
                              className="h-9 px-4 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              {busyUserId === row.id ? 'در حال اعمال...' : 'لغو دسترسی ادمین'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyUserId === row.id}
                              onClick={() => void handleToggleAdminRole(row)}
                              className="h-9 px-5 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white text-xs font-bold cursor-pointer disabled:opacity-50 shadow-2xs"
                            >
                              {busyUserId === row.id ? 'در حال اعمال...' : '+ اعطای دسترسی ادمین'}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : adminTab === 'withdrawals' ? (
        <section className="space-y-4">
          <div className="liquid-glass-card rounded-[24px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: 'ALL', label: 'همه' },
                  { key: 'PENDING', label: 'در انتظار تایید' },
                  { key: 'APPROVED', label: 'تاییدشده' },
                  { key: 'REJECTED', label: 'ردشده' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setWithdrawalFilter(tab.key)}
                  className={`h-9 px-4 rounded-full text-xs font-bold border transition cursor-pointer ${
                    withdrawalFilter === tab.key
                      ? 'bg-[#2C1A11] text-white border-[#2C1A11]'
                      : 'bg-white hover:bg-[#F2E8DA] text-[#5E4131] border-[#DFCFC0]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void loadWithdrawals()}
              className="h-9 px-4 rounded-full bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] cursor-pointer"
            >
              به‌روزرسانی
            </button>
          </div>

          {withdrawalsLoading ? (
            <AdminUsersSkeleton count={4} />
          ) : withdrawals.length === 0 ? (
            <div className="liquid-glass-card rounded-[24px] p-8 text-center text-xs sm:text-sm text-[#5E4131]">
              درخواست برداشتی در این بخش یافت نشد.
            </div>
          ) : (
            <div className="space-y-4">
              {withdrawals.map((wd) => (
                <article
                  key={wd.id}
                  className="liquid-glass-card rounded-[24px] p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-black text-[#2C1A11]">
                          {formatToman(wd.amount)}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            wd.status === 'APPROVED'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : wd.status === 'REJECTED'
                                ? 'bg-rose-50 border-rose-200 text-rose-800'
                                : 'bg-amber-50 border-amber-300 text-amber-900'
                          }`}
                        >
                          {wd.status === 'APPROVED'
                            ? 'تاییدشده'
                            : wd.status === 'REJECTED'
                              ? 'ردشده'
                              : 'در انتظار تایید'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#5E4131]">
                        <span className="font-bold text-[#2C1A11]">
                          {wd.userFullName || wd.accountHolderName}
                        </span>
                        {wd.userEmail && (
                          <span dir="ltr" className="font-mono text-[11px]">
                            {wd.userEmail}
                          </span>
                        )}
                        <span>صاحب حساب: {wd.accountHolderName}</span>
                      </div>
                    </div>

                    <div className="text-left space-y-1">
                      <p dir="ltr" className="font-mono text-xs font-bold text-[#2C1A11]">
                        {wd.iban}
                      </p>
                      <p className="text-[11px] text-[#5E4131]">
                        {formatJalaliDate(wd.createdAt)} • {formatTehranTime(wd.createdAt)}
                      </p>
                    </div>
                  </div>

                  {wd.status === 'PENDING' ? (
                    <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5 pt-2 border-t border-[#DFCFC0]/60">
                      <input
                        type="text"
                        value={withdrawalNotes[wd.id] ?? ''}
                        onChange={(e) =>
                          setWithdrawalNotes((prev) => ({ ...prev, [wd.id]: e.target.value }))
                        }
                        placeholder="یادداشت ادمین یا شماره پیگیری پایا (اختیاری)..."
                        className="flex-1 h-10 px-3.5 rounded-[12px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11]"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyWithdrawalId === wd.id}
                          onClick={() => void handleWithdrawalAction(wd.id, 'approve')}
                          className="h-10 px-4 rounded-[12px] bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                        >
                          تایید و واریز
                        </button>
                        <button
                          type="button"
                          disabled={busyWithdrawalId === wd.id}
                          onClick={() => void handleWithdrawalAction(wd.id, 'reject')}
                          className="h-10 px-4 rounded-[12px] bg-rose-50 hover:bg-rose-100 disabled:opacity-50 border border-rose-200 text-rose-700 text-xs font-bold cursor-pointer"
                        >
                          رد و بازگشت وجه
                        </button>
                      </div>
                    </div>
                  ) : (
                    wd.adminNote && (
                      <p className="text-xs text-[#5E4131] bg-white/80 rounded-[12px] px-3.5 py-2 border border-[#DFCFC0]">
                        <strong>یادداشت ادمین:</strong> {wd.adminNote}
                      </p>
                    )
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : adminTab === 'reviews' ? (
        <section className="space-y-4">
          <div className="liquid-glass-card rounded-[24px] p-4 sm:p-5 flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-[#2C1A11]">
              کل نظرات ثبت‌شده: {toPersianDigits(reviewsList.length)}
            </span>
            <button
              type="button"
              onClick={() => void loadReviews()}
              className="h-9 px-4 rounded-full bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] cursor-pointer"
            >
              به‌روزرسانی
            </button>
          </div>

          {reviewsLoading ? (
            <AdminUsersSkeleton count={4} />
          ) : reviewsList.length === 0 ? (
            <div className="liquid-glass-card rounded-[24px] p-8 text-center text-xs sm:text-sm text-[#5E4131]">
              هنوز نظری در پلتفرم ثبت نشده است.
            </div>
          ) : (
            <div className="space-y-3">
              {reviewsList.map((rev) => (
                <article
                  key={rev.id}
                  className="liquid-glass-card rounded-[22px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-950 font-black">
                        ★ {toPersianDigits(rev.starRating)} از ۵
                      </span>
                      <span className="font-bold text-[#2C1A11]">
                        {rev.menteeFullName} ← منتور: {rev.mentorFullName}
                      </span>
                      <span className="text-[11px] text-[#5E4131]">
                        {formatJalaliDate(rev.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#5E4131] leading-relaxed">
                      {rev.commentText || 'بدون متن توضیحی'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReviewToDelete(rev)}
                    className="h-9 px-4 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold cursor-pointer shrink-0 self-start sm:self-center"
                  >
                    حذف نظر
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-5">
          {insightsLoading || !analytics ? (
            <AdminUsersSkeleton count={4} />
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="liquid-glass-card rounded-[22px] p-5 space-y-1.5">
                  <span className="text-xs font-bold text-[#5E4131]">وضعیت کاربران</span>
                  <p className="text-2xl font-black text-[#2C1A11]">
                    {toPersianDigits(analytics.users.total)} کاربر
                  </p>
                  <p className="text-[11px] text-[#5E4131]">
                    {toPersianDigits(analytics.users.mentors)} منتور •{' '}
                    {toPersianDigits(analytics.users.suspended)} مسدودشده
                  </p>
                </div>

                <div className="liquid-glass-card rounded-[22px] p-5 space-y-1.5">
                  <span className="text-xs font-bold text-[#5E4131]">آمار جلسات</span>
                  <p className="text-2xl font-black text-[#2C1A11]">
                    {toPersianDigits(analytics.bookings.completed)} تکمیل‌شده
                  </p>
                  <p className="text-[11px] text-[#5E4131]">
                    {toPersianDigits(analytics.bookings.confirmed)} تاییدشده •{' '}
                    {toPersianDigits(analytics.bookings.cancelled)} لغوشده
                  </p>
                </div>

                <div className="liquid-glass-card rounded-[22px] p-5 space-y-1.5">
                  <span className="text-xs font-bold text-[#5E4131]">گردش مالی و درآمد پلتفرم</span>
                  <p className="text-xl font-black text-emerald-800">
                    {formatToman(analytics.financials.platformRevenue)}
                  </p>
                  <p className="text-[11px] text-[#5E4131]">
                    کل حجم جلسات: {formatToman(analytics.financials.grossSessionVolume)}
                  </p>
                </div>

                <div className="liquid-glass-card rounded-[22px] p-5 space-y-1.5">
                  <span className="text-xs font-bold text-[#5E4131]">برداشت‌های باز و نظرات</span>
                  <p className="text-xl font-black text-[#2C1A11]">
                    {toPersianDigits(analytics.financials.pendingWithdrawalsCount)} برداشت معلق
                  </p>
                  <p className="text-[11px] text-[#5E4131]">
                    میانگین امتیاز: {toPersianDigits(analytics.reviews.averageRating.toFixed(1))} از{' '}
                    {toPersianDigits(analytics.reviews.total)} نظر
                  </p>
                </div>
              </div>

              <div className="liquid-glass-card rounded-[24px] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm sm:text-base font-extrabold text-[#2C1A11]">
                    گزارش ممیزی عملیات حساس (Audit Logs)
                  </h3>
                  <button
                    type="button"
                    onClick={() => void loadInsights()}
                    className="h-9 px-4 rounded-full bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] cursor-pointer"
                  >
                    به‌روزرسانی
                  </button>
                </div>

                {auditLogs.length === 0 ? (
                  <p className="text-xs text-[#5E4131]">هنوز رخداد ممیزی ثبت نشده است.</p>
                ) : (
                  <div className="divide-y divide-[#DFCFC0]/70">
                    {auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-extrabold text-[#2C1A11]">
                              {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                            </span>
                            <span className="text-[11px] text-[#5E4131]">
                              توسط {log.actor_name || log.actor_email || 'سیستم'}
                            </span>
                          </div>
                          {log.ip_address && (
                            <span dir="ltr" className="font-mono text-[10.5px] text-[#5E4131]">
                              IP: {log.ip_address}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[#5E4131] shrink-0">
                          {formatJalaliDate(log.created_at)} • {formatTehranTime(log.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
        )}
      </div>

      {reviewToDelete && (
        <ConfirmModal
          title="حذف نظر کاربر"
          description={`آیا از حذف نظر «${reviewToDelete.menteeFullName}» برای منتور «${reviewToDelete.mentorFullName}» اطمینان دارید؟ امتیاز منتور پس از حذف مجدداً محاسبه می‌شود.`}
          confirmLabel="حذف قطعی نظر"
          tone="danger"
          busy={deletingReview}
          onClose={() => setReviewToDelete(null)}
          onConfirm={() => void confirmDeleteReview()}
        />
      )}
    </main>
  );
}
