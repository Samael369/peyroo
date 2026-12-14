import { useEffect } from 'react';
import { formatPersianDateTime, toPersianDigits } from '../api/client';
import { ModalPortal } from './ModalPortal';

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

export function NotificationsModal({
  notifications,
  unreadCount,
  loading,
  markingAll,
  onClose,
  onReadOne,
  onReadAll,
}: {
  notifications: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  markingAll: boolean;
  onClose: () => void;
  onReadOne: (notification: NotificationItem) => void;
  onReadAll: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[70] bg-[#2C1A11]/70 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-enter"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="اعلان‌ها"
          dir="rtl"
          className="liquid-glass-card-frame w-full max-w-lg rounded-[28px] p-5 sm:p-6 space-y-4 text-right shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar animate-modal-enter"
          onClick={(e) => e.stopPropagation()}
        >
        <div className="flex items-center justify-between gap-3 border-b border-[#DFCFC0]/70 pb-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#EFE3D5] border border-[#DFCFC0] flex items-center justify-center text-[#2C1A11] shrink-0">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-[#2C1A11]">اعلان‌ها</h3>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                    {toPersianDigits(unreadCount)} خوانده‌نشده
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#5E4131] mt-0.5">
                رویدادهای رزرو، لغو، تسویه جلسات و وضعیت پرونده مربی‌گری
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAll}
                onClick={onReadAll}
                className="h-8 px-3 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] disabled:opacity-50 text-white text-[11px] font-bold transition cursor-pointer"
              >
                {markingAll ? 'در حال ثبت...' : 'خواندن همه'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="w-8 h-8 rounded-full bg-white hover:bg-stone-100 border border-[#DFCFC0] flex items-center justify-center text-[#2C1A11] cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <div className="max-h-[60vh] overflow-y-auto space-y-2.5 pl-1 no-scrollbar">
          {loading && notifications.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#5E4131]">در حال دریافت اعلان‌ها...</div>
          ) : notifications.length === 0 ? (
            <div className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[18px] py-10 px-4 text-center space-y-1.5">
              <p className="text-xs font-bold text-[#2C1A11]">فعلاً اعلانی ندارید</p>
              <p className="text-[11px] text-[#5E4131]">
                پس از رزرو، لغو یا تکمیل جلسات، اعلان آن به‌صورت خودکار اینجا ثبت می‌شود.
              </p>
            </div>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onReadOne(n)}
                className={`w-full text-right rounded-[18px] p-3.5 border transition-all cursor-pointer flex items-start gap-3 ${
                  n.isRead
                    ? 'bg-white/70 border-[#DFCFC0]/70 hover:bg-white'
                    : 'bg-[#F3F8FF] border-[#8EC5FF] hover:bg-[#EAF3FF] shadow-2xs'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${
                    n.isRead ? 'bg-[#DFCFC0]' : 'bg-rose-500'
                  }`}
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-[13px] font-bold text-[#2C1A11] truncate">{n.title}</span>
                    <span className="text-[10px] text-[#5E4131] shrink-0">
                      {formatPersianDateTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[#5E4131] leading-relaxed">{n.body}</p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
