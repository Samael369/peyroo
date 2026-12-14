export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly field: string | null;

  constructor(status: number, code: string, message: string, field: string | null = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'PeyrooApp');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.success) {
    const err = payload?.error;
    throw new ApiError(
      res.status,
      err?.code ?? 'REQUEST_FAILED',
      err?.message ?? 'خطایی در ارتباط با سرور رخ داد.',
      err?.field ?? null,
    );
  }

  return payload.data as T;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function formatToman(amount: number, currency = 'IRR'): string {
  const num = Math.max(0, Number(amount) || 0);
  const formatted = new Intl.NumberFormat('fa-IR').format(num);
  return `${formatted} ${currency === 'IRR' ? 'تومان' : currency}`;
}

export function formatCurrency(amount: number, currency = 'IRR'): string {
  return formatToman(amount, currency);
}

export function formatJalaliDate(iso: string, includeYear = false): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(includeYear ? { year: 'numeric' } : {}),
    timeZone: 'Asia/Tehran',
  }).format(d);
}

export function formatTehranTime(iso: string): string {
  return new Intl.DateTimeFormat('fa-IR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Tehran',
  }).format(new Date(iso));
}

export function formatRelativeDayLabel(iso: string): string {
  const target = new Date(iso);
  const now = new Date();
  const msPerDay = 24 * 60 * 60 * 1000;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const diffDays = Math.round((startOfTarget - startOfToday) / msPerDay);
  if (diffDays === 0) return 'امروز';
  if (diffDays === 1) return 'فردا';
  if (diffDays === 2) return 'پس‌فردا';
  if (diffDays > 2) return `${toPersianDigits(diffDays)} روز دیگر`;
  return 'گذشته';
}

export function formatPersianDateTime(iso: string): string {
  return `${formatJalaliDate(iso, true)}، ساعت ${formatTehranTime(iso)}`;
}

export function getMonogram(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'پ‌ر';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}\u200c${parts[parts.length - 1][0]}`;
}

export function sanitizeAmountInput(raw: string): string {
  const asciiDigits = raw
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/\D/g, '');
  if (!asciiDigits) return '';
  return asciiDigits.replace(/^0+(?=\d)/, '');
}
