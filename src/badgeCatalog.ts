// Stable catalog IDs keep an achievement earned even if its name/image changes.
import type { Product, Tone } from '../theme';
import { normalizePrice } from './pricing';
import { hasCompleteExpiry, isValidDate, taipeiToday, validateExpiry } from './productExpiry';

export const BADGE_GROUPS = [
  { id: 'inventory', name: '收藏記錄', tone: 'pink' },
  { id: 'category', name: '品類探索', tone: 'lilac' },
  { id: 'expiry', name: '效期管理', tone: 'melon' },
  { id: 'storage', name: '智慧收納', tone: 'yellow' },
  { id: 'community', name: '心得交流', tone: 'sky' },
] as const;
export type BadgeGroupId = typeof BADGE_GROUPS[number]['id'];
type Metric = 'products' | 'photos' | 'prices' | 'notes' | 'foundation' | 'lipstick' | 'blush' | 'eyeshadow' | 'skincare' | 'sunscreen' | 'categories' | 'defaultCoverage' | 'expiry' | 'opened' | 'finished' | 'customCategories' | 'zoned' | 'zones' | 'uses' | 'usedProducts' | 'useDays' | 'reviews' | 'reviewCategories' | 'posts' | 'likes';

type BadgeDefinition = {
  id: string; group: BadgeGroupId; name: string; desc: string; image: number;
  metric: Metric; target: number; tone: Tone;
};
export type BadgeItem = BadgeDefinition & { value: number; progress: number; isUnlocked: boolean };
const badge = (group: BadgeGroupId, id: string, name: string, desc: string, image: number, metric: Metric, target: number): BadgeDefinition => ({
  id: group + '.' + id, group, name, desc, image, metric, target,
  tone: BADGE_GROUPS.find(g => g.id === group)!.tone,
});
export const BADGE_CATALOG: readonly BadgeDefinition[] = [
  badge('inventory','first','初入美妝','收藏第 1 件商品',6965,'products',1),
  badge('inventory','five','小小化妝櫃','收藏 5 件商品',6966,'products',5),
  badge('inventory','ten','收藏日記','收藏 10 件商品',6970,'products',10),
  badge('inventory','twenty','美妝小天地','收藏 20 件商品',6989,'products',20),
  badge('inventory','thirty','美妝典藏家','收藏總數達 30 件',6990,'products',30),
  badge('inventory','photos','商品攝影師','為 3 件商品加入照片',6978,'photos',3),
  badge('inventory','prices','價格記錄員','記錄 5 件商品的價格',6972,'prices',5),
  badge('inventory','notes','細節記錄家','為 5 件商品填寫備註',6973,'notes',5),

  badge('category','foundation','底妝研究員','收藏 5 件粉底液',6987,'foundation',5),
  badge('category','lipstick','唇彩控','收藏 5 件口紅',6979,'lipstick',5),
  badge('category','blush','腮紅收藏家','收藏 5 件腮紅',6986,'blush',5),
  badge('category','eyeshadow','眼妝玩家','收藏 5 盤眼影',6999,'eyeshadow',5),
  badge('category','skincare','保養研究員','收藏 5 件保養品',7000,'skincare',5),
  badge('category','sunscreen','陽光守護者','收藏 3 件防曬',6969,'sunscreen',3),
  badge('category','three','多元探索者','記錄 3 種不同品類的商品',6981,'categories',3),
  badge('category','all','全品類圖鑑','記錄全部 6 種預設品類的商品',6998,'defaultCoverage',6),

  badge('expiry','first','時間守護者','完成 1 件商品的雙效期設定',6968,'expiry',1),
  badge('expiry','five','效期記錄員','完成 5 件商品的雙效期設定',6971,'expiry',5),
  badge('expiry','ten','效期管理達人','完成 10 件商品的雙效期設定',6984,'expiry',10),
  badge('expiry','opened','正式開封','記錄 1 件商品的實際開封日期',6980,'opened',1),
  badge('expiry','openedThree','開封紀錄家','記錄 3 件商品的實際開封日期',6991,'opened',3),
  badge('expiry','emptyOne','我的第一個空瓶','完成 1 件已空瓶商品紀錄',6967,'finished',1),
  badge('expiry','emptyThree','空瓶小達人','完成 3 件已空瓶商品紀錄',6976,'finished',3),
  badge('expiry','emptyFive','空瓶紀念冊','完成 5 件已空瓶商品紀錄',6995,'finished',5),

  badge('storage','organizer','整理達人','建立 3 個自訂商品分類',6977,'customCategories',3),
  badge('storage','zone','定位成功','為 1 件商品設定收納區',6985,'zoned',1),
  badge('storage','fiveZoned','分區小能手','為 5 件商品設定收納區',6983,'zoned',5),
  badge('storage','threeZones','井然有序','商品分布於 3 個不同收納區',6996,'zones',3),
  badge('storage','firstUse','智慧初體驗','記錄第 1 次商品拿取',7001,'uses',1),
  badge('storage','threeUsed','單品探索者','記錄 3 件不同商品的拿取',6982,'usedProducts',3),
  badge('storage','threeDays','使用紀錄員','累計 3 天有商品拿取紀錄',6994,'useDays',3),
  badge('storage','sevenDays','日常記錄家','累計 7 天有商品拿取紀錄',7003,'useDays',7),

  badge('community','firstReview','心得初筆','完成 1 筆個人評分心得',6975,'reviews',1),
  badge('community','fiveReviews','心得編輯','完成 5 筆個人評分心得',6992,'reviews',5),
  badge('community','tenReviews','美妝筆記家','完成 10 筆個人評分心得',7004,'reviews',10),
  badge('community','reviewCategories','多元心得家','完成 3 種不同品類的個人心得',6974,'reviewCategories',3),
  badge('community','firstPost','社群初體驗','發表 1 則社群評論',6997,'posts',1),
  badge('community','threePosts','美妝交流員','發表 3 則社群評論',6988,'posts',3),
  badge('community','firstLike','好文收藏','按讚 1 則社群評論',7002,'likes',1),
  badge('community','fiveLikes','靈感收藏家','按讚 5 則不同社群評論',6993,'likes',5),
];

type AppProduct = Product & { useCount?: number };
export type BadgeContext = {
  products: readonly AppProduct[];
  categories: readonly string[];
  defaultCategories: readonly string[];
  usageLogs: Record<string, string[]>;
  myPostIds: readonly string[];
  likedPostIds: readonly string[];
  today?: string;
};
const clean = (v: unknown) => typeof v === 'string' ? v.trim() : '';
const validId = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? String(v) : clean(v);
const distinctIds = (values: readonly unknown[]) => new Set(values.map(validId).filter(Boolean));
function normalizeBadgeZone(v: unknown): string {
  const s = clean(v).toUpperCase();
  if (/^[A-T]區?$/.test(s)) return String(s.charCodeAt(0) - 64);
  return /^(?:[1-9]|1[0-9]|20)區?$/.test(s) ? s.replace(/區$/, '') : '';
}

export function getBadgeProgress(context: BadgeContext): BadgeItem[] {
  const { products, categories, defaultCategories, usageLogs, myPostIds, likedPostIds } = context;
  const today = context.today ?? taipeiToday();
  const productCategories = new Set(products.map(p => clean(p.category)).filter(Boolean));
  const defaults = new Set(defaultCategories.map(clean).filter(Boolean));
  const zones = products.map(p => normalizeBadgeZone(p.zone)).filter(Boolean);
  const reviews = products.filter(p => Number.isInteger(Number(p.rating)) && Number(p.rating) >= 1 && Number(p.rating) <= 5 && !!clean(p.review));
  const used = distinctIds(products.filter(p => Number(p.useCount) > 0).map(p => p.id));
  let useDays = 0;
  let loggedUses = 0;
  Object.entries(usageLogs).forEach(([day, ids]) => {
    if (!isValidDate(day) || day > today || !Array.isArray(ids)) return;
    const dayIds = distinctIds(ids);
    if (dayIds.size === 0) return;
    useDays++;
    loggedUses += dayIds.size;
    dayIds.forEach(id => used.add(id));
  });
  const countCat = (name: string) => products.filter(p => clean(p.category) === name).length;
  const metrics: Record<Metric, number> = {
    products: products.length,
    photos: products.filter(p => !!clean(p.photo)).length,
    prices: products.filter(p => normalizePrice(p.price) !== null).length,
    notes: products.filter(p => !!clean(p.notes)).length,
    foundation: countCat('粉底液'), lipstick: countCat('口紅'), blush: countCat('腮紅'),
    eyeshadow: countCat('眼影盤'), skincare: countCat('保養品'), sunscreen: countCat('防曬'),
    categories: productCategories.size,
    defaultCoverage: [...defaults].filter(c => productCategories.has(c)).length,
    expiry: products.filter(p => hasCompleteExpiry(p) && !validateExpiry(p, today)).length,
    opened: products.filter(p => p.status !== 'unopened' && isValidDate(p.openedAt) && p.openedAt <= today).length,
    finished: products.filter(p => p.status === 'finished').length,
    customCategories: new Set(categories.map(clean).filter(c => c && c !== '全部' && !defaults.has(c))).size,
    zoned: zones.length,
    zones: new Set(zones).size,
    uses: Math.max(loggedUses, used.size),
    usedProducts: used.size,
    useDays,
    reviews: reviews.length,
    reviewCategories: new Set(reviews.map(p => clean(p.category)).filter(Boolean)).size,
    posts: distinctIds(myPostIds).size,
    likes: distinctIds(likedPostIds).size,
  };
  return BADGE_CATALOG.map(b => {
    const value = metrics[b.metric];
    return { ...b, value, isUnlocked: value >= b.target, progress: Math.min(100, Math.floor(value / b.target * 100)) };
  });
}

export function mergeBadgeUnlocks(...lists: readonly (readonly string[])[]): string[] {
  const known = new Set(lists.flat());
  return BADGE_CATALOG.filter(b => known.has(b.id)).map(b => b.id);
}
export function parseBadgeHistory(raw: string | null): string[] {
  if (raw === null) return [];
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data) || data.some(v => typeof v !== 'string')) throw new Error('Invalid badge history');
  return mergeBadgeUnlocks(data);
}
export const badgeHistoryKey = (scope: string) => 'NOVERDUE_BADGE_UNLOCKS_V1_' + scope;
export function applyBadgeHistory(badges: readonly BadgeItem[], history: readonly string[]): BadgeItem[] {
  const unlocked = new Set(history);
  return badges.map(b => unlocked.has(b.id) ? {...b, isUnlocked: true, progress: 100} : b);
}
