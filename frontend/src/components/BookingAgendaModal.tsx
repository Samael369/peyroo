import React, { useState } from 'react';
import { ApiError, apiFetch, formatJalaliDate, formatTehranTime, formatToman, getMonogram } from '../api/client';
import { ModalPortal } from './ModalPortal';
import { PublicSlot } from './SlotGrid';

const GOAL_TEMPLATES = [
  {
    id: 'system-design',
    dotClass: 'bg-blue-500',
    title: 'سیستم دیزاین',
    subtitle: 'شبیه‌سازی معماری مقیاس‌بالا',
    topic: 'طراحی و بررسی معماری سیستم مقیاس‌پذیر و کاهش گلوگاه‌های داده',
    questions: 'چگونه مرز ماژول‌ها، قفل‌گذاری هم‌زمان و استراتژی کشینگ را برای بار واقعی طراحی کنیم؟',
  },
  {
    id: 'code-review',
    dotClass: 'bg-purple-500',
    title: 'بازبینی کد',
    subtitle: 'کلین کد و ریفکتورینگ',
    topic: 'بازبینی تخصصی سورس‌کد و ساختار لایه‌های پروژه',
    questions: 'کدام بخش‌های کد نیاز به جداسازی مسئولیت، بهبود تست‌پذیری و کاهش پیچیدگی دارند؟',
  },
  {
    id: 'incident',
    dotClass: 'bg-rose-500',
    title: 'رفع بحران پروداکشن',
    subtitle: 'پرفورمنس و گلوگاه‌ها',
    topic: 'عیب‌یابی افت کارایی کوئری‌ها و مدیریت خطا در محیط تولید',
    questions: 'چطور ایندکس‌های دیتابیس و مدیریت تراکنش‌ها را برای جلوگیری از Deadlock بهینه کنیم؟',
  },
  {
    id: 'career',
    dotClass: 'bg-emerald-500',
    title: 'نقشه راه ارتقا',
    subtitle: 'مسیر مهندس ارشد و لید',
    topic: 'ترسیم نقشه راه رشد حرفه‌ای به سطح مهندس ارشد نرم‌افزار',
    questions: 'برای ارتقای مهارت‌های معماری و رهبری فنی در ۶ ماه آینده روی چه پروژه‌هایی تمرکز کنم؟',
  },
];

export function BookingAgendaModal({
  slot,
  mentorName,
  mentorHeadline,
  onClose,
  onBooked,
}: {
  slot: PublicSlot;
  mentorName: string;
  mentorHeadline?: string;
  onClose: () => void;
  onBooked: (bookingId: string) => void;
}) {
  const [topicObjective, setTopicObjective] = useState('');
  const [specificQuestions, setSpecificQuestions] = useState('');
  const [portfolioRepoUrl, setPortfolioRepoUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const total = slot.sessionRate;

  const applyTemplate = (tpl: (typeof GOAL_TEMPLATES)[number]) => {
    setTopicObjective(tpl.topic);
    setSpecificQuestions(tpl.questions);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const data = await apiFetch<{ bookingId: string }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          slotId: slot.id,
          agenda: {
            topicObjective,
            specificQuestions,
            portfolioRepoUrl: portfolioRepoUrl.trim() || null,
          },
        }),
      });
      onBooked(data.bookingId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'ثبت رزرو با خطا مواجه شد.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[70] bg-[#2C1A11]/60 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-backdrop-enter"
        onClick={onClose}
      >
        <div className="relative w-full max-w-2xl my-auto animate-modal-enter" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 left-5 sm:top-6 sm:left-6 z-30 w-9 h-9 rounded-full bg-white/95 hover:bg-[#2C1A11] hover:text-[#F2E8DA] border border-[#DFCFC0] text-[#2C1A11] flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-md"
          title="بستن"
        >
          <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
          </svg>
        </button>

        <div className="liquid-glass-card-frame w-full rounded-[32px] p-6 sm:p-9 shadow-2xl relative max-h-[92vh] overflow-y-auto space-y-5 text-right no-scrollbar">
          {/* Modal Header */}
          <div className="space-y-1.5 pl-10">
            <h3 className="text-xl sm:text-[26px] font-extrabold text-[#2C1A11] leading-[1.4] tracking-tight">
              دستور کار و جزئیات چالش فنی جلسه
            </h3>
            <p className="text-xs sm:text-[13.5px] text-[#5E4131] leading-[1.8]">
              برای حداکثر بهره‌وری زمانی در جلسه، شرح مسئله و فایل‌های مرتبط را وارد کنید. منتور پیش از شروع با کانتکست شما آشنا می‌شود.
            </p>
          </div>

          {/* Hold Info Bar */}
          <div className="bg-[#FFF9EE] border border-[#F5E9CF] rounded-[18px] p-3.5 px-4 flex items-center justify-between shadow-2xs">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
              <span className="text-xs font-bold text-[#79551F]">
                این نوبت به مدت ۱۵ دقیقه به‌صورت اختصاصی برای شما قفل می‌شود
              </span>
            </div>
            <span className="font-extrabold text-[#2C1A11] bg-white px-2.5 py-0.5 rounded-lg border border-[#F5E9CF] text-xs">
              ۱۵:۰۰
            </span>
          </div>

          {/* Session & Mentor Summary Card */}
          <div className="bg-white rounded-[20px] p-4 border border-[#DFCFC0] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[#2C1A11] text-[#F2E8DA] flex items-center justify-center font-bold text-sm shrink-0">
                {getMonogram(mentorName)}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm text-[#2C1A11]">{mentorName}</span>
                  <span className="text-[11px] text-[#5E4131]">• تک‌جلسه {slot.durationMinutes} دقیقه‌ای</span>
                </div>
                {mentorHeadline && <p className="text-xs text-[#5E4131] mt-0.5">{mentorHeadline}</p>}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#DFCFC0]/60">
              <div className="bg-[#F3F8FF] border border-[#8EC5FF] px-3 py-1.5 rounded-[12px] text-xs font-bold text-[#2C1A11]">
                {formatJalaliDate(slot.startTime)} - ساعت {formatTehranTime(slot.startTime)}
              </div>
              <div className="text-left">
                <span className="text-base font-extrabold text-[#2C1A11] farsi-nums">
                  {formatToman(total, slot.currency)}
                </span>
                <span className="block text-[10px] text-[#5E4131]">هزینه نهایی جلسه</span>
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-[14px] p-3 text-xs font-bold bg-rose-50 border border-rose-200 text-rose-800">
              {error}
            </div>
          )}

          {/* Agenda Submission Form */}
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {/* Goal Templates */}
            <div className="space-y-2 bg-[#F9F5EE] border border-[#DFCFC0]/80 rounded-[20px] p-4">
              <span className="text-xs font-bold text-[#2C1A11] block">
                انتخاب قالب هدفمند جلسه (پیش‌تنظیم خودکار دستورکار):
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {GOAL_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="p-2.5 rounded-[14px] bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] hover:border-[#2C1A11] text-right transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#2C1A11]">
                      <span className={`w-2 h-2 rounded-full ${tpl.dotClass}`} />
                      <span>{tpl.title}</span>
                    </div>
                    <span className="text-[9.5px] text-[#5E4131] block mt-1 line-clamp-1">{tpl.subtitle}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#2C1A11]">
                موضوع یا عنوان اصلی چالش فنی (حداقل ۱۰ کاراکتر) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                minLength={10}
                value={topicObjective}
                onChange={(e) => setTopicObjective(e.target.value)}
                placeholder="مثال: طراحی ایندکس‌های بهینه و پارتیشن‌بندی در PostgreSQL برای جدول تراکنش‌ها"
                className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] placeholder:text-[#5E4131]/60 font-medium shadow-2xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#2C1A11]">
                سوالات کلیدی و کانتکست سیستم (حداقل ۱۵ کاراکتر) <span className="text-red-500">*</span>
              </label>
              <textarea
                required
                minLength={15}
                rows={3}
                value={specificQuestions}
                onChange={(e) => setSpecificQuestions(e.target.value)}
                placeholder="توضیح دهید سیستم در چه مقیاسی کار می‌کند، چه راهکارهایی را امتحان کرده‌اید و انتظار دارید به چه تصمیمی برسید..."
                className="w-full p-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] placeholder:text-[#5E4131]/60 font-medium resize-none shadow-2xs leading-[1.8]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#2C1A11] flex items-center justify-between">
                <span>لینک مخزن گیت‌هاب / مستندات فنی</span>
                <span className="text-[11px] font-normal text-[#5E4131]">اختیاری (https://)</span>
              </label>
              <input
                type="url"
                dir="ltr"
                value={portfolioRepoUrl}
                onChange={(e) => setPortfolioRepoUrl(e.target.value)}
                placeholder="https://github.com/organization/project/pull/42"
                className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] placeholder:text-[#5E4131]/60 font-medium shadow-2xs text-left"
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:flex-1 h-[52px] rounded-[16px] bg-[#2C1A11] hover:bg-[#432A1C] disabled:opacity-60 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
              >
                <span>{submitting ? 'در حال ثبت قفل ۱۵ دقیقه‌ای...' : 'تایید دستور کار و پرداخت از کیف پول'}</span>
                <svg className="w-4 h-4 rotate-180" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M12.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-2.293-2.293a1 1 0 010-1.414z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto h-[52px] px-5 rounded-[16px] bg-white border border-[#DFCFC0] hover:border-[#2C1A11] text-[#5E4131] hover:text-[#2C1A11] font-semibold text-xs transition-colors cursor-pointer"
              >
                انصراف
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
