import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { AuthModal } from './components/AuthModal';
import { LogoutModal } from './components/LogoutModal';
import { Navbar } from './components/Navbar';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { AdminPage } from './pages/AdminPage';
import { BecomeMentorPage } from './pages/BecomeMentorPage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { MentorDetailPage } from './pages/MentorDetailPage';
import { MentorsPage } from './pages/MentorsPage';
import { MockGatewayPage } from './pages/MockGatewayPage';

function ToastBanner() {
  const { toast, dismissToast } = useAuth();
  if (!toast) return null;

  const styles =
    toast.type === 'error'
      ? {
          card: 'bg-rose-50/95 border-rose-200 text-rose-900',
          iconWrap: 'bg-rose-100 text-rose-700',
          closeBtn: 'text-rose-600 hover:bg-rose-100',
          label: 'خطا',
        }
      : toast.type === 'info'
        ? {
            card: 'bg-[#2C1A11]/95 border-[#5E4131] text-[#FBF8F4]',
            iconWrap: 'bg-[#8EC5FF]/20 text-[#8EC5FF]',
            closeBtn: 'text-[#DFCFC0] hover:bg-white/10',
            label: 'اطلاعیه',
          }
        : {
            card: 'bg-emerald-50/95 border-emerald-200 text-emerald-900',
            iconWrap: 'bg-emerald-100 text-emerald-700',
            closeBtn: 'text-emerald-700 hover:bg-emerald-100',
            label: 'موفقیت',
          };

  return (
    <div
      key={toast.id}
      role="status"
      aria-live="polite"
      dir="rtl"
      className={`fixed top-20 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-md rounded-[20px] px-4 py-3 shadow-2xl border backdrop-blur-md flex items-center justify-between gap-3 animate-toast-enter ${styles.card}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          aria-hidden="true"
          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${styles.iconWrap}`}
        >
          {toast.type === 'error' ? (
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v4m0 4h.01" strokeLinecap="round" />
            </svg>
          ) : toast.type === 'info' ? (
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 16v-4m0-4h.01" strokeLinecap="round" />
            </svg>
          ) : (
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold opacity-75 leading-none mb-1">{styles.label}</p>
          <p className="text-xs sm:text-sm font-bold leading-snug break-words">{toast.message}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={dismissToast}
        aria-label="بستن اعلان"
        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${styles.closeBtn}`}
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

function NotFoundPage() {
  return (
    <main className="max-w-xl mx-auto px-4 py-16">
      <div className="liquid-glass-card-frame rounded-[32px] p-8 sm:p-10 text-center space-y-5">
        <div className="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-[#EFE3D5] border border-[#DFCFC0] text-xs font-extrabold text-[#2C1A11]">
          ۴۰۴
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#2C1A11]">صفحه مورد نظر پیدا نشد</h1>
        <p className="text-xs sm:text-sm text-[#5E4131] leading-relaxed">
          نشانی واردشده وجود ندارد یا جابه‌جا شده است. می‌توانید به صفحه اصلی یا فهرست منتورهای پیرو برگردید.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Link
            to="/"
            className="h-11 px-6 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white text-xs font-bold inline-flex items-center justify-center shadow-xs"
          >
            بازگشت به صفحه اصلی
          </Link>
          <Link
            to="/mentors"
            className="h-11 px-6 rounded-full bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-[#2C1A11] text-xs font-bold inline-flex items-center justify-center"
          >
            مشاهده منتورها
          </Link>
        </div>
      </div>
    </main>
  );
}

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <div key={location.pathname} className="animate-page-enter">
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/mentors" element={<MentorsPage />} />
        <Route path="/mentors/:mentorId" element={<MentorDetailPage />} />
        <Route path="/become-mentor" element={<BecomeMentorPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/checkout" element={<MockGatewayPage />} />
        <Route path="/mock-gateway/checkout" element={<MockGatewayPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
        <ToastBanner />
        <AuthModal />
        <LogoutModal />
        <AnimatedRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
