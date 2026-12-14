import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ModalPortal } from './ModalPortal';

export function LogoutModal() {
  const {
    user,
    activeMode,
    logoutModalOpen,
    closeLogoutModal,
    logout,
    openAuthModal,
    showToast,
  } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!logoutModalOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeLogoutModal();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [logoutModalOpen, closeLogoutModal]);

  if (!logoutModalOpen || !user) return null;

  const handleConfirmLogout = async () => {
    await logout();
    closeLogoutModal();
    showToast('با موفقیت از حساب کاربری خود خارج شدید.');
    navigate('/', { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchAccount = async () => {
    await logout();
    closeLogoutModal();
    navigate('/', { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    openAuthModal('login');
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[70] bg-[#2C1A11]/70 backdrop-blur-md flex items-center justify-center p-4 animate-backdrop-enter"
        onClick={closeLogoutModal}
      >
        <div
          className="bg-[#FBF8F4] border border-[#DFCFC0] w-full max-w-md rounded-[28px] p-6 sm:p-7 shadow-2xl relative text-right space-y-5 max-h-[90vh] overflow-y-auto no-scrollbar animate-modal-enter"
          onClick={(e) => e.stopPropagation()}
        >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#DFCFC0]/60 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
              <svg
                className="w-5 h-5 text-red-600"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </div>
            <div>
              <h3 className="text-base font-bold text-[#2C1A11]">خروج از حساب کاربری</h3>
              <p className="text-[11px] text-[#5E4131]">
                {user.fullName} • {activeMode === 'MENTOR' ? 'منتور پیرو' : 'منتی پیرو'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeLogoutModal}
            className="w-8 h-8 rounded-full bg-white hover:bg-stone-100 border border-[#DFCFC0] flex items-center justify-center text-xs font-bold text-[#2C1A11] cursor-pointer transition-colors shadow-2xs"
            title="بستن"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Modal Body */}
        <div className="space-y-3 text-xs sm:text-[13px] text-[#5E4131] leading-relaxed">
          <p>آیا مطمئن هستید که می‌خواهید از حساب کاربری پیرو خارج شوید؟</p>
          <p className="text-[11.5px] bg-[#EFE3D5]/60 p-3 rounded-2xl border border-[#DFCFC0]">
            با خروج از حساب، نشست فعال شما پایان یافته و برای دسترسی مجدد به جلسات و میز کار نیاز به ورود مجدد خواهید داشت.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2.5 pt-2">
          <button
            type="button"
            onClick={() => void handleConfirmLogout()}
            className="w-full h-11 sm:h-12 rounded-[16px] bg-red-600 hover:bg-red-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-xs active:scale-98 cursor-pointer"
          >
            <svg
              className="w-4 h-4 text-white"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span>خروج قطعی و بازگشت به صفحه اصلی</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSwitchAccount()}
            className="w-full h-10 sm:h-11 rounded-[16px] bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs"
          >
            <svg
              className="w-3.5 h-3.5 text-[#5E4131]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <line x1="19" y1="8" x2="19" y2="14" />
              <line x1="22" y1="11" x2="16" y2="11" />
            </svg>
            <span>ورود با حسابی دیگر (تغییر کاربر)</span>
          </button>

          <button
            type="button"
            onClick={closeLogoutModal}
            className="w-full h-9 rounded-[14px] text-xs font-semibold text-[#5E4131] hover:text-[#2C1A11] hover:bg-[#EFE3D5]/50 transition-colors cursor-pointer text-center"
          >
            انصراف و ادامه کار
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
