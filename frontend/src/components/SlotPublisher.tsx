import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, apiFetch, formatToman, sanitizeAmountInput, toPersianDigits } from '../api/client';

export interface GeneratedSlotPreview {
  key: string;
  start: Date;
  end: Date;
  isPast: boolean;
}

function getStartOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function toAsciiDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\D/g, '');
}

function pad2Fa(n: number): string {
  return toPersianDigits(String(n).padStart(2, '0'));
}

function formatDateTimeFa(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return toPersianDigits(`${hh}:${mm}`);
}

function formatDayParts(day: Date, today: Date) {
  const weekday = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long' }).format(day);
  const dateShort = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    day: 'numeric',
    month: 'long',
  }).format(day);
  const diffDays = Math.round((day.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
  let relative = '';
  if (diffDays === 0) relative = 'امروز';
  else if (diffDays === 1) relative = 'فردا';
  else if (diffDays === 2) relative = 'پس‌فردا';
  return { weekday, dateShort, relative };
}

function getJalaliNumericParts(d: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US-u-ca-persian', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(d);
  const readPart = (type: 'year' | 'month' | 'day') =>
    Number(parts.find((p) => p.type === type)?.value.replace(/\D/g, '') ?? 0);
  return {
    year: readPart('year'),
    month: readPart('month'),
    day: readPart('day'),
  };
}

function getJalaliMonthStart(anchor: Date): Date {
  const normalized = getStartOfLocalDay(anchor);
  const { day } = getJalaliNumericParts(normalized);
  return addDays(normalized, -(Math.max(1, day) - 1));
}

const PERSIAN_WEEKDAY_ABBR = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const;

function JalaliCalendarPopover({
  selectedDay,
  today,
  onSelectDay,
  onClose,
}: {
  selectedDay: Date;
  today: Date;
  onSelectDay: (day: Date) => void;
  onClose: () => void;
}) {
  const todayMonthStart = useMemo(() => getJalaliMonthStart(today), [today]);
  const [viewMonthStart, setViewMonthStart] = useState(() => {
    const selMonth = getJalaliMonthStart(selectedDay);
    return selMonth.getTime() >= todayMonthStart.getTime() ? selMonth : todayMonthStart;
  });

  const { monthTitle, leadingEmptyCount, monthDays, nextMonthStart, prevMonthStart } = useMemo(() => {
    const startParts = getJalaliNumericParts(viewMonthStart);
    const days: Date[] = [];
    let cursor = viewMonthStart;
    while (days.length < 32) {
      const p = getJalaliNumericParts(cursor);
      if (p.year !== startParts.year || p.month !== startParts.month) break;
      days.push(cursor);
      cursor = addDays(cursor, 1);
    }
    const title = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      month: 'long',
      year: 'numeric',
    }).format(viewMonthStart);
    return {
      monthTitle: title,
      leadingEmptyCount: (viewMonthStart.getDay() + 1) % 7,
      monthDays: days,
      nextMonthStart: cursor,
      prevMonthStart: getJalaliMonthStart(addDays(viewMonthStart, -1)),
    };
  }, [viewMonthStart]);

  const canGoPrevMonth = viewMonthStart.getTime() > todayMonthStart.getTime();

  return (
    <div
      role="dialog"
      aria-label="انتخاب تاریخ از تقویم شمسی"
      className="absolute left-0 top-full mt-2 z-40 w-[300px] sm:w-[320px] rounded-[20px] bg-white border border-[#DFCFC0] shadow-xl p-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={!canGoPrevMonth}
          onClick={() => canGoPrevMonth && setViewMonthStart(prevMonthStart)}
          aria-label="ماه قبل"
          className="w-8 h-8 rounded-full bg-[#FBF8F4] hover:bg-[#EFE3D5] disabled:opacity-35 border border-[#DFCFC0] flex items-center justify-center text-[#2C1A11] cursor-pointer disabled:cursor-not-allowed"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>

        <span className="text-xs font-extrabold text-[#2C1A11]">{monthTitle}</span>

        <button
          type="button"
          onClick={() => setViewMonthStart(nextMonthStart)}
          aria-label="ماه بعد"
          className="w-8 h-8 rounded-full bg-[#FBF8F4] hover:bg-[#EFE3D5] border border-[#DFCFC0] flex items-center justify-center text-[#2C1A11] cursor-pointer"
        >
          <svg className="w-4 h-4 rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {PERSIAN_WEEKDAY_ABBR.map((label) => (
          <span key={label} className="text-[10.5px] font-bold text-[#5E4131] py-1">
            {label}
          </span>
        ))}
        {Array.from({ length: leadingEmptyCount }, (_, idx) => (
          <span key={`empty-${idx}`} />
        ))}
        {monthDays.map((day) => {
          const dayNum = getJalaliNumericParts(day).day;
          const isPast = day.getTime() < today.getTime();
          const isSelected = isSameLocalDay(day, selectedDay);
          const isToday = isSameLocalDay(day, today);
          return (
            <button
              key={day.toISOString()}
              type="button"
              disabled={isPast}
              onClick={() => {
                onSelectDay(day);
                onClose();
              }}
              className={`h-9 rounded-[10px] text-xs font-bold transition-all ${
                isPast
                  ? 'text-[#5E4131]/30 cursor-not-allowed'
                  : isSelected
                    ? 'bg-[#2C1A11] text-white shadow-2xs cursor-pointer'
                    : isToday
                      ? 'bg-[#EFE3D5] text-[#2C1A11] border border-[#DFCFC0] hover:border-[#8EC5FF] cursor-pointer'
                      : 'text-[#2C1A11] hover:bg-[#F3F8FF] cursor-pointer'
              }`}
            >
              {toPersianDigits(dayNum)}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-[#DFCFC0]/70">
        <button
          type="button"
          onClick={() => {
            onSelectDay(today);
            onClose();
          }}
          className="text-[11px] font-bold text-[#2C1A11] hover:underline cursor-pointer"
        >
          بازگشت به امروز
        </button>
        <button
          type="button"
          onClick={onClose}
          className="text-[11px] font-semibold text-[#5E4131] hover:text-[#2C1A11] cursor-pointer"
        >
          بستن
        </button>
      </div>
    </div>
  );
}

function TimeInput24({
  id,
  valueMinutes,
  onChangeMinutes,
}: {
  id: string;
  valueMinutes: number;
  onChangeMinutes: (minutes: number) => void;
}) {
  const hourRef = useRef<HTMLInputElement>(null);
  const minuteRef = useRef<HTMLInputElement>(null);

  const clampedTotal = Math.max(0, Math.min(23 * 60 + 59, valueMinutes));
  const currentHour = Math.floor(clampedTotal / 60);
  const currentMinute = clampedTotal % 60;

  const [hourText, setHourText] = useState(() => pad2Fa(currentHour));
  const [minuteText, setMinuteText] = useState(() => pad2Fa(currentMinute));

  useEffect(() => {
    if (document.activeElement !== hourRef.current) {
      setHourText(pad2Fa(currentHour));
    }
    if (document.activeElement !== minuteRef.current) {
      setMinuteText(pad2Fa(currentMinute));
    }
  }, [currentHour, currentMinute]);

  const handleHourChange = (raw: string) => {
    const hasSeparator = raw.includes(':') || raw.includes('.');
    const digits = toAsciiDigits(raw).slice(0, 2);

    if (!digits) {
      setHourText('');
      return;
    }

    let hh = Number(digits);
    if (digits.length === 2 || hasSeparator) {
      hh = Math.min(23, Math.max(0, hh));
      setHourText(pad2Fa(hh));
      onChangeMinutes(hh * 60 + currentMinute);
      minuteRef.current?.focus();
      minuteRef.current?.select();
      return;
    }

    setHourText(toPersianDigits(digits));
    onChangeMinutes(Math.min(23, hh) * 60 + currentMinute);
  };

  const handleMinuteChange = (raw: string) => {
    const digits = toAsciiDigits(raw).slice(0, 2);

    if (!digits) {
      setMinuteText('');
      return;
    }

    let mm = Number(digits);
    if (digits.length === 2) {
      mm = Math.min(59, Math.max(0, mm));
      setMinuteText(pad2Fa(mm));
      onChangeMinutes(currentHour * 60 + mm);
      return;
    }

    setMinuteText(toPersianDigits(digits));
    onChangeMinutes(currentHour * 60 + Math.min(59, mm));
  };

  const handleHourKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === ':' || e.key === 'ArrowRight') {
      e.preventDefault();
      minuteRef.current?.focus();
      minuteRef.current?.select();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const nextH = (currentHour + 1) % 24;
      setHourText(pad2Fa(nextH));
      onChangeMinutes(nextH * 60 + currentMinute);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextH = (currentHour + 23) % 24;
      setHourText(pad2Fa(nextH));
      onChangeMinutes(nextH * 60 + currentMinute);
    }
  };

  const handleMinuteKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && minuteText === '') {
      e.preventDefault();
      hourRef.current?.focus();
      hourRef.current?.select();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      hourRef.current?.focus();
      hourRef.current?.select();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const nextM = (currentMinute + 5) % 60;
      setMinuteText(pad2Fa(nextM));
      onChangeMinutes(currentHour * 60 + nextM);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextM = (currentMinute + 55) % 60;
      setMinuteText(pad2Fa(nextM));
      onChangeMinutes(currentHour * 60 + nextM);
    }
  };

  return (
    <div
      dir="ltr"
      onClick={() => {
        if (document.activeElement !== minuteRef.current) {
          hourRef.current?.focus();
          hourRef.current?.select();
        }
      }}
      className="w-full h-11 px-3 rounded-[14px] bg-white border border-[#DFCFC0] focus-within:border-[#2C1A11] focus-within:ring-2 focus-within:ring-[#8EC5FF]/40 flex items-center justify-center gap-1.5 bank-input-num shadow-2xs cursor-text transition-all"
    >
      <input
        id={`${id}-hour`}
        ref={hourRef}
        type="text"
        inputMode="numeric"
        maxLength={3}
        aria-label="ساعت"
        value={hourText}
        onFocus={(e) => e.target.select()}
        onChange={(e) => handleHourChange(e.target.value)}
        onKeyDown={handleHourKeyDown}
        onBlur={() => setHourText(pad2Fa(currentHour))}
        placeholder="۱۶"
        className="w-9 text-center bg-transparent border-none outline-none text-sm font-extrabold text-[#2C1A11] placeholder:text-[#5E4131]/40"
      />
      <span className="text-sm font-black text-[#5E4131] select-none">:</span>
      <input
        id={`${id}-minute`}
        ref={minuteRef}
        type="text"
        inputMode="numeric"
        maxLength={2}
        aria-label="دقیقه"
        value={minuteText}
        onFocus={(e) => e.target.select()}
        onChange={(e) => handleMinuteChange(e.target.value)}
        onKeyDown={handleMinuteKeyDown}
        onBlur={() => setMinuteText(pad2Fa(currentMinute))}
        placeholder="۰۰"
        className="w-9 text-center bg-transparent border-none outline-none text-sm font-extrabold text-[#2C1A11] placeholder:text-[#5E4131]/40"
      />
    </div>
  );
}

export function generateSlotsInRange(params: {
  baseDate: Date;
  startMinutes: number;
  endMinutes: number;
  durationMinutes: 30 | 45 | 60;
  breakMinutes: 0 | 15 | 30;
}): GeneratedSlotPreview[] {
  const { baseDate, startMinutes, endMinutes, durationMinutes, breakMinutes } = params;
  if (endMinutes <= startMinutes) return [];

  const nowMs = Date.now() + 60_000;
  const slots: GeneratedSlotPreview[] = [];

  let cursor = startMinutes;
  while (cursor + durationMinutes <= endMinutes) {
    const start = new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate(),
      Math.floor(cursor / 60),
      cursor % 60,
      0,
      0,
    );
    const end = new Date(start.getTime() + durationMinutes * 60_000);
    slots.push({
      key: String(cursor),
      start,
      end,
      isPast: start.getTime() <= nowMs,
    });
    cursor += durationMinutes + breakMinutes;
  }
  return slots;
}

export function SlotPublisher({
  defaultSessionRate,
  onPublished,
}: {
  defaultSessionRate?: number;
  onPublished: (feedback: { type: 'success' | 'error'; text: string }) => Promise<void> | void;
}) {
  const today = useMemo(() => getStartOfLocalDay(new Date()), []);
  const [selectedDay, setSelectedDay] = useState<Date>(() => addDays(getStartOfLocalDay(new Date()), 1));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const calendarContainerRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'range' | 'single'>('range');

  // Range mode controls
  const [startMinutes, setStartMinutes] = useState(16 * 60); // 16:00
  const [endMinutes, setEndMinutes] = useState(19 * 60); // 19:00
  const [durationMinutes, setDurationMinutes] = useState<30 | 45 | 60>(45);
  const [breakMinutes, setBreakMinutes] = useState<0 | 15 | 30>(15);
  const [excludedKeys, setExcludedKeys] = useState<string[]>([]);

  // Single mode controls
  const [singleStartMinutes, setSingleStartMinutes] = useState(18 * 60); // 18:00
  const [sessionRateText, setSessionRateText] = useState(() =>
    defaultSessionRate !== undefined ? String(defaultSessionRate) : '',
  );
  const [customMeetingUrl, setCustomMeetingUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (defaultSessionRate !== undefined) {
      setSessionRateText((prev) => (prev === '' ? String(defaultSessionRate) : prev));
    }
  }, [defaultSessionRate]);

  useEffect(() => {
    if (!calendarOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (calendarContainerRef.current && !calendarContainerRef.current.contains(e.target as Node)) {
        setCalendarOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCalendarOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [calendarOpen]);

  const next7Days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(today, i)),
    [today],
  );

  const isSelectedOutsideStrip = useMemo(
    () => !next7Days.some((d) => isSameLocalDay(d, selectedDay)),
    [next7Days, selectedDay],
  );

  const generatedSlots = useMemo(() => {
    if (mode === 'single') {
      const start = new Date(
        selectedDay.getFullYear(),
        selectedDay.getMonth(),
        selectedDay.getDate(),
        Math.floor(singleStartMinutes / 60),
        singleStartMinutes % 60,
        0,
        0,
      );
      const end = new Date(start.getTime() + durationMinutes * 60_000);
      return [
        {
          key: String(singleStartMinutes),
          start,
          end,
          isPast: start.getTime() <= Date.now() + 60_000,
        },
      ];
    }

    return generateSlotsInRange({
      baseDate: selectedDay,
      startMinutes,
      endMinutes,
      durationMinutes,
      breakMinutes,
    });
  }, [mode, selectedDay, startMinutes, endMinutes, singleStartMinutes, durationMinutes, breakMinutes]);

  const activeSlots = useMemo(
    () => generatedSlots.filter((s) => !s.isPast && !excludedKeys.includes(s.key)),
    [generatedSlots, excludedKeys],
  );

  const toggleSlotExclusion = (key: string) => {
    setExcludedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleDaySelect = (day: Date) => {
    setSelectedDay(day);
    setExcludedKeys([]);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeSlots.length === 0) return;

    const trimmedRate = sessionRateText.trim();
    const parsedRate = trimmedRate ? Number(trimmedRate) : NaN;
    if (!trimmedRate || !Number.isFinite(parsedRate) || parsedRate < 0) {
      await onPublished({
        type: 'error',
        text: 'لطفاً تعرفه معتبر (به تومان) برای هر اسلات وارد کنید.',
      });
      return;
    }
    const customSessionRate = Math.round(parsedRate);
    const trimmedMeetingUrl = customMeetingUrl.trim();
    if (trimmedMeetingUrl && !/^https:\/\/.+$/i.test(trimmedMeetingUrl)) {
      await onPublished({
        type: 'error',
        text: 'لینک اتاق جلسه باید با https:// شروع شود.',
      });
      return;
    }

    setSubmitting(true);
    let createdCount = 0;
    let conflictCount = 0;
    let lastErrorMessage = '';

    for (const slot of activeSlots) {
      try {
        await apiFetch('/api/slots', {
          method: 'POST',
          body: JSON.stringify({
            startTime: slot.start.toISOString(),
            durationMinutes,
            customSessionRate,
            ...(trimmedMeetingUrl ? { customMeetingUrl: trimmedMeetingUrl } : {}),
          }),
        });
        createdCount += 1;
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          conflictCount += 1;
        } else {
          lastErrorMessage = err instanceof ApiError ? err.message : 'ثبت زمان آزاد با خطا مواجه شد.';
        }
      }
    }

    setSubmitting(false);
    setExcludedKeys([]);

    if (createdCount > 0 && conflictCount === 0 && !lastErrorMessage) {
      await onPublished({
        type: 'success',
        text:
          createdCount === 1
            ? 'زمان آزاد جدید با موفقیت منتشر شد.'
            : `${toPersianDigits(createdCount)} اسلات زمانی با موفقیت منتشر شدند.`,
      });
    } else if (createdCount > 0) {
      await onPublished({
        type: 'success',
        text: `${toPersianDigits(createdCount)} اسلات منتشر شد و ${toPersianDigits(conflictCount)} اسلات به دلیل تداخل با زمان‌های قبلی ثبت نشد.`,
      });
    } else if (conflictCount > 0) {
      await onPublished({
        type: 'error',
        text: 'زمان‌های انتخاب‌شده با اسلات‌های قبلی شما تداخل دارند.',
      });
    } else {
      await onPublished({
        type: 'error',
        text: lastErrorMessage || 'ثبت زمان آزاد ناموفق بود.',
      });
    }
  };

  const selectedDayParts = formatDayParts(selectedDay, today);

  return (
    <form
      onSubmit={(e) => void handlePublish(e)}
      className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[22px] p-4 sm:p-5 space-y-5"
    >
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-[#EFE3D5] p-1 rounded-[16px] border border-[#DFCFC0]">
          <button
            type="button"
            onClick={() => {
              setMode('range');
              setExcludedKeys([]);
            }}
            className={`h-9 px-4 rounded-[12px] text-xs font-bold transition-all cursor-pointer ${
              mode === 'range'
                ? 'bg-[#2C1A11] text-white shadow-xs'
                : 'text-[#5E4131] hover:text-[#2C1A11]'
            }`}
          >
            تقسیم خودکار بازه زمانی
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('single');
              setExcludedKeys([]);
            }}
            className={`h-9 px-4 rounded-[12px] text-xs font-bold transition-all cursor-pointer ${
              mode === 'single'
                ? 'bg-[#2C1A11] text-white shadow-xs'
                : 'text-[#5E4131] hover:text-[#2C1A11]'
            }`}
          >
            ثبت تک‌زمان
          </button>
        </div>

        <span className="text-[11px] font-semibold text-[#5E4131]">
          تمام ساعت‌ها به وقت رسمی ایران (تهران) ثبت می‌شوند
        </span>
      </div>

      {/* Step 1: Next 7 Days Quick Strip + Persian Jalali Calendar Picker */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#2C1A11]">۱. انتخاب روز (۷ روز آینده یا تقویم)</span>
          <div ref={calendarContainerRef} className="relative">
            <button
              type="button"
              onClick={() => setCalendarOpen((prev) => !prev)}
              aria-expanded={calendarOpen}
              className={`h-8 px-3.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors border ${
                isSelectedOutsideStrip
                  ? 'bg-[#2C1A11] text-white border-[#2C1A11] shadow-2xs'
                  : 'bg-white hover:bg-[#F2E8DA] border-[#DFCFC0] text-[#2C1A11]'
              }`}
            >
              <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect width="18" height="18" x="3" y="4" rx="2" />
                <line x1="16" x2="16" y1="2" y2="6" />
                <line x1="8" x2="8" y1="2" y2="6" />
                <line x1="3" x2="21" y1="10" y2="10" />
              </svg>
              <span>
                {isSelectedOutsideStrip
                  ? `تقویم: ${selectedDayParts.weekday} ${selectedDayParts.dateShort}`
                  : 'انتخاب تاریخ از تقویم'}
              </span>
            </button>

            {calendarOpen && (
              <JalaliCalendarPopover
                selectedDay={selectedDay}
                today={today}
                onSelectDay={handleDaySelect}
                onClose={() => setCalendarOpen(false)}
              />
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {next7Days.map((day) => {
            const parts = formatDayParts(day, today);
            const isSelected = isSameLocalDay(day, selectedDay);
            return (
              <button
                key={day.toISOString()}
                type="button"
                onClick={() => handleDaySelect(day)}
                className={`p-2.5 rounded-[16px] text-right transition-all cursor-pointer flex flex-col justify-between min-h-[72px] ${
                  isSelected
                    ? 'bg-[#2C1A11] text-white border-2 border-[#2C1A11] shadow-xs'
                    : 'bg-white text-[#2C1A11] border border-[#DFCFC0] hover:border-[#8EC5FF]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-[11px] font-bold ${isSelected ? 'text-[#8EC5FF]' : 'text-[#5E4131]'}`}>
                    {parts.weekday}
                  </span>
                  {parts.relative && (
                    <span
                      className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full ${
                        isSelected ? 'bg-white/15 text-white' : 'bg-[#EFE3D5] text-[#2C1A11]'
                      }`}
                    >
                      {parts.relative}
                    </span>
                  )}
                </div>
                <span className="text-xs font-extrabold mt-1">{parts.dateShort}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Time Range / Single Time & Duration Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {mode === 'range' ? (
          <>
            <div className="space-y-1.5">
              <label htmlFor="range-start-hour" className="block text-xs font-bold text-[#2C1A11]">
                از ساعت
              </label>
              <TimeInput24
                id="range-start"
                valueMinutes={startMinutes}
                onChangeMinutes={(m) => {
                  setStartMinutes(m);
                  setExcludedKeys([]);
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="range-end-hour" className="block text-xs font-bold text-[#2C1A11]">
                تا ساعت
              </label>
              <TimeInput24
                id="range-end"
                valueMinutes={endMinutes}
                onChangeMinutes={(m) => {
                  setEndMinutes(m);
                  setExcludedKeys([]);
                }}
              />
            </div>
          </>
        ) : (
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="single-start-hour" className="block text-xs font-bold text-[#2C1A11]">
              ساعت شروع جلسه
            </label>
            <TimeInput24
              id="single-start"
              valueMinutes={singleStartMinutes}
              onChangeMinutes={setSingleStartMinutes}
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#2C1A11]">طول هر جلسه</label>
          <div className="grid grid-cols-3 gap-1.5 bg-white p-1 rounded-[14px] border border-[#DFCFC0] h-11">
            {([30, 45, 60] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDurationMinutes(d);
                  setExcludedKeys([]);
                }}
                className={`rounded-[10px] text-[11px] font-bold transition-all cursor-pointer ${
                  durationMinutes === d
                    ? 'bg-[#8EC5FF] text-[#2C1A11]'
                    : 'text-[#5E4131] hover:bg-[#FBF8F4]'
                }`}
              >
                {toPersianDigits(d)} دقیقه
              </button>
            ))}
          </div>
        </div>

        {mode === 'range' && (
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#2C1A11]">فاصله استراحت</label>
            <div className="grid grid-cols-3 gap-1.5 bg-white p-1 rounded-[14px] border border-[#DFCFC0] h-11">
              {([0, 15, 30] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => {
                    setBreakMinutes(b);
                    setExcludedKeys([]);
                  }}
                  className={`rounded-[10px] text-[11px] font-bold transition-all cursor-pointer ${
                    breakMinutes === b
                      ? 'bg-[#8EC5FF] text-[#2C1A11]'
                      : 'text-[#5E4131] hover:bg-[#FBF8F4]'
                  }`}
                >
                  {b === 0 ? 'بدون فاصله' : `${toPersianDigits(b)} دقیقه`}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Slot Price & Meeting URL Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-start">
        <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="slot-custom-rate" className="block text-xs font-bold text-[#2C1A11]">
              تعرفه هر اسلات (تومان)
            </label>
            {defaultSessionRate !== undefined && sessionRateText !== String(defaultSessionRate) && (
              <button
                type="button"
                onClick={() => setSessionRateText(String(defaultSessionRate))}
                className="text-[11px] font-bold text-[#5E4131] hover:text-[#2C1A11] underline cursor-pointer"
              >
                بازگشت به تعرفه پایه ({formatToman(defaultSessionRate)})
              </button>
            )}
          </div>
          <div className="relative">
            <input
              id="slot-custom-rate"
              type="text"
              inputMode="numeric"
              dir="ltr"
              placeholder="مثلاً ۵۰۰۰۰۰"
              value={sessionRateText}
              onChange={(e) => setSessionRateText(sanitizeAmountInput(e.target.value))}
              className="w-full h-11 pl-14 pr-3.5 rounded-[14px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs sm:text-sm font-bold text-[#2C1A11] font-mono text-left"
            />
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-[#5E4131] pointer-events-none">
              تومان
            </span>
          </div>
          <p className="text-[11px] text-[#5E4131]">
            مبلغ پیش‌فرض بر اساس تعرفه پروفایل شماست و برای این اسلات‌ها قابل تغییر است.
          </p>
        </div>

        <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
          <label htmlFor="slot-custom-meeting-url" className="block text-xs font-bold text-[#2C1A11]">
            لینک میت / اتاق جلسه (اختیاری — https://)
          </label>
          <input
            id="slot-custom-meeting-url"
            type="url"
            dir="ltr"
            placeholder="https://meet.google.com/abc-defg-hij"
            value={customMeetingUrl}
            onChange={(e) => setCustomMeetingUrl(e.target.value)}
            className="w-full h-11 px-3.5 rounded-[14px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-mono text-left"
          />
          <p className="text-[11px] text-[#5E4131]">
            می‌توانید لینک میت را الان وارد کنید یا پس از رزرو از لیست اسلات‌ها اضافه نمایید.
          </p>
        </div>
      </div>

      {/* Step 3: Live Slot Preview Strip */}
      <div className="bg-white border border-[#DFCFC0] rounded-[18px] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-[#2C1A11]">
            پیش‌نمایش برای {selectedDayParts.weekday} {selectedDayParts.dateShort}:
          </div>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F3F8FF] border border-[#8EC5FF] text-[#2C1A11]">
            {toPersianDigits(activeSlots.length)} اسلات آماده انتشار
          </span>
        </div>

        {mode === 'range' && endMinutes <= startMinutes ? (
          <p className="text-xs font-semibold text-rose-700">
            ساعت پایان باید بعد از ساعت شروع باشد.
          </p>
        ) : generatedSlots.length === 0 ? (
          <p className="text-xs text-[#5E4131]">
            در بازه انتخابی، زمان کافی برای یک جلسه {toPersianDigits(durationMinutes)} دقیقه‌ای وجود ندارد.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {generatedSlots.map((slot) => {
                const isExcluded = excludedKeys.includes(slot.key);
                const enabled = !slot.isPast && !isExcluded;
                return (
                  <button
                    key={slot.key}
                    type="button"
                    disabled={slot.isPast || mode === 'single'}
                    onClick={() => toggleSlotExclusion(slot.key)}
                    title={
                      slot.isPast
                        ? 'زمان گذشته قابل انتشار نیست'
                        : mode === 'range'
                          ? 'برای حذف یا بازگرداندن این اسلات کلیک کنید'
                          : undefined
                    }
                    className={`h-9 px-3 rounded-[12px] text-xs font-bold transition-all inline-flex items-center gap-1.5 border ${
                      slot.isPast
                        ? 'bg-[#F5F0E8] border-[#DFCFC0] text-[#5E4131]/50 line-through cursor-not-allowed'
                        : enabled
                          ? 'bg-[#F3F8FF] border-[#8EC5FF] text-[#2C1A11] cursor-pointer shadow-2xs'
                          : 'bg-white border-dashed border-[#DFCFC0] text-[#5E4131]/60 line-through cursor-pointer'
                    }`}
                  >
                    <span>
                      {formatDateTimeFa(slot.start)} تا {formatDateTimeFa(slot.end)}
                    </span>
                  </button>
                );
              })}
            </div>
            {mode === 'range' && (
              <p className="text-[11px] text-[#5E4131]">
                در صورت نیاز می‌توانید با کلیک روی هر اسلات، آن را از لیست انتشار حذف یا دوباره فعال کنید.
              </p>
            )}
          </>
        )}
      </div>

      {/* Publish Submit Button */}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting || activeSlots.length === 0}
          className="w-full sm:w-auto h-11 px-7 rounded-[14px] bg-[#8EC5FF] hover:bg-[#78B4F5] disabled:opacity-50 text-[#2C1A11] font-bold text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed shadow-xs transition-all"
        >
          {submitting
            ? 'در حال انتشار...'
            : activeSlots.length <= 1
              ? '+ انتشار زمان آزاد'
              : `+ انتشار ${toPersianDigits(activeSlots.length)} اسلات زمانی`}
        </button>
      </div>
    </form>
  );
}
