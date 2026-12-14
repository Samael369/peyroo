import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiFetch, formatJalaliDate, formatToman, getMonogram, toPersianDigits } from '../api/client';
import { BookingAgendaModal } from '../components/BookingAgendaModal';
import { MentorDetailSkeleton } from '../components/Skeleton';
import { PublicSlot, SlotGrid } from '../components/SlotGrid';
import { useAuth } from '../context/AuthContext';

interface PublicMentorDetail {
  mentorId: string;
  fullName: string;
  headline: string;
  biography: string;
  expertiseTags: string[];
  baseSessionRate: number;
  currency: string;
  averageRating: number;
  totalReviewsCount: number;
  openSlots: PublicSlot[];
}

interface MentorReviewItem {
  id: string;
  menteeFullName: string;
  starRating: number;
  commentText: string | null;
  createdAt: string;
}

export function MentorDetailPage() {
  const { mentorId } = useParams<{ mentorId: string }>();
  const { user, openAuthModal } = useAuth();
  const navigate = useNavigate();

  const [mentor, setMentor] = useState<PublicMentorDetail | null>(null);
  const [reviews, setReviews] = useState<MentorReviewItem[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<PublicSlot | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!mentorId) return;
    setLoading(true);
    Promise.all([
      apiFetch<PublicMentorDetail>(`/api/mentors/${mentorId}`),
      apiFetch<{ reviews: MentorReviewItem[] }>(`/api/mentors/${mentorId}/reviews`).catch(() => ({
        reviews: [],
      })),
    ])
      .then(([data, reviewsRes]) => {
        setMentor(data);
        setReviews(reviewsRes.reviews);
        setSelectedSlot(data.openSlots[0] ?? null);
        setError(null);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [mentorId]);

  const handleBookClick = () => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    if (selectedSlot) {
      setShowModal(true);
    }
  };

  if (loading) {
    return <MentorDetailSkeleton />;
  }

  if (error || !mentor) {
    return (
      <main className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="rounded-[20px] p-5 bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold">
          {error ?? 'منتور مورد نظر یافت نشد.'}
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5E4131] hover:text-[#2C1A11]"
      >
        <span>← بازگشت به صفحه کاوش منتورها</span>
      </Link>

      <section className="liquid-glass-card-frame rounded-[28px] p-6 sm:p-8 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#F2E8DA] border border-[#DFCFC0] flex items-center justify-center font-black text-lg text-[#2C1A11] shrink-0">
              {getMonogram(mentor.fullName)}
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#2C1A11]">{mentor.fullName}</h1>
                <span className="w-3 h-3 rounded-full bg-[#8EC5FF]" title="منتور تاییدشده" />
              </div>
              <p className="text-sm font-medium text-[#5E4131]">{mentor.headline}</p>
              <div className="flex flex-wrap gap-1.5 pt-2">
                {mentor.expertiseTags.map((tag) => (
                  <span
                    key={tag}
                    className="px-3 py-1 rounded-full bg-[#FBF8F4] border border-[#DFCFC0] text-xs font-semibold text-[#2C1A11]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[20px] p-4 min-w-[230px] space-y-1.5">
            <div className="text-xs text-[#5E4131]">تعرفه پایه جلسه</div>
            <div className="text-2xl font-black text-[#2C1A11] farsi-nums">
              {formatToman(mentor.baseSessionRate, mentor.currency)}
            </div>
            <div className="text-xs font-bold text-[#2C1A11]">
              ★ {toPersianDigits(mentor.averageRating.toFixed(1))} ({toPersianDigits(mentor.totalReviewsCount)} نظر)
            </div>
          </div>
        </div>

        <div className="h-px bg-[#DFCFC0]/70" />

        <p className="text-sm text-[#5E4131] leading-[1.85]">{mentor.biography}</p>
      </section>

      <section className="liquid-glass-card-frame rounded-[28px] p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#2C1A11]">انتخاب زمان جلسه</h2>
            <p className="text-xs text-[#5E4131] mt-0.5">
              لینک جلسه پس از تایید نهایی پرداخت منحصراً در داشبورد شرکت‌کنندگان نمایش داده می‌شود.
            </p>
          </div>
          <button
            type="button"
            disabled={!selectedSlot}
            onClick={handleBookClick}
            className="h-11 px-6 rounded-[16px] bg-[#8EC5FF] hover:bg-[#78B4F5] disabled:opacity-50 text-[#2C1A11] font-bold text-xs sm:text-sm cursor-pointer shadow-xs transition-all"
          >
            {user ? 'ثبت نوبت و تدوین دستور کار جلسه' : 'ورود برای رزرو جلسه'}
          </button>
        </div>

        <SlotGrid
          slots={mentor.openSlots}
          selectedSlotId={selectedSlot?.id ?? null}
          onSelect={(slot) => setSelectedSlot(slot)}
        />
      </section>

      {/* Mentee Reviews Section */}
      <section className="liquid-glass-card-frame rounded-[28px] p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFCFC0]/60 pb-3.5">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#2C1A11]">نظرات و امتیاز منتی‌ها</h2>
            <p className="text-xs text-[#5E4131] mt-0.5">
              بازخوردهای واقعی شرکت‌کنندگان پس از اتمام جلسات مشاوره
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FBF8F4] border border-[#DFCFC0] text-xs font-bold text-[#2C1A11]">
            <span className="text-amber-500">★</span>
            <span>{toPersianDigits(mentor.averageRating.toFixed(1))}</span>
            <span className="text-[#5E4131] font-medium">
              ({toPersianDigits(mentor.totalReviewsCount)} نظر)
            </span>
          </div>
        </div>

        {reviews.length === 0 ? (
          <div className="bg-white border border-[#DFCFC0] rounded-[18px] p-6 text-center text-xs text-[#5E4131]">
            هنوز نظری برای این منتور ثبت نشده است. پس از برگزاری اولین جلسه می‌توانید تجربه خود را ثبت کنید.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="bg-white border border-[#DFCFC0] rounded-[20px] p-4 space-y-2.5 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-[#EFE3D5] border border-[#DFCFC0] flex items-center justify-center text-[11px] font-bold text-[#2C1A11] shrink-0">
                      {getMonogram(rev.menteeFullName)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#2C1A11] truncate">{rev.menteeFullName}</div>
                      <div className="text-[10px] text-[#5E4131]">{formatJalaliDate(rev.createdAt, true)}</div>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full shrink-0">
                    <span>★</span>
                    <span>{toPersianDigits(rev.starRating)}</span>
                  </div>
                </div>
                {rev.commentText && (
                  <p className="text-xs text-[#5E4131] leading-relaxed">{rev.commentText}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {showModal && selectedSlot && (
        <BookingAgendaModal
          slot={selectedSlot}
          mentorName={mentor.fullName}
          mentorHeadline={mentor.headline}
          onClose={() => setShowModal(false)}
          onBooked={(bookingId) => navigate(`/checkout?bookingId=${bookingId}`)}
        />
      )}
    </main>
  );
}
