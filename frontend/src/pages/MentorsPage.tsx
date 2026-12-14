import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  apiFetch,
  formatJalaliDate,
  formatTehranTime,
  formatToman,
  getMonogram,
  toPersianDigits,
} from '../api/client';
import { AutocompleteDropdown } from '../components/AutocompleteDropdown';
import { MentorCatalogItem } from '../components/MentorCard';
import { MentorListSkeleton } from '../components/Skeleton';
import { TaxonomyExplorer } from '../components/TaxonomyExplorer';
import { useAuth } from '../context/AuthContext';
import {
  AutocompleteOption,
  buildAutocompleteGroups,
  computeFilteredMentors,
  enrichMentorWithTaxonomy,
  FIELD_BY_ID,
  FIELDS_TAXONOMY,
  findSkillByTagOrName,
  matchesSearchTerm,
  MatchMode,
  SKILL_BY_ID,
  SortMode,
} from '../data/taxonomy';

const PAGE_SIZE = 12;

const SUGGESTED_SKILL_IDS = [
  'postgresql',
  'react',
  'llm-engineering',
  'kubernetes',
  'appsec',
  'system-design',
];

const PRICE_CEILINGS = [
  { value: '', label: 'همه تعرفه‌ها' },
  { value: '300000', label: 'تا ۳۰۰٬۰۰۰ تومان' },
  { value: '500000', label: 'تا ۵۰۰٬۰۰۰ تومان' },
  { value: '800000', label: 'تا ۸۰۰٬۰۰۰ تومان' },
] as const;

function parseListParam(val: string | null): string[] {
  if (!val) return [];
  return Array.from(
    new Set(
      val
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  );
}

export function MentorsPage() {
  const { showToast } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [rawMentors, setRawMentors] = useState<MentorCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // URL-synced filters
  const searchQuery = searchParams.get('q') ?? '';
  const selectedFields = useMemo(() => parseListParam(searchParams.get('fields')), [searchParams]);
  const selectedSkills = useMemo(() => parseListParam(searchParams.get('skills')), [searchParams]);
  const matchMode: MatchMode = searchParams.get('mode') === 'any' ? 'any' : 'all';
  const rawSort = searchParams.get('sort');
  const sortBy: SortMode =
    rawSort === 'rating' || rawSort === 'price_asc' || rawSort === 'reviews_desc'
      ? rawSort
      : 'relevance';
  const onlyAvailable = searchParams.get('available') === '1';
  const maxPriceParam = searchParams.get('maxPrice') ?? '';
  const maxPrice = maxPriceParam && !Number.isNaN(Number(maxPriceParam)) ? Number(maxPriceParam) : null;
  const pageParam = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1);

  const [isExplorerOpen, setIsExplorerOpen] = useState(() => searchParams.get('explore') === '1');
  const [activeExplorerFieldId, setActiveExplorerFieldId] = useState(FIELDS_TAXONOMY[0].id);

  // Autocomplete UI state
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const updateParams = (mutator: (next: URLSearchParams) => void, resetPage = true) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        mutator(next);
        if (resetPage) next.delete('page');
        return next;
      },
      { replace: true },
    );
  };

  const setQueryText = (val: string) => {
    updateParams((next) => {
      if (val) next.set('q', val);
      else next.delete('q');
    });
  };

  const setListParam = (key: 'fields' | 'skills', items: string[]) => {
    updateParams((next) => {
      if (items.length > 0) next.set(key, items.join(','));
      else next.delete(key);
    });
  };

  const toggleFieldFilter = (fieldId: string) => {
    const exists = selectedFields.includes(fieldId);
    const next = exists ? selectedFields.filter((id) => id !== fieldId) : [...selectedFields, fieldId];
    setListParam('fields', next);
  };

  const toggleSkillFilter = (skillId: string) => {
    const exists = selectedSkills.includes(skillId);
    const next = exists ? selectedSkills.filter((id) => id !== skillId) : [...selectedSkills, skillId];
    setListParam('skills', next);
  };

  const handleToggleCardTag = (tag: string) => {
    const matchedSkill = findSkillByTagOrName(tag);
    if (matchedSkill) {
      toggleSkillFilter(matchedSkill.id);
    } else {
      setQueryText(tag);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetAllFilters = () => {
    setDropdownOpen(false);
    setActiveIdx(-1);
    setSearchParams({}, { replace: true });
  };

  const enrichedMentors = useMemo(
    () => rawMentors.map(enrichMentorWithTaxonomy),
    [rawMentors],
  );

  const autocompleteResult = useMemo(
    () => buildAutocompleteGroups(enrichedMentors, searchQuery, selectedFields, selectedSkills),
    [enrichedMentors, searchQuery, selectedFields, selectedSkills],
  );

  const filteredMentors = useMemo(() => {
    const base = computeFilteredMentors(enrichedMentors, {
      selectedFields,
      selectedSkills,
      query: searchQuery,
      matchMode,
      sortBy,
    });
    return base.filter((m) => {
      if (onlyAvailable && !m.nextAvailableSlot) return false;
      if (maxPrice !== null && m.baseSessionRate > maxPrice) return false;
      return true;
    });
  }, [enrichedMentors, selectedFields, selectedSkills, searchQuery, matchMode, sortBy, onlyAvailable, maxPrice]);

  const totalTokens = selectedFields.length + selectedSkills.length;
  const hasActiveFilters =
    totalTokens > 0 || Boolean(searchQuery.trim()) || onlyAvailable || maxPrice !== null;

  const totalPages = Math.max(1, Math.ceil(filteredMentors.length / PAGE_SIZE));
  const currentPage = Math.min(pageParam, totalPages);
  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const pageMentors = filteredMentors.slice(startIdx, startIdx + PAGE_SIZE);

  const goToPage = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    updateParams((next) => {
      if (clamped <= 1) next.delete('page');
      else next.set('page', String(clamped));
    }, false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectAutocomplete = (opt: AutocompleteOption) => {
    updateParams((next) => {
      if (opt.kind === 'field') {
        const list = parseListParam(next.get('fields'));
        if (!list.includes(opt.id)) next.set('fields', [...list, opt.id].join(','));
        next.delete('q');
      } else if (opt.kind === 'skill') {
        const list = parseListParam(next.get('skills'));
        if (!list.includes(opt.id)) next.set('skills', [...list, opt.id].join(','));
        next.delete('q');
      } else {
        next.set('q', opt.label);
      }
    });
    setDropdownOpen(false);
    setActiveIdx(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const opts = autocompleteResult.flatOptions;
    if (e.key === 'Backspace' && !searchQuery) {
      if (selectedSkills.length > 0) {
        setListParam('skills', selectedSkills.slice(0, -1));
      } else if (selectedFields.length > 0) {
        setListParam('fields', selectedFields.slice(0, -1));
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setDropdownOpen(true);
      setActiveIdx((prev) => (opts.length ? (prev + 1) % opts.length : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setDropdownOpen(true);
      setActiveIdx((prev) => (opts.length ? (prev - 1 + opts.length) % opts.length : -1));
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
      setActiveIdx(-1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (dropdownOpen && activeIdx >= 0 && opts[activeIdx]) {
        handleSelectAutocomplete(opts[activeIdx]);
      } else {
        setDropdownOpen(false);
      }
    }
  };

  return (
    <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-20 py-8 md:py-10 space-y-7">
      {/* Header Strip */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#8EC5FF]/25 border border-[#8EC5FF]/40 text-xs font-bold text-[#2C1A11]">
            <span>پنل جامع جستجو و فیلتر تخصصی</span>
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#2C1A11] leading-[1.45] tracking-tight">
            کاوش و جستجوی تخصصی منتورها
          </h1>
          <p className="text-xs sm:text-sm text-[#5E4131] leading-[1.85]">
            از میان تمام مربیان تاییدشده بر اساس حوزه فنی، مهارت‌ها، بازه تعرفه و زمان آزاد قابل رزرو جستجو و ترکیب کنید.
          </p>
        </div>

        <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-white border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] shadow-2xs shrink-0 self-start md:self-auto">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span>
            {toPersianDigits(filteredMentors.length)} نتیجه از {toPersianDigits(rawMentors.length)} منتور فعال
          </span>
        </div>
      </section>

      {/* Search & Scalability Filter Panel */}
      <section className="liquid-glass-search-frame rounded-[24px] p-3.5 sm:p-4 lg:p-5 relative z-20 space-y-3.5">
        {/* Row 1: Multi-Token Combobox + Explorer Toggle + Sort */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5 sm:gap-3">
          <div className="relative flex-1 min-w-0" ref={searchWrapRef}>
            <div
              onClick={() => inputRef.current?.focus()}
              className="w-full min-h-[50px] px-3 py-1.5 rounded-[16px] bg-white border border-[#DFCFC0] focus-within:border-[#2C1A11] focus-within:ring-2 focus-within:ring-[#8EC5FF]/40 flex flex-wrap items-center gap-1.5 transition-all shadow-2xs cursor-text"
            >
              <svg width="20" height="20" className="w-5 h-5 text-[#5E4131] shrink-0 ml-1" viewBox="0 0 20 20" fill="none">
                <path
                  d="M14.1667 8.75C14.1667 11.7415 11.7415 14.1667 8.75 14.1667C5.75846 14.1667 3.33333 11.7415 3.33333 8.75C3.33333 5.75846 5.75846 3.33333 8.75 3.33333C11.7415 3.33333 14.1667 5.75846 14.1667 8.75Z"
                  stroke="#5E4131"
                  strokeWidth="1.4"
                />
                <path d="M12.9167 12.9167L16.6667 16.6667" stroke="#5E4131" strokeWidth="1.4" strokeLinecap="round" />
              </svg>

              {selectedFields.map((fieldId) => {
                const field = FIELD_BY_ID[fieldId];
                if (!field) return null;
                return (
                  <span
                    key={`f-${fieldId}`}
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#2C1A11] text-white text-[11px] font-bold shrink-0"
                  >
                    <span>حوزه: {field.fa}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFieldFilter(fieldId);
                      }}
                      className="w-4 h-4 rounded-full hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
                      aria-label={`حذف فیلتر ${field.fa}`}
                    >
                      <svg className="w-3 h-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                      </svg>
                    </button>
                  </span>
                );
              })}

              {selectedSkills.map((skillId) => {
                const skill = SKILL_BY_ID[skillId];
                if (!skill) return null;
                return (
                  <span
                    key={`s-${skillId}`}
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#F3F8FF] border border-[#8EC5FF] text-[#2C1A11] text-[11px] font-bold shrink-0"
                  >
                    <span>{skill.fa}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSkillFilter(skillId);
                      }}
                      className="w-4 h-4 rounded-full hover:bg-[#8EC5FF]/35 inline-flex items-center justify-center cursor-pointer"
                      aria-label={`حذف تخصص ${skill.fa}`}
                    >
                      <svg className="w-3 h-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                      </svg>
                    </button>
                  </span>
                );
              })}

              <input
                ref={inputRef}
                type="text"
                autoComplete="off"
                role="combobox"
                aria-expanded={dropdownOpen}
                value={searchQuery}
                onFocus={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setQueryText(e.target.value);
                  setDropdownOpen(true);
                  setActiveIdx(-1);
                }}
                onKeyDown={handleKeyDown}
                placeholder="جستجو در نام منتور، حوزه یا تخصص (مثلاً: React، PostgreSQL، Kubernetes، امنیت)..."
                className="flex-1 min-w-[160px] h-9 bg-transparent border-none outline-none text-xs sm:text-[13px] text-[#2C1A11] placeholder:text-[#5E4131]/70 font-normal"
              />

              {searchQuery && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setQueryText('');
                    setActiveIdx(-1);
                  }}
                  className="w-7 h-7 rounded-full hover:bg-[#F2E8DA] text-[#5E4131] hover:text-[#2C1A11] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                  title="پاک کردن عبارت متنی"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                  </svg>
                </button>
              )}
            </div>

            <AutocompleteDropdown
              open={dropdownOpen}
              result={autocompleteResult}
              query={searchQuery}
              activeIdx={activeIdx}
              onSelect={handleSelectAutocomplete}
            />
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const nextOpen = !isExplorerOpen;
                setIsExplorerOpen(nextOpen);
                updateParams((next) => {
                  if (nextOpen) next.set('explore', '1');
                  else next.delete('explore');
                }, false);
              }}
              aria-expanded={isExplorerOpen}
              className="h-[50px] px-4 rounded-[16px] bg-[#FBF8F4] hover:bg-[#F2E8DA] border border-[#DFCFC0] hover:border-[#2C1A11]/50 text-xs font-bold text-[#2C1A11] inline-flex items-center justify-between sm:justify-center gap-2 transition-all cursor-pointer shadow-2xs shrink-0"
            >
              <span className="inline-flex items-center gap-2">
                <svg className="w-4 h-4 text-[#5E4131]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect width="7" height="7" x="3" y="3" rx="1.5" />
                  <rect width="7" height="7" x="14" y="3" rx="1.5" />
                  <rect width="7" height="7" x="14" y="14" rx="1.5" />
                  <rect width="7" height="7" x="3" y="14" rx="1.5" />
                </svg>
                <span>همه حوزه‌ها و تخصص‌ها</span>
              </span>
              <svg
                className={`w-4 h-4 text-[#5E4131] transition-transform duration-200 ${
                  isExplorerOpen ? 'rotate-180' : ''
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            <select
              value={sortBy}
              onChange={(e) =>
                updateParams((next) => {
                  const v = e.target.value as SortMode;
                  if (v === 'relevance') next.delete('sort');
                  else next.set('sort', v);
                })
              }
              className="w-full sm:w-auto h-[50px] px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] hover:border-[#2C1A11]/50 focus:border-[#2C1A11] outline-none text-xs font-bold text-[#2C1A11] cursor-pointer shadow-2xs transition-all"
            >
              <option value="relevance">مرتب‌سازی: مرتبط‌ترین</option>
              <option value="rating">بالاترین امتیاز</option>
              <option value="price_asc">کمترین تعرفه جلسه</option>
              <option value="reviews_desc">بیشترین نظرات ثبت‌شده</option>
            </select>
          </div>
        </div>

        {/* Expandable 2-Column Taxonomy Explorer */}
        <TaxonomyExplorer
          open={isExplorerOpen}
          mentors={enrichedMentors}
          activeFieldId={activeExplorerFieldId}
          selectedFields={selectedFields}
          selectedSkills={selectedSkills}
          onSelectExplorerField={setActiveExplorerFieldId}
          onToggleFieldFilter={toggleFieldFilter}
          onToggleSkillFilter={toggleSkillFilter}
          onClose={() => {
            setIsExplorerOpen(false);
            updateParams((next) => next.delete('explore'), false);
          }}
        />

        {/* Row 2: Scalability Filters (Price Ceiling, Open Slot Availability, AND/OR, Clear) */}
        <div className="pt-2.5 border-t border-[#DFCFC0]/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="فیلتر سقف تعرفه"
              value={maxPriceParam}
              onChange={(e) =>
                updateParams((next) => {
                  if (e.target.value) next.set('maxPrice', e.target.value);
                  else next.delete('maxPrice');
                })
              }
              className="h-9 px-3 rounded-full bg-white border border-[#DFCFC0] hover:border-[#2C1A11]/50 outline-none text-[11px] font-bold text-[#2C1A11] cursor-pointer"
            >
              {PRICE_CEILINGS.map((p) => (
                <option key={p.value || 'all'} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                updateParams((next) => {
                  if (onlyAvailable) next.delete('available');
                  else next.set('available', '1');
                })
              }
              className={`h-9 px-3.5 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                onlyAvailable
                  ? 'bg-[#2C1A11] text-white border-[#2C1A11]'
                  : 'bg-white hover:bg-[#F2E8DA] text-[#2C1A11] border-[#DFCFC0]'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${onlyAvailable ? 'bg-emerald-400' : 'bg-emerald-600'}`} />
              <span>فقط منتورهای دارای زمان آزاد</span>
            </button>

            {totalTokens >= 2 && (
              <button
                type="button"
                onClick={() =>
                  updateParams((next) => {
                    if (matchMode === 'all') next.set('mode', 'any');
                    else next.delete('mode');
                  })
                }
                className="h-9 px-3 rounded-full bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-[11px] font-bold text-[#2C1A11] inline-flex items-center gap-1.5 transition-all cursor-pointer"
                title="تغییر منطق ترکیب فیلترهای چندگانه (AND / OR)"
              >
                {matchMode === 'all' ? (
                  <>
                    <span>تطابق چندگانه: همه انتخاب‌ها (AND)</span>
                    <span className="w-2 h-2 rounded-full bg-[#8EC5FF]" />
                  </>
                ) : (
                  <>
                    <span>تطابق چندگانه: حداقل یکی (OR)</span>
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                  </>
                )}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[#5E4131] font-medium">
            {filteredMentors.length === 0 ? (
              <span className="font-bold text-rose-700">۰ منتور منطبق یافت شد</span>
            ) : (
              <span>
                نمایش <strong className="text-[#2C1A11]">{toPersianDigits(startIdx + 1)}</strong> تا{' '}
                <strong className="text-[#2C1A11]">
                  {toPersianDigits(Math.min(startIdx + PAGE_SIZE, filteredMentors.length))}
                </strong>{' '}
                از <strong className="text-[#2C1A11]">{toPersianDigits(filteredMentors.length)}</strong> منتور
              </span>
            )}

            {(hasActiveFilters || sortBy !== 'relevance') && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="h-8 px-3 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                </svg>
                <span>پاک کردن همه فیلترها</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-[20px] p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
          {error}
        </div>
      )}

      {/* Results & Pagination */}
      {loading ? (
        <MentorListSkeleton count={6} />
      ) : pageMentors.length === 0 ? (
        <div className="bg-white rounded-[28px] border border-[#DFCFC0] p-8 sm:p-12 text-center max-w-2xl mx-auto shadow-sm space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-[#FBF8F4] border border-[#DFCFC0] text-[#5E4131] flex items-center justify-center mx-auto">
            <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
              <path d="M8 11h6" />
            </svg>
          </div>
          <div className="space-y-2">
            <h3 className="text-lg sm:text-xl font-extrabold text-[#2C1A11]">
              منتوری با این ترکیب فیلترها یافت نشد
            </h3>
            <p className="text-xs sm:text-sm text-[#5E4131] leading-relaxed">
              {totalTokens >= 2 && matchMode === 'all' ? (
                <>
                  هیچ منتوری هم‌زمان تمام فیلترهای انتخاب‌شده را ندارد. می‌توانید حالت تطابق را به{' '}
                  <button
                    type="button"
                    onClick={() => updateParams((next) => next.set('mode', 'any'))}
                    className="font-bold text-[#2C1A11] underline cursor-pointer"
                  >
                    حداقل یکی (OR)
                  </button>{' '}
                  تغییر دهید یا فیلترها را پاک کنید.
                </>
              ) : searchQuery.trim() ? (
                <>
                  برای عبارت «<strong className="text-[#2C1A11]">{searchQuery.trim()}</strong>» منتور فعالی پیدا نشد. یکی از تخصص‌های پرتقاضای زیر را امتحان کنید:
                </>
              ) : (
                'نتیجه‌ای مطابق با فیلترهای انتخابی پیدا نشد.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {SUGGESTED_SKILL_IDS.map((sId) => {
              const s = SKILL_BY_ID[sId];
              if (!s) return null;
              return (
                <button
                  key={sId}
                  type="button"
                  onClick={() =>
                    updateParams((next) => {
                      next.delete('q');
                      next.delete('fields');
                      next.set('skills', sId);
                    })
                  }
                  className="h-8 px-3 rounded-full bg-[#FBF8F4] hover:bg-[#F3F8FF] border border-[#DFCFC0] hover:border-[#8EC5FF] text-xs font-bold text-[#2C1A11] cursor-pointer transition-all"
                >
                  {s.fa}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={resetAllFilters}
              className="h-10 px-5 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white text-xs font-bold transition-all cursor-pointer shadow-xs"
            >
              پاک کردن جستجو و نمایش همه منتورها
            </button>
            <button
              type="button"
              onClick={() => {
                const target = searchQuery.trim() ? `«${searchQuery.trim()}»` : 'ترکیب تخصصی مورد نظر شما';
                showToast(
                  `درخواست افزودن منتور برای ${target} ثبت شد و در اولویت جذب هیئت منتورهای پیرو قرار گرفت.`,
                  'success',
                );
              }}
              className="h-10 px-5 rounded-full bg-[#FBF8F4] hover:bg-[#F2E8DA] border border-[#DFCFC0] text-[#2C1A11] text-xs font-bold transition-all cursor-pointer"
            >
              پیشنهاد افزودن این تخصص به پیرو
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="liquid-glass-card-frame rounded-[24px] overflow-hidden divide-y divide-[#DFCFC0]/70">
            {pageMentors.map((mentor) => {
              const q = searchQuery.trim();
              return (
                <article
                  key={mentor.mentorId}
                  className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 hover:bg-white/75 transition-colors"
                >
                  {/* Right side in RTL: Avatar, Identity, Rating, Headline & Clickable Tags */}
                  <div className="flex items-start gap-3.5 sm:gap-4 min-w-0 flex-1">
                    <Link
                      to={`/mentors/${mentor.mentorId}`}
                      className="w-12 h-12 rounded-2xl bg-[#F2E8DA] border border-[#DFCFC0] flex items-center justify-center font-bold text-sm text-[#2C1A11] shrink-0 hover:border-[#2C1A11] transition-colors"
                    >
                      {getMonogram(mentor.fullName)}
                    </Link>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/mentors/${mentor.mentorId}`}
                          className="text-base sm:text-[17px] font-bold text-[#2C1A11] hover:underline truncate"
                        >
                          {mentor.fullName}
                        </Link>
                        <span className="w-2.5 h-2.5 rounded-full bg-[#8EC5FF] shrink-0" title="منتور تاییدشده" />
                        <span className="text-[11px] font-bold text-[#2C1A11] bg-white px-2 py-0.5 rounded-lg border border-[#DFCFC0] inline-flex items-center gap-1 shrink-0">
                          <svg className="w-3 h-3 text-amber-500 fill-amber-400" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1">
                            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                          </svg>
                          <span>{toPersianDigits(mentor.averageRating.toFixed(1))}</span>
                          {mentor.totalReviewsCount > 0 && (
                            <span className="text-[#5E4131] font-medium">
                              ({toPersianDigits(mentor.totalReviewsCount)})
                            </span>
                          )}
                        </span>
                      </div>

                      <p className="text-xs sm:text-[13px] text-[#5E4131] leading-relaxed">{mentor.headline}</p>

                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {mentor.expertiseTags.slice(0, 8).map((tag) => {
                          const matchedSkill = findSkillByTagOrName(tag);
                          const isTagActive =
                            (matchedSkill && selectedSkills.includes(matchedSkill.id)) ||
                            (q ? matchesSearchTerm(tag, q) : false);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => handleToggleCardTag(tag)}
                              title={`فیلتر بر اساس ${tag}`}
                              className={`px-2.5 py-0.5 rounded-[10px] text-[11px] transition-all cursor-pointer ${
                                isTagActive
                                  ? 'bg-[#F3F8FF] border border-[#8EC5FF] font-bold text-[#2C1A11]'
                                  : 'bg-white border border-[#DFCFC0] hover:border-[#2C1A11] font-medium text-[#2C1A11]'
                              }`}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Left side in RTL: Next Slot, Session Rate & Action Button */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-4 sm:gap-6 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#DFCFC0]/60 shrink-0">
                    <div className="text-right lg:text-left space-y-0.5 min-w-[140px]">
                      <span className="text-[10.5px] text-[#5E4131] block">نزدیک‌ترین زمان آزاد</span>
                      <span
                        className={`text-xs font-bold ${
                          mentor.nextAvailableSlot ? 'text-emerald-800' : 'text-[#5E4131]'
                        }`}
                      >
                        {mentor.nextAvailableSlot
                          ? `${formatJalaliDate(mentor.nextAvailableSlot)} • ${formatTehranTime(mentor.nextAvailableSlot)}`
                          : 'بدون زمان آزاد'}
                      </span>
                    </div>

                    <div className="text-right lg:text-left space-y-0.5 min-w-[115px]">
                      <span className="text-[10.5px] text-[#5E4131] block">تعرفه جلسه</span>
                      <span className="text-sm sm:text-base font-black text-[#2C1A11]">
                        {formatToman(mentor.baseSessionRate, mentor.currency)}
                      </span>
                    </div>

                    <Link
                      to={`/mentors/${mentor.mentorId}`}
                      className="h-10 px-5 rounded-[14px] bg-[#2C1A11] hover:bg-[#432A1C] text-white text-xs font-bold inline-flex items-center justify-center transition-all shadow-2xs shrink-0"
                    >
                      مشاهده زمان‌ها
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          {totalPages > 1 && (
            <nav
              aria-label="صفحه‌بندی منتورها"
              className="pt-4 flex flex-wrap items-center justify-center gap-2"
            >
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
                className="h-10 px-4 rounded-full bg-white hover:bg-[#F2E8DA] disabled:opacity-45 disabled:cursor-not-allowed border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] cursor-pointer"
              >
                صفحه قبل
              </button>

              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => goToPage(pageNum)}
                  className={`w-10 h-10 rounded-full text-xs font-bold border transition cursor-pointer ${
                    pageNum === currentPage
                      ? 'bg-[#2C1A11] text-white border-[#2C1A11]'
                      : 'bg-white hover:bg-[#F2E8DA] text-[#2C1A11] border-[#DFCFC0]'
                  }`}
                >
                  {toPersianDigits(pageNum)}
                </button>
              ))}

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => goToPage(currentPage + 1)}
                className="h-10 px-4 rounded-full bg-white hover:bg-[#F2E8DA] disabled:opacity-45 disabled:cursor-not-allowed border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] cursor-pointer"
              >
                صفحه بعد
              </button>
            </nav>
          )}
        </>
      )}
    </main>
  );
}
