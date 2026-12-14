import { toPersianDigits } from '../api/client';
import {
  countMentorsForField,
  countMentorsForSkill,
  EnrichedMentor,
  FIELD_BY_ID,
  FIELDS_TAXONOMY,
} from '../data/taxonomy';

export function TaxonomyExplorer({
  open,
  mentors,
  activeFieldId,
  selectedFields,
  selectedSkills,
  onSelectExplorerField,
  onToggleFieldFilter,
  onToggleSkillFilter,
  onClose,
}: {
  open: boolean;
  mentors: EnrichedMentor[];
  activeFieldId: string;
  selectedFields: string[];
  selectedSkills: string[];
  onSelectExplorerField: (fieldId: string) => void;
  onToggleFieldFilter: (fieldId: string) => void;
  onToggleSkillFilter: (skillId: string) => void;
  onClose: () => void;
}) {
  if (!open) return null;

  const activeField = FIELD_BY_ID[activeFieldId] ?? FIELDS_TAXONOMY[0];
  const isFieldSelected = selectedFields.includes(activeField.id);

  return (
    <div className="relative z-20 bg-[#FBF8F4] border border-[#DFCFC0] rounded-[20px] p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-4 shadow-xs">
      {/* Right Column in RTL: 8 Broad Engineering Fields */}
      <div className="md:col-span-5 space-y-1.5 border-b md:border-b-0 md:border-l border-[#DFCFC0]/80 pb-3 md:pb-0 md:pl-4">
        <div className="text-[11px] font-bold text-[#5E4131] px-2 pb-1">۱. انتخاب حوزه تخصصی</div>
        {FIELDS_TAXONOMY.map((field) => {
          const isCurrent = activeField.id === field.id;
          const isFiltered = selectedFields.includes(field.id);
          const count = countMentorsForField(mentors, field.id);

          return (
            <button
              key={field.id}
              type="button"
              onClick={() => onSelectExplorerField(field.id)}
              className={`w-full px-3 py-2 rounded-[14px] text-right flex items-center justify-between gap-2 transition-all cursor-pointer ${
                isCurrent
                  ? 'bg-white border border-[#2C1A11] text-[#2C1A11] font-bold shadow-2xs'
                  : 'bg-transparent hover:bg-white/80 border border-transparent text-[#5E4131] font-medium'
              }`}
            >
              <span className="text-xs truncate">{field.fa}</span>
              <span className="flex items-center gap-1.5 shrink-0">
                {isFiltered && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500" title="در فیلتر فعال است" />
                )}
                <span className="text-[10.5px] bg-[#EFE3D5]/80 text-[#2C1A11] px-2 py-0.5 rounded-full font-bold">
                  {toPersianDigits(count)}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Left Column in RTL: Granular Skills in Selected Field */}
      <div className="md:col-span-7 flex flex-col justify-between space-y-3">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DFCFC0]/70">
            <div>
              <div className="text-xs sm:text-sm font-extrabold text-[#2C1A11]">{activeField.fa}</div>
              <div className="text-[10.5px] text-[#5E4131]">
                {activeField.en} • برای ترکیب فیلتر، تخصص‌ها را انتخاب کنید
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleFieldFilter(activeField.id)}
              className={`h-8 px-3 rounded-full text-[11px] font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 shrink-0 ${
                isFieldSelected
                  ? 'bg-[#2C1A11] text-white'
                  : 'bg-white border border-[#DFCFC0] hover:border-[#2C1A11] text-[#2C1A11]'
              }`}
            >
              <span>{isFieldSelected ? 'حذف کل حوزه از فیلتر' : '+ افزودن کل حوزه به فیلتر'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {activeField.skills.map((skill) => {
              const selected = selectedSkills.includes(skill.id);
              const count = countMentorsForSkill(mentors, skill.id);
              return (
                <button
                  key={skill.id}
                  type="button"
                  onClick={() => onToggleSkillFilter(skill.id)}
                  className={`h-9 px-3 rounded-[12px] text-xs transition-all cursor-pointer inline-flex items-center gap-2 ${
                    selected
                      ? 'bg-[#F3F8FF] border-2 border-[#8EC5FF] text-[#2C1A11] font-bold shadow-2xs'
                      : 'bg-white border border-[#DFCFC0] hover:border-[#2C1A11] text-[#2C1A11] font-medium'
                  }`}
                >
                  {selected && (
                    <svg className="w-3.5 h-3.5 text-[#2C1A11]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                  <span>{skill.fa}</span>
                  <span className="text-[10px] text-[#5E4131] bg-[#F2E8DA]/70 px-1.5 py-0.5 rounded-full">
                    {toPersianDigits(count)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-[#DFCFC0]/60 flex items-center justify-between text-[11px] text-[#5E4131]">
          <span>امکان انتخاب هم‌زمان چندین تخصص از حوزه‌های مختلف وجود دارد</span>
          <button
            type="button"
            onClick={onClose}
            className="font-bold text-[#2C1A11] hover:underline cursor-pointer"
          >
            بستن فهرست
          </button>
        </div>
      </div>
    </div>
  );
}
