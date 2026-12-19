import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { apiFetch, getMonogram, toPersianDigits } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { acquireScrollLock, isScrollLocked } from './ModalPortal';
import { NotificationItem, NotificationsModal } from './NotificationsModal';

function NotificationBellButton({
  unreadCount,
  onClick,
}: {
  unreadCount: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="اعلان‌ها"
      className="relative w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full bg-white/85 hover:bg-[#F2E8DA] border border-[#DFCFC0] text-[#2C1A11] flex items-center justify-center transition-colors shadow-2xs cursor-pointer shrink-0"
    >
      <svg className="w-4 h-4 sm:w-[18px] sm:h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
      {unreadCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center border-2 border-white shadow-xs">
          {unreadCount > 9 ? `${toPersianDigits(9)}+` : toPersianDigits(unreadCount)}
        </span>
      )}
    </button>
  );
}

export function Navbar() {
  const { user, activeMode, switchMode, openAuthModal, openLogoutModal } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isDashboard = location.pathname.startsWith('/dashboard');

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [navHidden, setNavHidden] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [markingAllNotifications, setMarkingAllNotifications] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const lastScrollYRef = useRef(0);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    setNotificationsLoading(true);
    try {
      const data = await apiFetch<{ notifications: NotificationItem[]; unreadCount: number }>(
        '/api/notifications',
      );
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // Silent refresh
    } finally {
      setNotificationsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      setNotificationsOpen(false);
      return;
    }
    void fetchNotifications();
    const interval = window.setInterval(() => {
      void fetchNotifications();
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [user, location.pathname, fetchNotifications]);

  const handleOpenNotifications = () => {
    setNotificationsOpen(true);
    void fetchNotifications();
  };

  const handleReadOneNotification = async (item: NotificationItem) => {
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        const res = await apiFetch<{ unreadCount: number }>(`/api/notifications/${item.id}/read`, {
          method: 'POST',
        });
        setUnreadCount(res.unreadCount);
      } catch {
        void fetchNotifications();
      }
    }
    if (item.linkUrl) {
      setNotificationsOpen(false);
      navigate(item.linkUrl);
    }
  };

  const handleReadAllNotifications = async () => {
    setMarkingAllNotifications(true);
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      void fetchNotifications();
    } finally {
      setMarkingAllNotifications(false);
    }
  };

  useEffect(() => {
    const handleDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('click', handleDocClick);
    return () => document.removeEventListener('click', handleDocClick);
  }, []);

  // Lock background scroll while mobile nav drawer is open and close on Escape / desktop resize
  useEffect(() => {
    if (!mobileMenuOpen) return;
    setNavHidden(false);
    const releaseLock = acquireScrollLock();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 768) setMobileMenuOpen(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [mobileMenuOpen]);

  // Reset navbar visibility and mobile menu on route navigation
  useEffect(() => {
    setNavHidden(false);
    setMobileMenuOpen(false);
    lastScrollYRef.current = window.scrollY || 0;
  }, [location.pathname]);

  // Hide navbar on scroll down, reveal smoothly from top on scroll up
  useEffect(() => {
    const SCROLL_THRESHOLD = 10;
    lastScrollYRef.current = window.scrollY || 0;

    const handleScroll = () => {
      if (mobileMenuOpen || dropdownOpen || notificationsOpen || isScrollLocked()) {
        setNavHidden(false);
        return;
      }

      const currentScrollY = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
      if (currentScrollY <= 25) {
        setNavHidden(false);
        lastScrollYRef.current = currentScrollY;
        return;
      }

      const delta = currentScrollY - lastScrollYRef.current;
      if (delta > SCROLL_THRESHOLD && currentScrollY > 64) {
        setNavHidden(true);
        lastScrollYRef.current = currentScrollY;
      } else if (delta < -SCROLL_THRESHOLD) {
        setNavHidden(false);
        lastScrollYRef.current = currentScrollY;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [mobileMenuOpen, dropdownOpen, notificationsOpen]);

  const handleLogout = () => {
    setDropdownOpen(false);
    setMobileMenuOpen(false);
    openLogoutModal();
  };

  const handleModeToggle = async (mode: 'MENTEE' | 'MENTOR') => {
    try {
      await switchMode(mode);
      if (!isDashboard) navigate('/dashboard');
    } catch {
      navigate('/become-mentor');
    }
  };

  const scrollToSection = (hash: string) => {
    setMobileMenuOpen(false);
    if (location.pathname !== '/') {
      navigate(`/${hash}`);
      return;
    }
    const id = hash.replace('#', '');
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      {/* Subtle Ambient Glows */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10">
        <div className="absolute left-[-80px] top-[100px] w-[600px] h-[600px] bg-[#8EC5FF]/20 rounded-full blur-[140px]" />
        <div className="absolute right-[-60px] top-[40px] w-[500px] h-[500px] bg-white/70 rounded-full blur-[120px]" />
      </div>

      <header
        className={`fixed top-0 inset-x-0 z-50 pt-3 px-4 md:pt-0 md:px-0 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none ${
          navHidden && !mobileMenuOpen ? '-translate-y-full opacity-0' : 'translate-y-0 opacity-100'
        }`}
      >
        <div className="mx-auto w-full max-w-md md:max-w-none relative pointer-events-auto">
          <nav
            className={`navbar-liquid-surface navbar-mobile-island navbar-desktop-full mx-auto h-[60px] md:h-[68px] w-full transition-all flex items-center justify-between ${
              mobileMenuOpen ? 'menu-open' : ''
            }`}
          >
            <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 md:px-8 lg:px-20 flex items-center justify-between">
              {/* Column 1 (Right in RTL): Brand Logo Lockup */}
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <Link to="/" className="flex items-center gap-2 sm:gap-3 group" title="پیرو • Peyroo">
                  <img
                    src="/brand/peyroo_logo_cropped_transparent.svg"
                    alt="پیرو • Peyroo"
                    className="h-7 sm:h-8 md:h-9 w-auto object-contain transition-transform group-hover:scale-105 shrink-0"
                  />
                  {isDashboard ? (
                    <span className="text-[10px] font-bold text-[#5E4131] px-2 py-0.5 rounded-full bg-[#EFE3D5]/80 border border-[#DFCFC0] hidden sm:inline-block">
                      میز کار مهندسی
                    </span>
                  ) : (
                    <span className="text-[12px] font-medium text-[#5E4131] hidden lg:inline border-r border-[#DFCFC0] pr-3 mr-1">
                      مربی‌گری تخصصی نرم‌افزار
                    </span>
                  )}
                </Link>

                {isDashboard && (
                  <>
                    <span className="text-[#DFCFC0] hidden lg:inline">|</span>
                    <Link
                      to="/"
                      className="hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E4131] hover:text-[#2C1A11] transition-colors"
                    >
                      <svg className="w-3.5 h-3.5 rotate-180" viewBox="0 0 20 20" fill="currentColor">
                        <path
                          fillRule="evenodd"
                          d="M12.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-2.293-2.293a1 1 0 010-1.414z"
                          clipRule="evenodd"
                        />
                      </svg>
                      <span>بازگشت به کاوش منتورها و صفحه اصلی</span>
                    </Link>
                  </>
                )}
              </div>

              {/* Column 2 (Center - Desktop & iPad View for Landing/Portal) */}
              {!isDashboard && (
                <div className="hidden md:flex items-center gap-7 lg:gap-10 text-[13.5px] font-medium text-[#2C1A11]/90">
                  <Link
                    to="/mentors"
                    className={`hover:text-[#2C1A11] transition-colors py-1 ${
                      location.pathname.startsWith('/mentors') ? 'font-extrabold text-[#2C1A11]' : ''
                    }`}
                  >
                    جستجوی منتورها
                  </Link>
                  <Link
                    to="/become-mentor"
                    className={`hover:text-[#2C1A11] transition-colors py-1 inline-flex items-center gap-1.5 ${
                      location.pathname === '/become-mentor' ? 'font-extrabold text-[#2C1A11]' : 'font-bold text-[#2C1A11]'
                    }`}
                  >
                    <span>منتور شوید</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => scrollToSection('#how-it-works')}
                    className="hover:text-[#2C1A11] transition-colors py-1 cursor-pointer"
                  >
                    نحوه کارکرد
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('#principles')}
                    className="hover:text-[#2C1A11] transition-colors py-1 cursor-pointer"
                  >
                    اصول پیرو
                  </button>
                </div>
              )}

              {/* Column 3 (Left in RTL): Actions / Role Toggle / Account Menu */}
              {isDashboard && user ? (
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  {/* Role Toggle Switcher (only shown once user is an approved mentor) */}
                  {user.isMentorEnabled && (
                    <div className="w-[136px] sm:w-[168px] md:w-[176px] h-8 sm:h-9 md:h-10 flex items-center bg-[#EFE3D5] p-0.5 sm:p-1 rounded-[14px] sm:rounded-2xl border border-[#DFCFC0] shadow-2xs shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleModeToggle('MENTEE')}
                        className={`w-[65px] sm:w-[79px] md:w-[83px] h-7 md:h-8 rounded-[11px] font-bold text-[11px] sm:text-xs transition-all inline-flex items-center justify-center gap-1 cursor-pointer shrink-0 ${
                          activeMode === 'MENTEE'
                            ? 'bg-[#2C1A11] text-white shadow-xs'
                            : 'text-[#5E4131] hover:text-[#2C1A11]'
                        }`}
                      >
                        <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                          <path d="M6 12v5c3 3 9 3 12 0v-5" />
                        </svg>
                        <span>منتی</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModeToggle('MENTOR')}
                        className={`w-[65px] sm:w-[79px] md:w-[83px] h-7 md:h-8 rounded-[11px] font-bold text-[11px] sm:text-xs transition-all inline-flex items-center justify-center gap-1 cursor-pointer shrink-0 ${
                          activeMode === 'MENTOR'
                            ? 'bg-[#2C1A11] text-white shadow-xs'
                            : 'text-[#5E4131] hover:text-[#2C1A11]'
                        }`}
                      >
                        <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect width="20" height="14" x="2" y="7" rx="2" ry="2" />
                          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
                        </svg>
                        <span>منتور</span>
                      </button>
                    </div>
                  )}

                  {/* Notification Bell */}
                  <NotificationBellButton unreadCount={unreadCount} onClick={handleOpenNotifications} />

                  {/* User Monogram Pill */}
                  <div className="h-8 sm:h-9 md:h-10 flex items-center gap-2 bg-white/80 border border-[#DFCFC0] p-0.5 sm:px-2.5 rounded-full shadow-2xs shrink-0">
                    <div className="w-7 h-7 rounded-full bg-[#2C1A11] text-[#F2E8DA] flex items-center justify-center font-bold text-[11px] shrink-0 border border-[#DFCFC0]">
                      {getMonogram(user.fullName)}
                    </div>
                    <div className="hidden sm:flex flex-col text-right w-[100px] md:w-[115px] shrink-0 overflow-hidden">
                      <span className="text-[11px] sm:text-xs font-bold text-[#2C1A11] leading-tight truncate block">
                        {user.fullName}
                      </span>
                      <span className="text-[9.5px] sm:text-[10px] text-[#5E4131] truncate block">
                        {activeMode === 'MENTOR' ? 'حالت منتور فعال' : 'منتی مهندسی نرم‌افزار'}
                      </span>
                    </div>
                  </div>

                  {user.isAdmin && (
                    <Link
                      to="/admin"
                      className="hidden sm:inline-flex h-8 sm:h-9 md:h-10 px-3.5 rounded-full bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-xs font-bold items-center transition-colors"
                    >
                      پنل ادمین
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="h-8 sm:h-9 md:h-10 px-3 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold transition-colors cursor-pointer"
                  >
                    خروج
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 sm:gap-3">
                  {/* Primary Book CTA Button */}
                  <button
                    type="button"
                    onClick={() => scrollToSection('#booking-card')}
                    className="h-9 md:h-10 px-3.5 sm:px-4 md:px-5 rounded-full bg-[#8EC5FF] hover:bg-[#78B4F5] text-[#2C1A11] font-bold text-xs tracking-wide inline-flex items-center justify-center transition-all shadow-xs active:scale-95 shrink-0 cursor-pointer"
                  >
                    رزرو جلسه
                  </button>

                  {!user ? (
                    <button
                      type="button"
                      onClick={() => openAuthModal('login')}
                      className="hidden md:inline-flex h-9 md:h-10 px-3.5 md:px-4 rounded-full bg-white/80 hover:bg-[#F2E8DA] border border-[#DFCFC0] text-[#2C1A11] font-bold text-xs md:text-[13px] items-center gap-1.5 transition-all shadow-2xs cursor-pointer shrink-0"
                    >
                      <svg width="14" height="14" className="w-3.5 h-3.5 text-[#5E4131]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
                      </svg>
                      <span>ورود / ثبت‌نام</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <NotificationBellButton unreadCount={unreadCount} onClick={handleOpenNotifications} />
                      <div className="relative" ref={dropdownRef}>
                      <button
                        type="button"
                        onClick={() => setDropdownOpen((v) => !v)}
                        className="w-9 h-9 md:w-auto md:h-10 p-0 md:pr-1.5 md:pl-3 rounded-full bg-white/95 hover:bg-[#F2E8DA] border border-[#DFCFC0] text-[#2C1A11] font-bold text-xs inline-flex items-center justify-center md:justify-start gap-2 transition-all shadow-2xs cursor-pointer shrink-0"
                      >
                        <div className="w-9 h-9 md:w-7 md:h-7 rounded-full bg-[#2C1A11] text-[#F2E8DA] flex items-center justify-center font-bold text-[11px] shrink-0">
                          {getMonogram(user.fullName)}
                        </div>
                        <span className="hidden md:inline text-xs font-bold text-[#2C1A11] max-w-[120px] truncate">
                          {user.fullName}
                        </span>
                        <svg
                          width="14"
                          height="14"
                          className={`hidden md:inline-block w-3.5 h-3.5 text-[#5E4131] transition-transform duration-200 ${
                            dropdownOpen ? 'rotate-180' : ''
                          }`}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>

                      {dropdownOpen && (
                        <div className="absolute top-full mt-2.5 left-0 z-50 w-[272px] sm:w-[290px] bg-white border border-[#DFCFC0] rounded-[24px] shadow-2xl p-4 space-y-3 text-right">
                          <div className="flex items-center gap-3 pb-3 border-b border-[#DFCFC0]/70">
                            <div className="w-11 h-11 rounded-full bg-[#2C1A11] text-[#F2E8DA] flex items-center justify-center font-bold text-sm shrink-0">
                              {getMonogram(user.fullName)}
                            </div>
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="text-xs font-black text-[#2C1A11] truncate">{user.fullName}</div>
                              <div dir="ltr" className="text-[11px] text-[#5E4131] text-right truncate">
                                {user.email}
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <Link
                              to="/dashboard"
                              onClick={() => setDropdownOpen(false)}
                              className="w-full h-10 px-3.5 rounded-[14px] bg-[#2C1A11] hover:bg-[#432A1C] text-white text-xs font-bold flex items-center justify-between transition-colors"
                            >
                              <span>ورود به میز کار من</span>
                              <svg width="15" height="15" className="w-3.5 h-3.5 text-[#8EC5FF]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M5 12h14M12 5l7 7-7 7" />
                              </svg>
                            </Link>

                            {user.isAdmin && (
                              <Link
                                to="/admin"
                                onClick={() => setDropdownOpen(false)}
                                className="w-full h-10 px-3.5 rounded-[14px] bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-xs font-bold flex items-center justify-between transition-colors"
                              >
                                <span>پنل ادمین و تایید منتورها</span>
                                <svg width="15" height="15" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                                </svg>
                              </Link>
                            )}

                            <button
                              type="button"
                              onClick={handleLogout}
                              className="w-full h-10 px-3.5 rounded-[14px] bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                            >
                              <span>خروج از حساب کاربری</span>
                              <svg width="15" height="15" className="w-3.5 h-3.5 text-rose-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                                <polyline points="16 17 21 12 16 7" />
                                <line x1="21" y1="12" x2="9" y2="12" />
                              </svg>
                            </button>
                          </div>
                        </div>
                      )}
                      </div>
                    </div>
                  )}

                  {/* Mobile Hamburger Toggle */}
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen((v) => !v)}
                    className="md:hidden w-9 h-9 rounded-full bg-white/70 border border-[#DFCFC0] flex items-center justify-center text-[#2C1A11] active:scale-95 shrink-0 cursor-pointer"
                    aria-label="منوی موبایل"
                  >
                    {mobileMenuOpen ? (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    ) : (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16m-7 6h7" />
                      </svg>
                    )}
                  </button>
                </div>
              )}
            </div>
          </nav>

          {/* Mobile Drawer */}
          {mobileMenuOpen && !isDashboard && (
            <div className="md:hidden absolute top-full inset-x-0 w-full z-50 navbar-liquid-surface island-drawer-open max-h-[calc(100vh-90px)] overflow-y-auto">
              <div className="px-5 py-4 space-y-3.5 text-right">
                <Link
                  to="/mentors"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block w-full text-right text-sm font-bold text-[#2C1A11] py-1.5 border-b border-[#DFCFC0]/60"
                >
                  جستجوی منتورها
                </Link>
                <Link
                  to="/become-mentor"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-between text-sm font-bold text-[#2C1A11] py-1.5 border-b border-[#DFCFC0]/60"
                >
                  <span>منتور شوید</span>
                </Link>
                <button
                  type="button"
                  onClick={() => scrollToSection('#how-it-works')}
                  className="block w-full text-right text-sm font-bold text-[#2C1A11] py-1.5 border-b border-[#DFCFC0]/60"
                >
                  نحوه کارکرد
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('#principles')}
                  className="block w-full text-right text-sm font-bold text-[#2C1A11] py-1.5 border-b border-[#DFCFC0]/60"
                >
                  اصول پیرو
                </button>
                <div className="pt-2 space-y-2">
                  {user ? (
                    <>
                      <Link
                        to="/dashboard"
                        onClick={() => setMobileMenuOpen(false)}
                        className="w-full h-11 rounded-full bg-[#EFE3D5] text-xs font-bold text-[#2C1A11] flex items-center justify-center gap-2 border border-[#DFCFC0]"
                      >
                        <span>ورود به میز کار من</span>
                      </Link>
                      {user.isAdmin && (
                        <Link
                          to="/admin"
                          onClick={() => setMobileMenuOpen(false)}
                          className="w-full h-11 rounded-full bg-amber-100 text-xs font-bold text-amber-950 flex items-center justify-center gap-2 border border-amber-300"
                        >
                          <span>پنل ادمین و تایید منتورها</span>
                        </Link>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        openAuthModal('login');
                      }}
                      className="w-full h-11 rounded-full bg-white border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] flex items-center justify-center gap-2"
                    >
                      <span>ورود به حساب کاربری یا ثبت‌نام جدید</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-[#2C1A11]/35 backdrop-blur-xs touch-none animate-backdrop-enter"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {notificationsOpen && (
        <NotificationsModal
          notifications={notifications}
          unreadCount={unreadCount}
          loading={notificationsLoading}
          markingAll={markingAllNotifications}
          onClose={() => setNotificationsOpen(false)}
          onReadOne={(n) => void handleReadOneNotification(n)}
          onReadAll={() => void handleReadAllNotifications()}
        />
      )}

      {/* Spacer for fixed navbar */}
      <div className="h-[76px] md:h-[68px] w-full" aria-hidden="true" />
    </>
  );
}
