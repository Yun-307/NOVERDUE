// Chart-specific colors: distinguish categories from one another and from
// both warm and dark theme backgrounds. Do not reuse card-background colors.
const DEFAULT_COLORS: Record<string, string> = {
  '口紅': '#BD5272', // rose
  '粉底液': '#AD7839', // caramel
  '腮紅': '#C46946', // terracotta
  '眼影盤': '#8265AA', // violet
  '保養品': '#478976', // green
  '防曬': '#4B7DA5', // blue
};
const CUSTOM_COLORS = [
  '#6A7845', '#95645A', '#497F8B', '#9A627A',
  '#8B813F', '#84679E', '#A95D37', '#477C65',
  '#4E73A5', '#A36E88', '#967240', '#5F7C94',
];

export type CategoryStat = {
  name: string;
  count: number;
  pct: number;
  color: string;
};

export function getCategoryStats(products: readonly { category?: unknown }[]): CategoryStat[] {
  const counts = new Map<string, number>();
  for (const product of products) {
    const name = typeof product.category === 'string' ? product.category.trim() || '其他' : '其他';
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  // Default category colors remain fixed even if their ranking changes.
  // Custom colors are allocated by name rather than rank or input order.
  const customNames = [...counts.keys()].filter(name => !Object.prototype.hasOwnProperty.call(DEFAULT_COLORS, name)).sort();
  const customColorMap = new Map(customNames.map((name, index) => [
    name, CUSTOM_COLORS[index % CUSTOM_COLORS.length],
  ]));
  return [...counts.entries()]
    .map(([name, count]) => ({
      name,
      count,
      pct: Math.round(count / products.length * 1000) / 10,
      color: Object.prototype.hasOwnProperty.call(DEFAULT_COLORS, name) ? DEFAULT_COLORS[name] : customColorMap.get(name)!,
    }))
    .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
