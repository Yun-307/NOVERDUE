export type Product = {
  id: string; brand: string; name: string; category: string; tone: string;
  zone: string; expiry: string; photo: string; notes: string;
  status: 'using' | 'finished'; collections: string[];
  price?: number | null;
  rating?: number; review?: string; createdAt: string;
};
export type AppData = { products: Product[]; collections: string[] };
