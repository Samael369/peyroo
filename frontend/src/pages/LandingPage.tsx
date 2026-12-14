import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  apiFetch,
  formatJalaliDate,
  formatRelativeDayLabel,
  formatTehranTime,
  formatToman,
  getMonogram,
  toPersianDigits,
} from '../api/client';
import { AutocompleteDropdown } from '../components/AutocompleteDropdown';
import { BookingAgendaModal } from '../components/BookingAgendaModal';
import { MentorCard, MentorCatalogItem } from '../components/MentorCard';
import { BookingCardSkeleton, MentorCardGridSkeleton } from '../components/Skeleton';
import { PublicSlot } from '../components/SlotGrid';
import { useAuth } from '../context/AuthContext';
import {
  AutocompleteOption,
  buildAutocompleteGroups,
  enrichMentorWithTaxonomy,
  findSkillByTagOrName,
} from '../data/taxonomy';

interface PublicMentorDetail extends MentorCatalogItem {
  biography: string;
  openSlots: PublicSlot[];
}

export function LandingPage() {
  const { user, openAuthModal } = useAuth();
  const navigate = useNavigate();

  const [rawMentors, setRawMentors] = useState<MentorCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Hero search & autocomplete state (routes to dedicated /mentors panel)
  const [searchQuery, setSearchQuery] = useState('');
  const [heroDropdownOpen, setHeroDropdownOpen] = useState(false);
  const [heroActiveIdx, setHeroActiveIdx] = useState(-1);
  const heroSearchRef = useRef<HTMLDivElement>(null);

  // Featured Booking Card state (bound to live backend mentor + open slots)
  const [featuredMentor, setFeaturedMentor] = useState<PublicMentorDetail | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<PublicSlot | null>(null);
  const [showBookingModal, setShowBookingModal] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<{ mentors: MentorCatalogItem[] }>('/api/mentors?limit=100')
      .then((data) => {
        if (!active) return;
        setRawMentors(data.mentors);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (heroSearchRef.current && !heroSearchRef.current.contains(e.target as Node)) {
        setHeroDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const enrichedMentors = useMemo(
    () => rawMentors.map(enrichMentorWithTaxonomy),
    [rawMentors],
  );

  const loadFeaturedMentor = async (mentorId: string) => {
    try {
      const detail = await apiFetch<PublicMentorDetail>(`/api/mentors/${mentorId}`);
      setFeaturedMentor(detail);
      setSelectedSlot(detail.openSlots[0] ?? null);
    } catch {
      // Ignore transient error
    }
  };

  useEffect(() => {
    if (rawMentors.length > 0 && !featuredMentor) {
      void loadFeaturedMentor(rawMentors[0].mentorId);
    }
  }, [rawMentors, featuredMentor]);

  const autocompleteResult = useMemo(
    () => buildAutocompleteGroups(enrichedMentors, searchQuery, [], []),
    [enrichedMentors, searchQuery],
  );

  const featuredList = useMemo(() => rawMentors.slice(0, 6), [rawMentors]);

  const handleToggleCardTag = (tag: string) => {
    const matchedSkill = findSkillByTagOrName(tag);
    navigate(matchedSkill ? `/mentors?skills=${matchedSkill.id}` : `/mentors?q=${encodeURIComponent(tag)}`);
  };

  const handleSelectAutocomplete = (opt: AutocompleteOption) => {
    setHeroDropdownOpen(false);
    setHeroActiveIdx(-1);
    if (opt.kind === 'field') {
      navigate(`/mentors?fields=${encodeURIComponent(opt.id)}`);
    } else if (opt.kind === 'skill') {
      navigate(`/mentors?skills=${encodeURIComponent(opt.id)}`);
    } else if (opt.kind === 'mentor') {
      navigate(`/mentors/${opt.id}`);
    }
  };

  const handleHeroKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const opts = autocompleteResult.flatOptions;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHeroDropdownOpen(true);
      setHeroActiveIdx((prev) => (opts.length ? (prev + 1) % opts.length : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHeroDropdownOpen(true);
      setHeroActiveIdx((prev) => (opts.length ? (prev - 1 + opts.length) % opts.length : -1));
    } else if (e.key === 'Escape') {
      setHeroDropdownOpen(false);
      setHeroActiveIdx(-1);
    } else if (e.key === 'Enter' && heroDropdownOpen && heroActiveIdx >= 0 && opts[heroActiveIdx]) {
      e.preventDefault();
      handleSelectAutocomplete(opts[heroActiveIdx]);
    }
  };

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setHeroDropdownOpen(false);
    const q = searchQuery.trim();
    navigate(q ? `/mentors?q=${encodeURIComponent(q)}` : '/mentors');
  };

  const applyHeroQuickSelection = (type: 'field' | 'skill', id: string) => {
    navigate(type === 'field' ? `/mentors?fields=${encodeURIComponent(id)}` : `/mentors?skills=${encodeURIComponent(id)}`);
  };

  const openAllFieldsExplorerFromHero = () => {
    setHeroDropdownOpen(false);
    navigate('/mentors?explore=1');
  };

  const handleSelectMentorForCard = (mentor: MentorCatalogItem) => {
    void loadFeaturedMentor(mentor.mentorId);
    document.getElementById('booking-card')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleProceedFromHeroCard = () => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    if (!selectedSlot) {
      if (featuredMentor) {
        navigate(`/mentors/${featuredMentor.mentorId}`);
      }
      return;
    }
    setShowBookingModal(true);
  };

  const activeRate = selectedSlot?.sessionRate ?? featuredMentor?.baseSessionRate ?? 250000;

  return (
    <>
      {/* SECTION 1: EDITORIAL HERO LAYOUT */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-8 lg:px-20 py-8 md:py-10 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-6 lg:gap-12 xl:gap-16 items-start">
          {/* Right Column in RTL */}
          <div className="col-span-1 md:col-span-7 flex flex-col justify-center space-y-5 lg:space-y-6 pt-1 md:pt-2">
            <div className="space-y-2">
              <h1 className="text-3xl sm:text-4xl md:text-[28px] lg:text-[42px] xl:text-[46px] font-extrabold leading-[1.42] lg:leading-[1.55] text-[#2C1A11] tracking-tight">
                جلسات ۱ به ۱ و هدفمند
                <br />
                منتورشیپ برای
                <br />
                مهندسان نرم‌افزار.
              </h1>
            </div>

            <p className="text-[14px] sm:text-base md:text-[13.5px] lg:text-[17px] text-[#5E4131] font-normal leading-[1.8] lg:leading-[1.85] max-w-[560px]">
              رزرو مستقیم زمان‌های اختصاصی با معماران ارشد و مهندسان باسابقه سیستم. هر جلسه دارای دستور کار مدون و از پیش تعیین‌شده است—بدون اتلاف وقت و بدون سردرگمی ارتباطات بی‌نتیجه.
            </p>

            {/* Hero Topic, Field & Expertise Search Box with Live Autocomplete */}
            <div className="relative z-30 w-full max-w-full lg:max-w-[560px] space-y-3 pt-1" ref={heroSearchRef}>
              <div className="relative">
                <form
                  onSubmit={handleHeroSearchSubmit}
                  className="w-full h-[58px] lg:h-[64px] liquid-glass-search-frame rounded-[22px] lg:rounded-[24px] p-2 pr-4 flex items-center justify-between focus-within:border-[#2C1A11] transition-all"
                >
                  <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 ml-2">
                    <svg className="w-5 h-5 text-[#5E4131] shrink-0" viewBox="0 0 20 20" fill="none">
                      <path
                        d="M14.1667 8.75C14.1667 11.7415 11.7415 14.1667 8.75 14.1667C5.75846 14.1667 3.33333 11.7415 3.33333 8.75C3.33333 5.75846 5.75846 3.33333 8.75 3.33333C11.7415 3.33333 14.1667 5.75846 14.1667 8.75Z"
                        stroke="#5E4131"
                        strokeWidth="1.33333"
                      />
                      <path d="M12.9167 12.9167L16.6667 16.6667" stroke="#5E4131" strokeWidth="1.33333" strokeLinecap="round" />
                    </svg>

                    <input
                      type="text"
                      autoComplete="off"
                      role="combobox"
                      aria-expanded={heroDropdownOpen}
                      value={searchQuery}
                      onFocus={() => setHeroDropdownOpen(true)}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setHeroDropdownOpen(true);
                        setHeroActiveIdx(-1);
                      }}
                      onKeyDown={handleHeroKeyDown}
                      placeholder="جستجوی حوزه، تخصص یا ابزار (مثلاً: React، سیستم‌های توزیع‌شده، LLM، امنیت)..."
                      className="w-full min-w-0 bg-transparent border-none outline-none text-[12.5px] sm:text-[13px] lg:text-[13.5px] text-[#2C1A11] placeholder:text-[#5E4131]/75 font-normal"
                    />

                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setHeroActiveIdx(-1);
                        }}
                        className="w-7 h-7 rounded-full bg-white/80 hover:bg-white border border-[#DFCFC0] text-[#5E4131] hover:text-[#2C1A11] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        title="پاک کردن جستجو"
                      >
                        <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                        </svg>
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="h-[44px] lg:h-[48px] px-5 lg:px-6 rounded-[14px] lg:rounded-[16px] bg-[#2C1A11] hover:bg-[#432A1C] text-white font-semibold text-[13px] lg:text-[14px] transition-colors shrink-0 flex items-center justify-center active:scale-95 cursor-pointer shadow-xs"
                  >
                    <span>جستجو</span>
                  </button>
                </form>

                <AutocompleteDropdown
                  open={heroDropdownOpen}
                  result={autocompleteResult}
                  query={searchQuery}
                  activeIdx={heroActiveIdx}
                  onSelect={(opt) => handleSelectAutocomplete(opt)}
                  onBrowseAllFields={openAllFieldsExplorerFromHero}
                />
              </div>

              {/* Cross-Discipline Suggested Focus Areas & Explorer Trigger */}
              <div className="flex flex-wrap items-center gap-x-3 lg:gap-x-4 gap-y-2 text-[12px] lg:text-[12.5px] font-medium text-[#5E4131] pt-0.5">
                <button
                  type="button"
                  onClick={() => applyHeroQuickSelection('skill', 'distributed-systems')}
                  className="underline underline-offset-4 decoration-[#DFCFC0] hover:decoration-[#2C1A11] hover:text-[#2C1A11] transition-all cursor-pointer"
                >
                  سیستم‌های توزیع‌شده
                </button>
                <span className="text-[#DFCFC0] select-none">•</span>
                <button
                  type="button"
                  onClick={() => applyHeroQuickSelection('skill', 'postgresql')}
                  className="underline underline-offset-4 decoration-[#DFCFC0] hover:decoration-[#2C1A11] hover:text-[#2C1A11] transition-all cursor-pointer"
                >
                  PostgreSQL
                </button>
                <span className="text-[#DFCFC0] select-none">•</span>
                <button
                  type="button"
                  onClick={() => applyHeroQuickSelection('field', 'ai-ml')}
                  className="underline underline-offset-4 decoration-[#DFCFC0] hover:decoration-[#2C1A11] hover:text-[#2C1A11] transition-all cursor-pointer"
                >
                  هوش مصنوعی و LLM
                </button>
                <span className="text-[#DFCFC0] select-none">•</span>
                <button
                  type="button"
                  onClick={() => applyHeroQuickSelection('skill', 'react')}
                  className="underline underline-offset-4 decoration-[#DFCFC0] hover:decoration-[#2C1A11] hover:text-[#2C1A11] transition-all cursor-pointer"
                >
                  React و فرانت‌اند
                </button>
                <span className="text-[#DFCFC0] select-none">•</span>
                <button
                  type="button"
                  onClick={() => applyHeroQuickSelection('field', 'security-appsec')}
                  className="underline underline-offset-4 decoration-[#DFCFC0] hover:decoration-[#2C1A11] hover:text-[#2C1A11] transition-all cursor-pointer"
                >
                  امنیت نرم‌افزار
                </button>
                <span className="text-[#DFCFC0] select-none">•</span>
                <button
                  type="button"
                  onClick={openAllFieldsExplorerFromHero}
                  className="inline-flex items-center gap-1 font-bold text-[#2C1A11] bg-white/80 hover:bg-white border border-[#DFCFC0] px-2.5 py-1 rounded-full transition-all cursor-pointer shadow-2xs"
                >
                  <span>مرور همه ۸ حوزه تخصصی</span>
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 5v14M5 12l7 7 7-7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Invariant Guarantees */}
            <div className="w-full max-w-full lg:max-w-[560px] pt-4 lg:pt-6 border-t border-[#DFCFC0]">
              <div className="flex items-center text-[12px] lg:text-[13.5px] font-medium text-[#2C1A11]">
                <div className="flex-1 text-right">
                  <span className="font-bold">تسویه امانی امن</span>
                  <p className="text-[11px] lg:text-xs text-[#5E4131] mt-0.5 font-normal">واریز خودکار به کیف پول</p>
                </div>
                <div className="h-[22px] w-px bg-[#DFCFC0] mx-2.5 sm:mx-3 lg:mx-4" />
                <div className="flex-1 text-right">
                  <span className="font-bold">قفل ۱۵ دقیقه‌ای</span>
                  <p className="text-[11px] lg:text-xs text-[#5E4131] mt-0.5 font-normal">تضمین نگه‌داشت نوبت</p>
                </div>
                <div className="h-[22px] w-px bg-[#DFCFC0] mx-2.5 sm:mx-3 lg:mx-4" />
                <div className="flex-1 text-right">
                  <span className="font-bold">ضمانت ۲۴ ساعته</span>
                  <p className="text-[11px] lg:text-xs text-[#5E4131] mt-0.5 font-normal">بازگشت کامل وجه</p>
                </div>
              </div>
            </div>
          </div>

          {/* Left Column in RTL: Live Liquid Glass Booking Card Frame */}
          <aside className="col-span-1 md:col-span-5 flex justify-center md:justify-start" id="booking-card">
            <div className="w-full max-w-[440px] lg:max-w-[500px] liquid-glass-card-frame rounded-[28px] p-5 sm:p-6 md:p-5 lg:p-8 xl:p-9 relative space-y-4 lg:space-y-6">
              {featuredMentor ? (
                <>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3 sm:gap-4">
                      <div className="w-[46px] h-[46px] lg:w-[52px] lg:h-[52px] rounded-2xl bg-[#F2E8DA] flex items-center justify-center shrink-0 border border-[#DFCFC0]">
                        <span className="font-bold text-[15px] lg:text-[16px] text-[#2C1A11]">
                          {getMonogram(featuredMentor.fullName)}
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-[17px] lg:text-[18px] font-bold text-[#2C1A11]">
                            {featuredMentor.fullName}
                          </h2>
                          <span className="w-[10px] h-[10px] rounded-full bg-[#8EC5FF] inline-block" title="منتور تاییدشده" />
                        </div>
                        <p className="text-[12px] lg:text-[13px] text-[#5E4131] mt-0.5 font-normal">
                          {featuredMentor.headline}
                        </p>
                      </div>
                    </div>

                    <div className="text-[12px] lg:text-[13px] font-bold text-[#2C1A11] bg-white px-2.5 lg:px-3 py-1 rounded-md border border-[#DFCFC0] flex items-center gap-1 shadow-2xs">
                      <svg className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1">
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                      </svg>
                      <span className="pt-0.5">{toPersianDigits(featuredMentor.averageRating.toFixed(1))}</span>
                    </div>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl lg:text-[26px] font-black text-[#2C1A11] farsi-nums">
                      {formatToman(activeRate, featuredMentor.currency)}
                    </span>
                    <span className="text-[12.5px] lg:text-[13.5px] text-[#5E4131]">
                      / جلسه {toPersianDigits(selectedSlot?.durationMinutes ?? 45)} دقیقه‌ای
                    </span>
                  </div>

                  <div className="h-px bg-[#DFCFC0]/80 w-full" />

                  <div className="space-y-2.5 lg:space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-[13px] lg:text-[13.5px] font-bold text-[#2C1A11]">انتخاب زمان جلسه</label>
                      <span className="text-[11px] lg:text-[11.5px] text-[#5E4131]">به وقت رسمی ایران (تهران)</span>
                    </div>

                    {featuredMentor.openSlots.length > 0 ? (
                      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                        {featuredMentor.openSlots.slice(0, 4).map((slot) => {
                          const isSelected = selectedSlot?.id === slot.id;
                          return (
                            <button
                              key={slot.id}
                              type="button"
                              onClick={() => setSelectedSlot(slot)}
                              className={`h-[56px] lg:h-[60px] px-3 rounded-[16px] lg:rounded-[18px] flex items-center justify-between transition-all cursor-pointer text-right hover:scale-[1.01] ${
                                isSelected
                                  ? 'bg-[#F3F8FF] border-2 border-[#8EC5FF]'
                                  : 'bg-white border border-[#DFCFC0] hover:border-[#8EC5FF]'
                              }`}
                            >
                              <div className="flex flex-col min-w-0">
                                <span className="text-[11px] lg:text-[12px] font-bold text-[#2C1A11] truncate">
                                  {formatJalaliDate(slot.startTime)}
                                </span>
                                <span className="text-[10px] text-[#5E4131]">
                                  {formatRelativeDayLabel(slot.startTime)}
                                </span>
                              </div>
                              <span className="text-[12px] font-extrabold text-[#2C1A11] bg-white px-2 py-1 rounded-md shadow-2xs shrink-0">
                                {formatTehranTime(slot.startTime)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[16px] p-3 text-xs text-[#5E4131]">
                        اسلات آزادی برای این منتور موجود نیست. منتور دیگری را از لیست پایین انتخاب کنید.
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[13px] lg:text-[13.5px] font-bold text-[#2C1A11]">دستور کار الزامی جلسه</label>
                      <span className="text-[10.5px] font-bold text-[#5E4131] bg-[#EFE3D5] px-2 py-0.5 rounded-md">
                        الزامی
                      </span>
                    </div>
                    <div className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[16px] p-3 space-y-1 text-right">
                      <p className="text-[11px] font-semibold text-[#5E4131]">موضوع نمونه جلسه:</p>
                      <p className="text-[12.5px] text-[#2C1A11] leading-relaxed">
                        بررسی معماری سیستم، رفع گلوگاه‌های دیتابیس یا مرور کد مخزن پروژه
                      </p>
                    </div>
                  </div>

                  <div className="inline-flex items-center px-3 py-1.5 rounded-[12px] bg-[#F5E9CF] text-[#79551F] text-[10.5px] lg:text-[11px] font-medium gap-2 shadow-2xs">
                    <svg className="w-3.5 h-3.5 text-[#79551F]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                      />
                    </svg>
                    <span>قفل اختصاصی ۱۵:۰۰ دقیقه تضمین‌شده</span>
                  </div>

                  <div className="pt-2 border-t border-[#DFCFC0]/80 space-y-1">
                    <div className="flex items-baseline justify-between">
                      <span className="text-[14px] font-bold text-[#2C1A11]">مبلغ قابل پرداخت:</span>
                      <span className="text-2xl lg:text-[26px] font-black text-[#2C1A11] farsi-nums">
                        {formatToman(activeRate, featuredMentor.currency)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5E4131]">
                      پرداخت مستقیم از کیف پول پیرو بدون هزینه اضافه
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleProceedFromHeroCard}
                    className="w-full h-[46px] lg:h-[48px] rounded-[16px] bg-[#8EC5FF] hover:bg-[#78B4F5] text-[#2C1A11] font-bold text-xs sm:text-sm flex items-center justify-center transition-all shadow-xs active:scale-98 cursor-pointer gap-2"
                  >
                    <span>
                      {selectedSlot ? 'ثبت نوبت و تدوین دستور کار جلسه' : 'مشاهده جزئیات پروفایل منتور'}
                    </span>
                    <svg className="w-4 h-4 rotate-180" viewBox="0 0 20 20" fill="currentColor">
                      <path
                        fillRule="evenodd"
                        d="M12.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-2.293-2.293a1 1 0 010-1.414z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </button>
                </>
              ) : (
                <BookingCardSkeleton />
              )}
            </div>
          </aside>
        </div>
      </main>

      {/* SECTION 2: HOW IT WORKS */}
      <section id="how-it-works" className="max-w-[1440px] mx-auto px-6 lg:px-20 py-16 lg:py-24 border-t border-[#DFCFC0]/60">
        <div className="text-center max-w-2xl mx-auto space-y-4 mb-14">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#8EC5FF]/25 border border-[#8EC5FF]/40 text-xs font-bold text-[#2C1A11]">
            <span>مسیر هدایت‌شده</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#2C1A11] leading-[1.55] tracking-tight">
            ۳ گام شفاف تا یک جلسه مهندسی اثربخش
          </h2>
          <p className="text-[15px] sm:text-base text-[#5E4131] leading-[1.85]">
            بدون مکالمات طولانی معارفه و گپ‌های بی‌نتیجه. در پیرو، هر دقیقه برای حل چالش‌های واقعی کد و معماری طراحی شده است.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="liquid-glass-card-frame rounded-[28px] p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#2C1A11] text-[#F2E8DA] flex items-center justify-center font-bold text-base shadow-xs">
                ۰۱
              </div>
              <h3 className="text-xl font-bold text-[#2C1A11] leading-[1.5]">انتخاب منتور و قفل زمان</h3>
              <p className="text-[14px] text-[#5E4131] leading-[1.85]">
                بر اساس زمینه فنی مورد نیاز، منتور دلخواه را انتخاب کرده و یک اسلات ۴۵ دقیقه‌ای را قفل کنید.
              </p>
            </div>
            <div className="pt-4 border-t border-[#DFCFC0]/60 flex items-center justify-between text-xs font-semibold text-[#5E4131]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                قفل انحصاری ۱۵ دقیقه‌ای
              </span>
              <span className="text-[#2C1A11]/60">بدون تداخل رزرو</span>
            </div>
          </div>

          <div className="liquid-glass-card-frame rounded-[28px] p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#8EC5FF] text-[#2C1A11] flex items-center justify-center font-bold text-base shadow-xs">
                ۰۲
              </div>
              <h3 className="text-xl font-bold text-[#2C1A11] leading-[1.5]">تدوین دستور کار مدون (Agenda)</h3>
              <p className="text-[14px] text-[#5E4131] leading-[1.85]">
                پیش از جلسه، مسئله، لینک ریپازیتوری یا سوالات اصلی را ارسال کنید تا منتور با کانتکست شما آشنا شود.
              </p>
            </div>
            <div className="pt-4 border-t border-[#DFCFC0]/60 flex items-center justify-between text-xs font-semibold text-[#5E4131]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#8EC5FF]" />
                حداکثر بهره‌وری زمانی
              </span>
              <span className="text-[#2C1A11]/60">تمرکز روی مغز مسئله</span>
            </div>
          </div>

          <div className="liquid-glass-card-frame rounded-[28px] p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-full bg-white border border-[#DFCFC0] text-[#2C1A11] flex items-center justify-center font-bold text-base shadow-xs">
                ۰۳
              </div>
              <h3 className="text-xl font-bold text-[#2C1A11] leading-[1.5]">جلسه ۱ به ۱ و تضمین امنیتی</h3>
              <p className="text-[14px] text-[#5E4131] leading-[1.85]">
                پس از تایید پرداخت، لینک جلسه منحصراً در داشبورد شرکت‌کنندگان تاییدشده نمایش داده می‌شود.
              </p>
            </div>
            <div className="pt-4 border-t border-[#DFCFC0]/60 flex items-center justify-between text-xs font-semibold text-[#5E4131]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                ضمانت بازگشت وجه ۲۴ ساعته
              </span>
              <span className="text-[#2C1A11]/60">محرمانگی کامل لینک</span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: FEATURED MENTORS SHOWCASE */}
      <section id="mentors" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-20 py-16 lg:py-24 border-t border-[#DFCFC0]/60">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#8EC5FF]/25 border border-[#8EC5FF]/40 text-xs font-bold text-[#2C1A11]">
              <span>منتورهای برگزیده • ۸ حوزه تخصصی</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#2C1A11] leading-[1.55] tracking-tight">
              یادگیری مستقیم از معماران باسابقه
            </h2>
            <p className="text-[15px] sm:text-base text-[#5E4131] leading-[1.85]">
              تعدادی از منتورهای فعال پلتفرم را در زیر ببینید یا برای فیلتر پیشرفته بر اساس تخصص، تعرفه و زمان آزاد وارد پنل جستجوی منتورها شوید.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0 self-start md:self-auto">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{toPersianDigits(rawMentors.length)} منتور ارشد فعال</span>
            </div>
            <Link
              to="/mentors"
              className="h-10 px-5 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white text-xs font-bold inline-flex items-center gap-2 transition-all shadow-xs"
            >
              <span>پنل جستجوی پیشرفته</span>
              <svg className="w-3.5 h-3.5 rotate-180" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M12.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-2.293-2.293a1 1 0 010-1.414z"
                  clipRule="evenodd"
                />
              </svg>
            </Link>
          </div>
        </div>

        {error && (
          <div className="rounded-[20px] p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold mb-6">
            {error}
          </div>
        )}

        {loading ? (
          <MentorCardGridSkeleton count={6} />
        ) : featuredList.length === 0 ? (
          <div className="liquid-glass-card-frame rounded-[28px] p-10 text-center text-sm text-[#5E4131]">
            در حال حاضر منتور فعالی ثبت نشده است.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {featuredList.map((mentor) => (
                <MentorCard
                  key={mentor.mentorId}
                  mentor={mentor}
                  isSelected={featuredMentor?.mentorId === mentor.mentorId}
                  onSelectForBookingCard={handleSelectMentorForCard}
                  onToggleTag={handleToggleCardTag}
                />
              ))}
            </div>

            <div className="mt-10 flex justify-center">
              <Link
                to="/mentors"
                className="h-12 px-8 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2.5 transition-all shadow-md"
              >
                <span>مشاهده همه {toPersianDigits(rawMentors.length)} منتور و جستجوی پیشرفته</span>
                <svg className="w-4 h-4 rotate-180" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M12.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-2.293-2.293a1 1 0 010-1.414z"
                    clipRule="evenodd"
                  />
                </svg>
              </Link>
            </div>
          </>
        )}
      </section>

      {/* SECTION 4: BECOME A MENTOR */}
      <section id="become-mentor" className="max-w-[1440px] mx-auto px-6 lg:px-20 py-16 lg:py-24 border-t border-[#DFCFC0]/60">
        <div className="liquid-glass-card-frame rounded-[36px] p-8 md:p-14 lg:p-16 relative overflow-hidden space-y-10">
          <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-[#DFCFC0]/60">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#2C1A11] text-[#F2E8DA] text-xs font-bold shadow-xs">
                <span>مسیر رشد حرفه‌ای • پیوستن به هیئت منتورها</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#2C1A11] leading-[1.5] tracking-tight">
                دانش و تجربیات معماری خود را به اشتراک بگذارید؛ منتور پیرو شوید.
              </h2>
              <p className="text-sm sm:text-base text-[#5E4131] leading-relaxed">
                پلتفرم پیرو با تسویه منظم و امانی، جلسات غربال‌شده با دستور کار فنی اجباری، و آزادی عمل کامل در تقویم، فضایی استاندارد برای لیدها و معماران باسابقه فراهم کرده است.
              </p>
            </div>
            <Link
              to="/become-mentor"
              className="h-12 px-6 sm:px-8 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-sm inline-flex items-center justify-center gap-2.5 transition-all shadow-md shrink-0"
            >
              <span>+ ورود به پنل اختصاصی مربیان</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative z-10">
            <div className="bg-white/80 p-6 sm:p-7 rounded-[26px] border border-[#DFCFC0] space-y-3">
              <h3 className="text-lg font-bold text-[#2C1A11]">تسویه امن و منظم پس از هر جلسه</h3>
              <p className="text-xs sm:text-[13px] text-[#5E4131] leading-relaxed">
                پس از تکمیل هر جلسه مشاوره، درآمد خالص شما به‌طور خودکار به کیف پول مشترک حسابتان واریز می‌شود.
              </p>
            </div>
            <div className="bg-white/80 p-6 sm:p-7 rounded-[26px] border border-[#DFCFC0] space-y-3">
              <h3 className="text-lg font-bold text-[#2C1A11]">دستور کار مدون و از پیش تعیین‌شده</h3>
              <p className="text-xs sm:text-[13px] text-[#5E4131] leading-relaxed">
                هیچ جلسه‌ای بدون دستور کار ثبت نمی‌شود؛ منتی موظف است عنوان، سوالات کلیدی و لینک مخزن را پیش از پرداخت وارد کند.
              </p>
            </div>
            <div className="bg-white/80 p-6 sm:p-7 rounded-[26px] border border-[#DFCFC0] space-y-3">
              <h3 className="text-lg font-bold text-[#2C1A11]">کنترل کامل تقویم بدون تداخل</h3>
              <p className="text-xs sm:text-[13px] text-[#5E4131] leading-relaxed">
                زمان‌های آزاد شما به‌صورت خودکار مدیریت شده و از هرگونه تداخل زمانی جلوگیری می‌شود.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: PRINCIPLES & TRANSPARENCY */}
      <section id="principles" className="max-w-[1440px] mx-auto px-6 lg:px-20 py-16 lg:py-24 border-t border-[#DFCFC0]/60">
        <div className="liquid-glass-card-frame rounded-[32px] p-8 md:p-14 relative overflow-hidden">
          <div className="relative z-10 max-w-3xl space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#2C1A11] text-[#F2E8DA] text-xs font-bold shadow-xs">
              <span>اصول بنیادی و تعهدات پیرو</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#2C1A11] leading-[1.55] tracking-tight">
              شفافیت کامل مالی و حفظ حریم خصوصی کدها
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-2">
              <div className="bg-white rounded-[20px] p-5 border border-[#DFCFC0] shadow-xs space-y-2">
                <div className="text-base font-bold text-[#2C1A11] flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  تسویه خودکار پس از جلسه
                </div>
                <p className="text-xs text-[#5E4131] leading-[1.8]">
                  پس از برگزاری و تکمیل هر نشست، درآمد جلسه به‌صورت خودکار به کیف پول منتور واریز می‌شود.
                </p>
              </div>
              <div className="bg-white rounded-[20px] p-5 border border-[#DFCFC0] shadow-xs space-y-2">
                <div className="text-base font-bold text-[#2C1A11] flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#8EC5FF]" />
                  تضمین بازگشت وجه
                </div>
                <p className="text-xs text-[#5E4131] leading-[1.8]">
                  امکان لغو تا ۲۴ ساعت قبل با عودت ۱۰۰٪ وجه و آزادسازی خودکار اسلات.
                </p>
              </div>
              <div className="bg-white rounded-[20px] p-5 border border-[#DFCFC0] shadow-xs space-y-2">
                <div className="text-base font-bold text-[#2C1A11] flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                  محرمانگی لینک و دستورکار
                </div>
                <p className="text-xs text-[#5E4131] leading-[1.8]">
                  لینک جلسه ویدیویی تا پیش از تایید پرداخت و احراز مالکیت پنهان می‌ماند.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PRODUCTION FOOTER */}
      <footer className="border-t border-[#DFCFC0]/80 bg-[#F2E8DA]/60 pt-14 pb-10">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-20 space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 text-right">
            <div className="md:col-span-2 space-y-3">
              <div className="flex items-center gap-3">
                <img src="/brand/peyroo_logo_cropped_transparent.svg" alt="پیرو" className="h-8 w-auto" />
                <span className="text-xs font-bold text-[#5E4131] px-2.5 py-0.5 rounded-full bg-white/80 border border-[#DFCFC0]">
                  شبکه تخصصی مربی‌گری مهندسی نرم‌افزار
                </span>
              </div>
              <p className="text-xs text-[#5E4131] leading-relaxed max-w-md">
                پیرو نخستین پلتفرم ساختاریافته برای اتصال مهندسان نرم‌افزار به معماران ارشد با دستور کار مدون، جلسات ویدیویی باکیفیت و تضمین محرمانگی فنی (NDA) است.
              </p>
            </div>
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold text-[#2C1A11] border-r-2 border-[#2C1A11] pr-2.5">کاوش و رزرو</h4>
              <ul className="space-y-1.5 text-xs font-semibold text-[#5E4131]">
                <li><Link to="/mentors" className="hover:text-[#2C1A11]">جستجوی منتورهای ارشد</Link></li>
                <li><a href="#how-it-works" className="hover:text-[#2C1A11]">مراحل و نحوه کارکرد</a></li>
                <li><Link to="/dashboard" className="hover:text-[#2C1A11] font-bold text-[#2C1A11]">میز کار کاربری</Link></li>
              </ul>
            </div>
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold text-[#2C1A11] border-r-2 border-[#2C1A11] pr-2.5">مربی‌گری</h4>
              <ul className="space-y-1.5 text-xs font-semibold text-[#5E4131]">
                <li><Link to="/become-mentor" className="hover:text-[#2C1A11] font-bold text-[#2C1A11]">درخواست منتور شدن</Link></li>
                <li><a href="#principles" className="hover:text-[#2C1A11]">اصول و تعهدات پیرو</a></li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-[#DFCFC0]/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#5E4131]">
            <span>© سال ۱۴۰۵ پلتفرم منتورشیپ مهندسی نرم‌افزار پیرو (Peyroo).</span>
            <span className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-1 rounded-full flex items-center gap-1.5 font-bold text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
              سامانه فعال و پایدار
            </span>
          </div>
        </div>
      </footer>

      {showBookingModal && featuredMentor && selectedSlot && (
        <BookingAgendaModal
          slot={selectedSlot}
          mentorName={featuredMentor.fullName}
          mentorHeadline={featuredMentor.headline}
          onClose={() => setShowBookingModal(false)}
          onBooked={(bookingId) => navigate(`/checkout?bookingId=${bookingId}`)}
        />
      )}
    </>
  );
}
