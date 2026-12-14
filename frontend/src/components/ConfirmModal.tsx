import { useEffect } from 'react';
import { ModalPortal } from './ModalPortal';

export function ConfirmModal({
  title,
  description,
  confirmLabel,
  tone = 'primary',
  busy = false,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose]);

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[80] bg-[#2C1A11]/70 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-enter"
        onClick={() => {
          if (!busy) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          dir="rtl"
          className="liquid-glass-card-frame w-full max-w-md rounded-[28px] p-6 space-y-5 text-right shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar animate-modal-enter"
          onClick={(e) => e.stopPropagation()}
        >
        <div className="flex items-start justify-between gap-3 border-b border-[#DFCFC0]/70 pb-3.5">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border ${
                tone === 'danger'
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                {tone === 'danger' ? (
                  <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 8v5m0 3.5h.01" strokeLinecap="round" />
                  </>
                ) : (
                  <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
                  </>
                )}
              </svg>
            </div>
            <h3 className="text-base font-extrabold text-[#2C1A11]">{title}</h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="بستن"
            className="w-8 h-8 rounded-full bg-white hover:bg-stone-100 disabled:opacity-50 border border-[#DFCFC0] flex items-center justify-center text-[#2C1A11] cursor-pointer shrink-0"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <p className="text-xs sm:text-[13px] text-[#5E4131] leading-relaxed">{description}</p>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="h-10 px-4 rounded-[14px] bg-white hover:bg-stone-50 disabled:opacity-50 border border-[#DFCFC0] text-xs font-bold text-[#5E4131] cursor-pointer"
          >
            انصراف
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`flex-1 h-10 px-5 rounded-[14px] text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-60 ${
              tone === 'danger'
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-[#2C1A11] hover:bg-[#432A1C] text-white'
            }`}
          >
            {busy ? 'در حال انجام...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
