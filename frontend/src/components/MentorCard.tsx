import { Link } from 'react-router-dom';
import { formatJalaliDate, formatTehranTime, formatToman, getMonogram, toPersianDigits } from '../api/client';
import { findSkillByTagOrName, matchesSearchTerm } from '../data/taxonomy';

export interface MentorCatalogItem {
  mentorId: string;
  fullName: string;
  headline: string;
  expertiseTags: string[];
  baseSessionRate: number;
  currency: string;
  averageRating: number;
  totalReviewsCount: number;
  nextAvailableSlot: string | null;
}

export function MentorCard({
  mentor,
  isSelected,
  selectedSkills = [],
  activeQuery = '',
  onSelectForBookingCard,
  onToggleTag,
}: {
  mentor: MentorCatalogItem;
  isSelected?: boolean;
  selectedSkills?: string[];
  activeQuery?: string;
  onSelectForBookingCard?: (mentor: MentorCatalogItem) => void;
  onToggleTag?: (tag: string) => void;
}) {
  const q = activeQuery.trim();

  return (
    <article
      className={`liquid-glass-card-frame rounded-[28px] p-6 sm:p-7 flex flex-col justify-between space-y-5 transition-all hover:translate-y-[-2px] ${
        isSelected ? 'ring-2 ring-[#8EC5FF]' : ''
      }`}
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#F2E8DA] border border-[#DFCFC0] flex items-center justify-center font-bold text-sm text-[#2C1A11] shrink-0">
              {getMonogram(mentor.fullName)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-base sm:text-[17px] font-bold text-[#2C1A11] truncate">
                  {mentor.fullName}
                </h3>
                <span className="w-2.5 h-2.5 rounded-full bg-[#8EC5FF] shrink-0" title="منتور تاییدشده" />
              </div>
              <p className="text-xs text-[#5E4131] mt-0.5 line-clamp-2 leading-relaxed">{mentor.headline}</p>
            </div>
          </div>

          <div className="text-xs font-bold text-[#2C1A11] bg-white px-2.5 py-1 rounded-lg border border-[#DFCFC0] flex items-center gap-1 shadow-2xs shrink-0">
            <svg className="w-3.5 h-3.5 text-amber-500 fill-amber-400" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
            <span>{toPersianDigits(mentor.averageRating.toFixed(1))}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {mentor.expertiseTags.slice(0, 6).map((tag) => {
            const matchedSkill = findSkillByTagOrName(tag);
            const isTagActive =
              (matchedSkill && selectedSkills.includes(matchedSkill.id)) ||
              (q ? matchesSearchTerm(tag, q) : false);

            return onToggleTag ? (
              <button
                key={tag}
                type="button"
                onClick={() => onToggleTag(tag)}
                title={`فیلتر بر اساس ${tag}`}
                className={`px-2.5 py-1 rounded-[10px] text-[11px] transition-all cursor-pointer ${
                  isTagActive
                    ? 'bg-[#F3F8FF] border border-[#8EC5FF] font-bold text-[#2C1A11] shadow-2xs'
                    : 'bg-white border border-[#DFCFC0] hover:border-[#2C1A11] font-medium text-[#2C1A11]'
                }`}
              >
                {tag}
              </button>
            ) : (
              <span
                key={tag}
                className="px-2.5 py-1 rounded-[10px] bg-white border border-[#DFCFC0] text-[11px] font-medium text-[#2C1A11]"
              >
                {tag}
              </span>
            );
          })}
        </div>
      </div>

      <div className="space-y-3 pt-4 border-t border-[#DFCFC0]/70">
        <div className="flex items-center justify-between">
          <span className="text-xs text-[#5E4131]">تعرفه جلسه ۴۵ دقیقه‌ای:</span>
          <span className="text-base font-black text-[#2C1A11] farsi-nums">
            {formatToman(mentor.baseSessionRate, mentor.currency)}
          </span>
        </div>

        <div className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[14px] px-3 py-2 text-[11px] text-[#5E4131] flex items-center justify-between gap-2">
          <span>نزدیک‌ترین زمان آزاد:</span>
          <span className="font-bold text-[#2C1A11]">
            {mentor.nextAvailableSlot
              ? `${formatJalaliDate(mentor.nextAvailableSlot)} • ${formatTehranTime(mentor.nextAvailableSlot)}`
              : 'بدون زمان آزاد'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          {onSelectForBookingCard && (
            <button
              type="button"
              onClick={() => onSelectForBookingCard(mentor)}
              className="h-10 rounded-[14px] bg-[#8EC5FF] hover:bg-[#78B4F5] text-[#2C1A11] text-xs font-bold transition-all cursor-pointer shadow-2xs"
            >
              انتخاب در کارت رزرو
            </button>
          )}
          <Link
            to={`/mentors/${mentor.mentorId}`}
            className={`h-10 rounded-[14px] bg-[#2C1A11] hover:bg-[#432A1C] text-white text-xs font-bold flex items-center justify-center transition-all shadow-2xs ${
              onSelectForBookingCard ? '' : 'col-span-2'
            }`}
          >
            مشاهده زمان‌ها
          </Link>
        </div>
      </div>
    </article>
  );
}
