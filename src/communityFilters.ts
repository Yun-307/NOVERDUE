import type { CommunityPost } from '../theme';
import { normalizePrice, parsePriceInput } from './pricing';

export type CommunitySort = 'newest' | 'likesDesc' | 'likesAsc' | 'priceAsc' | 'priceDesc';
export type CommunityFilters = {
  category: string;
  persona: string;
  rating: number;
  minPrice: string;
  maxPrice: string;
  sort: CommunitySort;
};

export const emptyCommunityFilters = (): CommunityFilters => ({
  category: '全部', persona: '全部', rating: 0,
  minPrice: '', maxPrice: '', sort: 'newest',
});

export const communitySortOptions: { value: CommunitySort; label: string }[] = [
  { value: 'newest', label: '最新發佈' },
  { value: 'likesDesc', label: '按讚數最多' },
  { value: 'likesAsc', label: '按讚數最少' },
  { value: 'priceAsc', label: '價格由低到高' },
  { value: 'priceDesc', label: '價格由高到低' },
];

export function normalizePersona(persona?: string): string {
  return String(persona || '混肌').replace(/代表/g, '').replace(/混合肌/g, '混肌').trim();
}

export function priceRangeError(filters: CommunityFilters): string | null {
  const min = parsePriceInput(filters.minPrice);
  const max = parsePriceInput(filters.maxPrice);
  if (min === undefined || max === undefined) return '請輸入非負的有效價格（最多兩位小數）。';
  if (min !== null && max !== null && min > max) return '最高價格不可低於最低價格。';
  return null;
}

export function hasCommunityFilters(filters: CommunityFilters): boolean {
  return filters.category !== '全部' || filters.persona !== '全部' ||
    filters.rating !== 0 || !!filters.minPrice.trim() || !!filters.maxPrice.trim() ||
    filters.sort !== 'newest';
}

const time = (post: CommunityPost) => Date.parse(post.timestamp) || 0;
const likes = (post: CommunityPost) => Math.max(0, Number(post.likes) || 0);

export function filterCommunityPosts(
  posts: CommunityPost[], filters: CommunityFilters, search: string,
): CommunityPost[] {
  if (priceRangeError(filters)) return [];
  const min = parsePriceInput(filters.minPrice) ?? null;
  const max = parsePriceInput(filters.maxPrice) ?? null;
  const q = search.trim().toLowerCase();
  return posts.filter((p) => {
    const price = normalizePrice(p.price);
    const persona = normalizePersona(p.persona);
    return (
      (filters.category === '全部' || p.category === filters.category) &&
      (filters.persona === '全部' || persona === normalizePersona(filters.persona)) &&
      (filters.rating === 0 || Number(p.rating) === filters.rating) &&
      (min === null || (price !== null && price >= min)) &&
      (max === null || (price !== null && price <= max)) &&
      (!q || `${p.brand} ${p.name} ${p.category} ${p.anonName} ${persona} ${(p.tags || []).join(' ')} ${p.text}`.toLowerCase().includes(q))
    );
  }).sort((a, b) => {
    const newest = time(b) - time(a);
    if (filters.sort === 'likesDesc') return likes(b) - likes(a) || newest;
    if (filters.sort === 'likesAsc') return likes(a) - likes(b) || newest;
    if (filters.sort === 'priceAsc' || filters.sort === 'priceDesc') {
      const pa = normalizePrice(a.price);
      const pb = normalizePrice(b.price);
      if (pa === null && pb === null) return newest;
      if (pa === null) return 1;
      if (pb === null) return -1;
      return (filters.sort === 'priceAsc' ? pa - pb : pb - pa) || newest;
    }
    return newest;
  });
}
