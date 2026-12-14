import { useEffect, useState } from 'react';
import { ApiError, apiFetch, toPersianDigits } from '../api/client';
import { ModalPortal } from './ModalPortal';

const STAR_LABELS = [
  '',
  'ضعیف و دور از انتظار',
  'نیاز به بهبود دارد',
  'قابل قبول و متوسط',
  'بسیار خوب و کاربردی',
  'عالی و فراتر از انتظار',
] as const;

export function ReviewModal({
  bookingId,
  mentorName,
  onClose,
  onSubmitted,
  onError,
}: {
  bookingId: string;
  mentorName: string;
  onClose: () => void;
  onSubmitted: () => Promise<void> | void;
  onError: (msg: string) => void;
}) {
  const [starRating, setStarRating] = useState(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [commentText, setCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const activeStar = hoverRating ?? starRating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          bookingId,
          starRating,
          commentText: commentText.trim() || null,
        }),
      });
      await onSubmitted();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'ثبت امتیاز و نظر ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[70] bg-[#2C1A11]/70 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-enter"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ثبت امتیاز و نظر"
          dir="rtl"
          className="liquid-glass-card-frame w-full max-w-md rounded-[28px] p-6 space-y-5 text-right shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar animate-modal-enter"
          onClick={(e) => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-[#DFCFC0]/70 pb-3.5">
          <div>
            <h3 className="text-base font-extrabold text-[#2C1A11]">ثبت امتیاز و نظر</h3>
            <p className="text-[11px] text-[#5E4131] mt-0.5">
              تجربه خود از جلسه مشاوره با <strong className="text-[#2C1A11]">{mentorName}</strong> را ثبت کنید
            </p>
          </div>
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

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[18px] p-4 text-center space-y-2.5">
            <span className="text-xs font-bold text-[#2C1A11] block">امتیاز شما به این جلسه:</span>
            <div className="flex items-center justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => {
                const filled = star <= activeStar;
                return (
                  <button
                    key={star}
                    type="button"
                    aria-label={`${toPersianDigits(star)} ستاره`}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(null)}
                    onClick={() => setStarRating(star)}
                    className="p-1 transition-transform hover:scale-110 cursor-pointer"
                  >
                    <svg
                      className={`w-8 h-8 ${
                        filled ? 'text-amber-500 fill-amber-400' : 'text-[#DFCFC0] fill-transparent'
                      }`}
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    >
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                  </button>
                );
              })}
            </div>
            <div className="text-xs font-bold text-amber-800">
              {toPersianDigits(activeStar)} از ۵ — {STAR_LABELS[activeStar]}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="review-comment-input" className="block text-xs font-bold text-[#2C1A11]">
              دیدگاه و بازخورد شما (اختیاری):
            </label>
            <textarea
              id="review-comment-input"
              rows={4}
              maxLength={1000}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="نقاط قوت جلسه، راهنمایی‌های منتور و میزان کارآمدی مشاوره را بنویسید..."
              className="w-full p-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] leading-relaxed resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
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
              className="flex-1 h-10 px-5 rounded-[14px] bg-[#2C1A11] hover:bg-[#432A1C] disabled:opacity-60 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
            >
              {submitting ? 'در حال ثبت نظر...' : 'ثبت امتیاز و نظر'}
            </button>
          </div>
        </form>
      </div>
    </div>
    </ModalPortal>
  );
}
