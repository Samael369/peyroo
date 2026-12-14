export function SkeletonBlock({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse bg-[#E9DDD0]/80 rounded-[14px] ${className}`} />;
}

export function BookingCardSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <SkeletonBlock className="w-14 h-14 rounded-2xl shrink-0" />
          <div className="space-y-2 flex-1">
            <SkeletonBlock className="h-5 w-36 rounded-lg" />
            <SkeletonBlock className="h-3.5 w-48 rounded-lg" />
          </div>
        </div>
        <SkeletonBlock className="h-7 w-14 rounded-xl shrink-0" />
      </div>

      <div className="space-y-2">
        <SkeletonBlock className="h-3.5 w-40 rounded-lg" />
        <div className="grid grid-cols-2 gap-2.5">
          <SkeletonBlock className="h-14 rounded-[16px]" />
          <SkeletonBlock className="h-14 rounded-[16px]" />
          <SkeletonBlock className="h-14 rounded-[16px]" />
          <SkeletonBlock className="h-14 rounded-[16px]" />
        </div>
      </div>

      <div className="pt-3 border-t border-[#DFCFC0]/70 space-y-2.5">
        <div className="flex items-center justify-between">
          <SkeletonBlock className="h-4 w-28 rounded-lg" />
          <SkeletonBlock className="h-6 w-32 rounded-lg" />
        </div>
        <SkeletonBlock className="h-3 w-52 rounded-lg" />
        <SkeletonBlock className="h-12 w-full rounded-[16px] mt-1" />
      </div>
    </div>
  );
}

export function MentorCardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div aria-hidden="true" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="liquid-glass-card-frame rounded-[28px] p-6 sm:p-7 flex flex-col justify-between space-y-5"
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 flex-1">
                <SkeletonBlock className="w-12 h-12 rounded-2xl shrink-0" />
                <div className="space-y-2 flex-1">
                  <SkeletonBlock className="h-4 w-28 rounded-lg" />
                  <SkeletonBlock className="h-3 w-40 rounded-lg" />
                </div>
              </div>
              <SkeletonBlock className="h-7 w-12 rounded-lg shrink-0" />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <SkeletonBlock className="h-6 w-16 rounded-[10px]" />
              <SkeletonBlock className="h-6 w-20 rounded-[10px]" />
              <SkeletonBlock className="h-6 w-14 rounded-[10px]" />
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-[#DFCFC0]/70">
            <div className="flex items-center justify-between">
              <SkeletonBlock className="h-3.5 w-28 rounded-lg" />
              <SkeletonBlock className="h-4 w-24 rounded-lg" />
            </div>
            <SkeletonBlock className="h-9 w-full rounded-[14px]" />
            <div className="grid grid-cols-2 gap-2">
              <SkeletonBlock className="h-10 rounded-[14px]" />
              <SkeletonBlock className="h-10 rounded-[14px]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function MentorListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      className="liquid-glass-card-frame rounded-[24px] overflow-hidden divide-y divide-[#DFCFC0]/70"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5"
        >
          <div className="flex items-start gap-3.5 sm:gap-4 flex-1">
            <SkeletonBlock className="w-12 h-12 rounded-2xl shrink-0" />
            <div className="space-y-2.5 flex-1">
              <div className="flex items-center gap-2">
                <SkeletonBlock className="h-4 w-32 rounded-lg" />
                <SkeletonBlock className="h-5 w-14 rounded-lg" />
              </div>
              <SkeletonBlock className="h-3.5 w-64 max-w-full rounded-lg" />
              <div className="flex flex-wrap gap-1.5">
                <SkeletonBlock className="h-6 w-16 rounded-[10px]" />
                <SkeletonBlock className="h-6 w-20 rounded-[10px]" />
                <SkeletonBlock className="h-6 w-14 rounded-[10px]" />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-4 sm:gap-6 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#DFCFC0]/60 shrink-0">
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3 w-20 rounded-lg" />
              <SkeletonBlock className="h-4 w-28 rounded-lg" />
            </div>
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3 w-16 rounded-lg" />
              <SkeletonBlock className="h-4 w-24 rounded-lg" />
            </div>
            <SkeletonBlock className="h-10 w-28 rounded-[14px]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MentorDetailSkeleton() {
  return (
    <main aria-hidden="true" className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-6">
      <SkeletonBlock className="h-4 w-44 rounded-lg" />

      <section className="liquid-glass-card-frame rounded-[28px] p-6 sm:p-8 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
          <div className="flex items-start gap-4 flex-1">
            <SkeletonBlock className="w-16 h-16 rounded-2xl shrink-0" />
            <div className="space-y-2.5 flex-1">
              <SkeletonBlock className="h-7 w-48 rounded-lg" />
              <SkeletonBlock className="h-4 w-64 max-w-full rounded-lg" />
              <div className="flex gap-2 pt-1">
                <SkeletonBlock className="h-7 w-20 rounded-full" />
                <SkeletonBlock className="h-7 w-24 rounded-full" />
                <SkeletonBlock className="h-7 w-16 rounded-full" />
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <SkeletonBlock className="h-3.5 w-24 rounded-lg" />
            <SkeletonBlock className="h-7 w-32 rounded-lg" />
            <SkeletonBlock className="h-3.5 w-28 rounded-lg" />
          </div>
        </div>

        <div className="pt-4 border-t border-[#DFCFC0]/70 space-y-2">
          <SkeletonBlock className="h-4 w-28 rounded-lg" />
          <SkeletonBlock className="h-3.5 w-full rounded-lg" />
          <SkeletonBlock className="h-3.5 w-5/6 rounded-lg" />
        </div>
      </section>

      <section className="liquid-glass-card-frame rounded-[28px] p-6 sm:p-8 space-y-5">
        <div className="space-y-2">
          <SkeletonBlock className="h-5 w-40 rounded-lg" />
          <SkeletonBlock className="h-3.5 w-60 rounded-lg" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <SkeletonBlock className="h-20 rounded-[18px]" />
          <SkeletonBlock className="h-20 rounded-[18px]" />
          <SkeletonBlock className="h-20 rounded-[18px]" />
        </div>
      </section>
    </main>
  );
}

export function DashboardSkeleton() {
  return (
    <main aria-hidden="true" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-20 py-8 md:py-10 space-y-6">
      <section className="liquid-glass-card rounded-[28px] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-2.5 flex-1">
          <SkeletonBlock className="h-6 w-48 rounded-full" />
          <SkeletonBlock className="h-8 w-56 rounded-lg" />
          <SkeletonBlock className="h-4 w-72 max-w-full rounded-lg" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SkeletonBlock className="h-16 w-28 rounded-[18px]" />
          <SkeletonBlock className="h-16 w-28 rounded-[18px]" />
          <SkeletonBlock className="h-11 w-36 rounded-[16px]" />
        </div>
      </section>

      <section className="liquid-glass-card rounded-[28px] p-6 sm:p-8 space-y-4">
        <SkeletonBlock className="h-6 w-44 rounded-lg" />
        <div className="space-y-3">
          <SkeletonBlock className="h-24 w-full rounded-[20px]" />
          <SkeletonBlock className="h-24 w-full rounded-[20px]" />
          <SkeletonBlock className="h-24 w-full rounded-[20px]" />
        </div>
      </section>
    </main>
  );
}

export function AdminApplicationsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div aria-hidden="true" className="space-y-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="liquid-glass-card rounded-[28px] p-6 space-y-5 border border-white/80"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DFCFC0]/70 pb-4">
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2">
                <SkeletonBlock className="h-5 w-36 rounded-lg" />
                <SkeletonBlock className="h-5 w-28 rounded-full" />
                <SkeletonBlock className="h-5 w-24 rounded-lg" />
              </div>
              <SkeletonBlock className="h-4 w-56 rounded-lg" />
            </div>
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3.5 w-28 rounded-lg" />
              <SkeletonBlock className="h-4 w-36 rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <SkeletonBlock className="h-14 rounded-[16px]" />
            <SkeletonBlock className="h-14 rounded-[16px]" />
            <SkeletonBlock className="h-14 rounded-[16px]" />
            <SkeletonBlock className="h-14 rounded-[16px]" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <SkeletonBlock className="lg:col-span-7 h-28 rounded-[18px]" />
            <SkeletonBlock className="lg:col-span-5 h-28 rounded-[18px]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminUsersSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      className="liquid-glass-card rounded-[24px] overflow-hidden divide-y divide-[#DFCFC0]/70"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-5 py-4 sm:px-6"
        >
          <div className="flex items-center gap-3.5 flex-1">
            <SkeletonBlock className="w-11 h-11 rounded-2xl shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2">
                <SkeletonBlock className="h-4 w-32 rounded-lg" />
                <SkeletonBlock className="h-5 w-14 rounded-full" />
              </div>
              <SkeletonBlock className="h-3.5 w-48 rounded-lg" />
            </div>
          </div>
          <SkeletonBlock className="h-9 w-36 rounded-full" />
        </div>
      ))}
    </div>
  );
}
