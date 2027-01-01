// Date-only expiry calculations, shared across product views and sync.
// The unsealed shelf date and PAO (months) are separate from the calculated
// effective deadline. Keep expiry as the effective date for older API clients.
export type ProductStatus = 'unopened' | 'using' | 'finished';
export type ProductExpiryFields = {
  status: ProductStatus;
  expiry?: string;
  effectiveExpiry?: string;
  unopenedExpiry?: string;
  paoMonths?: number | null;
  openedAt?: string;
  openedExpiry?: string;
};
export type ProductTab = 'all' | ProductStatus | 'expiring' | 'collections';

const DAY_MS = 86400000;
const pad2 = (n: number) => String(n).padStart(2, '0');

export function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (y < 1000 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

// Taiwan has a fixed UTC+8 offset; use calendar days, not elapsed hours.
export function taipeiToday(now = new Date()): string {
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function parsePaoMonths(value: unknown): number | null {
  const raw = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
  if (!/^\d+$/.test(raw)) return null;
  const months = Number(raw);
  return Number.isInteger(months) && months >= 1 && months <= 120 ? months : null;
}

export function addCalendarMonths(date: string, months: number): string {
  if (!isValidDate(date) || parsePaoMonths(months) === null) return '';
  const [y, m, d] = date.split('-').map(Number);
  const monthIndex = m - 1 + months;
  const nextYear = y + Math.floor(monthIndex / 12);
  const nextMonth = monthIndex % 12;
  if (nextYear > 9999) return '';
  const lastDay = new Date(Date.UTC(nextYear, nextMonth + 1, 0)).getUTCDate();
  return `${nextYear}-${pad2(nextMonth + 1)}-${pad2(Math.min(d, lastDay))}`;
}

export function getOpenedExpiry(product: ProductExpiryFields): string {
  // Unopened items do not have a running PAO clock.
  if (product.status === 'unopened') return '';
  const months = parsePaoMonths(product.paoMonths);
  return months !== null && isValidDate(product.openedAt)
    ? addCalendarMonths(product.openedAt, months)
    : '';
}

export function hasCompleteExpiry(product: ProductExpiryFields): boolean {
  if (!isValidDate(product.unopenedExpiry) || parsePaoMonths(product.paoMonths) === null) return false;
  if (product.status === 'unopened') return true;
  if (product.status === 'finished' && !product.openedAt) return true;
  return !!getOpenedExpiry(product);
}

export function calculateEffectiveExpiry(product: ProductExpiryFields): string {
  if (!hasCompleteExpiry(product)) return '';
  const unopened = product.unopenedExpiry!;
  const opened = getOpenedExpiry(product);
  return opened && opened < unopened ? opened : unopened;
}

export function getEffectiveExpiry(product: ProductExpiryFields): string {
  const calculated = calculateEffectiveExpiry(product);
  if (calculated) return calculated;
  // For old records, keep the date already used by their reminders. Do not
  // assume the original single expiry was a printed unopened date.
  if (isValidDate(product.effectiveExpiry)) return product.effectiveExpiry;
  if (isValidDate(product.expiry)) return product.expiry;
  return '';
}

export function withEffectiveExpiry<T extends ProductExpiryFields>(product: T): T {
  const calculated = calculateEffectiveExpiry(product);
  if (!calculated) return product; // preserve legacy records unchanged
  return {
    ...product,
    paoMonths: parsePaoMonths(product.paoMonths),
    openedAt: product.status === 'unopened' ? '' : product.openedAt || '',
    openedExpiry: getOpenedExpiry(product),
    effectiveExpiry: calculated,
    expiry: calculated, // compatibility with an API that only knows expiry
  };
}

export function validateExpiry(product: ProductExpiryFields, today = taipeiToday()): string | null {
  if (!isValidDate(product.unopenedExpiry)) return '請選擇未開封有效期限。';
  if (parsePaoMonths(product.paoMonths) === null) return '開封後可使用期限請填入 1～120 的整數月數。';
  const needsOpeningDate = product.status === 'using' || (product.status === 'finished' && !!product.openedAt);
  if (needsOpeningDate) {
    if (!isValidDate(product.openedAt)) return '請選擇實際開封日期。';
    if (product.openedAt > today) return '開封日期不可晚於今天。';
    if (!getOpenedExpiry(product)) return '開封後到期日超過可計算範圍，請檢查日期與月數。';
  }
  return null;
}

export function daysUntilDate(expiry: string, today = taipeiToday()): number {
  if (!isValidDate(expiry) || !isValidDate(today)) return 9999;
  const utcDay = (date: string) => {
    const [y, m, d] = date.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utcDay(expiry) - utcDay(today)) / DAY_MS);
}

export function getProductDaysLeft(product: ProductExpiryFields, today = taipeiToday()): number {
  return daysUntilDate(getEffectiveExpiry(product), today);
}

export function isProductExpiring(product: ProductExpiryFields, today = taipeiToday(), withinDays = 30): boolean {
  return product.status !== 'finished' && !!getEffectiveExpiry(product) && getProductDaysLeft(product, today) <= withinDays;
}

export function productStatusLabel(status: ProductStatus): string {
  return status === 'unopened' ? '未開封' : status === 'finished' ? '已空瓶' : '使用中';
}

// Shared by the home recommendation: zero is TODAY, never expired.
export function expiryReminderLabel(product: ProductExpiryFields, today = taipeiToday()): string {
  if (product.status === 'finished' || !getEffectiveExpiry(product)) return '';
  const days = getProductDaysLeft(product, today);
  return days < 0 ? '已過期，請留意' : days === 0 ? '今天到期' : `剩 ${days} 天到期`;
}
