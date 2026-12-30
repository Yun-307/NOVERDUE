// 價格以新台幣數字保存。null 表示未提供，0 是有效價格。
export function parsePriceInput(input: string): number | null | undefined {
  const text = input.trim();
  if (!text) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return undefined;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 && Number.isSafeInteger(Math.round(value * 100))
    ? value
    : undefined;
}

export function normalizePrice(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  return parsePriceInput(String(value)) ?? null;
}

export function formatPrice(value: unknown): string {
  const price = normalizePrice(value);
  return price === null
    ? '未提供價格'
    : `NT$ ${price.toLocaleString('zh-TW', { maximumFractionDigits: 2 })}`;
}
