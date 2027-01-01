// Levels are the anonymous numerical snapshot taken at publication.
// Never turn an absent legacy level into Lv.1 or look up someone's identity.
export function normalizeCommunityLevel(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const raw = String(value).trim();
  if (!/^\d+$/.test(raw)) return null;
  const level = Number(raw);
  return Number.isSafeInteger(level) && level >= 1 ? level : null;
}

export function communityLevelSuffix(value: unknown): string {
  const level = normalizeCommunityLevel(value);
  return level === null ? '' : ` · Lv.${level}`;
}
