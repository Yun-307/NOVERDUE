import type { ProductStatus } from './productExpiry';

export type Product = {
  id: string; brand: string; name: string; category: string; tone: string;
  zone: string; expiry: string; photo: string; notes: string;
  status: ProductStatus; collections: string[];
  unopenedExpiry?: string; paoMonths?: number | null; openedAt?: string;
  openedExpiry?: string; effectiveExpiry?: string;
  price?: number | null;
  rating?: number; review?: string; createdAt: string;
};
export type AppData = { products: Product[]; collections: string[] };
