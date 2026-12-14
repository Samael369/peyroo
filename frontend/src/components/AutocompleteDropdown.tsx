import React from 'react';
import { toPersianDigits } from '../api/client';
import { AutocompleteOption, AutocompleteResult } from '../data/taxonomy';

function HighlightText({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(trimmed.toLowerCase());
  if (idx === -1) return <>{text}</>;

  return (
    <>
      {text.slice(0, idx)}
      <mark className="search-match-mark">{text.slice(idx, idx + trimmed.length)}</mark>
      {text.slice(idx + trimmed.length)}
    </>
  );
}

export function AutocompleteDropdown({
  open,
  result,
  query,
  activeIdx,
  onSelect,
  onBrowseAllFields,
}: {
  open: boolean;
  result: AutocompleteResult;
  query: string;
  activeIdx: number;
  onSelect: (option: AutocompleteOption) => void;
  onBrowseAllFields?: () => void;
}) {
  if (!open) return null;

  const { isEmptyQuery, fields, skills, mentors, flatOptions } = result;

  if (flatOptions.length === 0) {
    return (
      <div
        role="listbox"
        className="absolute top-full mt-2 inset-x-0 z-40 bg-white border border-[#DFCFC0] rounded-[22px] shadow-2xl overflow-hidden text-right"
      >
        <div className="p-4 text-center space-y-2">
          <div className="text-xs font-bold text-[#2C1A11]">
            پیشنهاد مستقیمی برای «{query.trim()}» یافت نشد
          </div>
          <p className="text-[11px] text-[#5E4131]">
            می‌توانید کلید Enter را بزنید تا جستجوی متنی اجرا شود یا همه ۸ حوزه تخصصی را مرور کنید.
          </p>
        </div>
      </div>
    );
  }

  let runningIndex = 0;

  const renderSection = (
    title: string,
    options: AutocompleteOption[],
    renderBadge: (opt: AutocompleteOption) => React.ReactNode,
  ) => {
    if (options.length === 0) return null;
    return (
      <div className="py-1.5">
        <div className="px-3.5 py-1 text-[10.5px] font-bold text-[#5E4131]">{title}</div>
        {options.map((opt) => {
          const idx = runningIndex++;
          const isActive = idx === activeIdx;
          return (
            <button
              key={`${opt.kind}-${opt.id}`}
              type="button"
              role="option"
              aria-selected={isActive}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(opt);
              }}
              className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-right transition-colors cursor-pointer ${
                isActive ? 'search-option-active' : 'hover:bg-[#FBF8F4]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {renderBadge(opt)}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#2C1A11] truncate">
                    <HighlightText text={opt.label} query={query} />
                  </div>
                  {opt.subLabel && (
                    <div className="text-[10.5px] text-[#5E4131] truncate">{opt.subLabel}</div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {opt.isSelected && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    انتخاب‌شده
                  </span>
                )}
                <span className="text-[11px] font-semibold text-[#5E4131] bg-[#F2E8DA]/70 px-2 py-0.5 rounded-full">
                  {toPersianDigits(opt.countText)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div
      role="listbox"
      aria-label="پیشنهادهای حوزه و تخصص"
      className="absolute top-full mt-2 inset-x-0 z-40 bg-white border border-[#DFCFC0] rounded-[22px] shadow-2xl overflow-hidden text-right"
    >
      <div className="max-h-[340px] overflow-y-auto divide-y divide-[#DFCFC0]/50">
        {renderSection(
          isEmptyQuery ? 'حوزه‌های تخصصی پرتقاضا' : 'حوزه‌های تخصصی',
          fields,
          () => (
            <span className="w-7 h-7 rounded-lg bg-[#2C1A11] text-[#F2E8DA] flex items-center justify-center shrink-0">
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect width="7" height="7" x="3" y="3" rx="1" />
                <rect width="7" height="7" x="14" y="3" rx="1" />
                <rect width="7" height="7" x="14" y="14" rx="1" />
                <rect width="7" height="7" x="3" y="14" rx="1" />
              </svg>
            </span>
          ),
        )}

        {renderSection(
          isEmptyQuery ? 'تخصص‌ها و ابزارهای محبوب' : 'تخصص‌ها و ابزارها',
          skills,
          () => (
            <span className="w-7 h-7 rounded-lg bg-[#F3F8FF] border border-[#8EC5FF] text-[#2C1A11] flex items-center justify-center shrink-0 text-[11px] font-black">
              #
            </span>
          ),
        )}

        {renderSection('منتورها', mentors, (opt) => (
          <span className="w-7 h-7 rounded-full bg-[#EFE3D5] text-[#2C1A11] flex items-center justify-center shrink-0 text-[11px] font-bold">
            {opt.label.slice(0, 2)}
          </span>
        ))}
      </div>

      {onBrowseAllFields && (
        <div className="px-3.5 py-2 bg-[#FBF8F4] border-t border-[#DFCFC0]/70 flex items-center justify-between text-[11px] text-[#5E4131]">
          <span>انتخاب چندتخصصی برای فیلتر دقیق‌تر</span>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onBrowseAllFields();
            }}
            className="font-bold text-[#2C1A11] hover:underline cursor-pointer"
          >
            مرور همه ۸ حوزه
          </button>
        </div>
      )}
    </div>
  );
}
