import { formatJalaliDate, formatRelativeDayLabel, formatTehranTime, formatToman, toPersianDigits } from '../api/client';

export interface PublicSlot {
  id: string;
  mentorId: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  status: 'OPEN' | 'HELD' | 'BOOKED' | 'CANCELLED';
  sessionRate: number;
  currency: string;
}

export function SlotGrid({
  slots,
  selectedSlotId,
  onSelect,
}: {
  slots: PublicSlot[];
  selectedSlotId: string | null;
  onSelect: (slot: PublicSlot) => void;
}) {
  if (slots.length === 0) {
    return (
      <div className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[18px] p-6 text-center text-xs sm:text-sm text-[#5E4131]">
        در حال حاضر زمان آزادی برای این منتور ثبت نشده است.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {slots.map((slot) => {
        const isSelected = slot.id === selectedSlotId;
        return (
          <button
            key={slot.id}
            type="button"
            onClick={() => onSelect(slot)}
            className={`min-h-[64px] px-3.5 py-2.5 rounded-[18px] flex items-center justify-between transition-all cursor-pointer text-right hover:scale-[1.01] ${
              isSelected
                ? 'bg-[#F3F8FF] border-2 border-[#8EC5FF] shadow-xs'
                : 'bg-white border border-[#DFCFC0] hover:border-[#8EC5FF] shadow-2xs'
            }`}
          >
            <div className="flex flex-col">
              <span className="text-xs sm:text-[13px] font-bold text-[#2C1A11]">
                {formatJalaliDate(slot.startTime)}
              </span>
              <span className="text-[11px] text-[#5E4131] mt-0.5">
                {formatRelativeDayLabel(slot.startTime)} • {toPersianDigits(slot.durationMinutes)} دقیقه •{' '}
                {formatToman(slot.sessionRate, slot.currency)}
              </span>
            </div>
            <span className="text-xs sm:text-[13px] font-extrabold text-[#2C1A11] bg-[#FBF8F4] px-2.5 py-1 rounded-lg border border-[#DFCFC0] shrink-0">
              {formatTehranTime(slot.startTime)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
