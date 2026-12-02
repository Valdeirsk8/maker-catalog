export const PRODUCT_CATEGORIES = ['Chaveiros', 'Kits', 'Decoração', 'Utilidades'] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export function isProductCategory(value: unknown): value is ProductCategory {
  return PRODUCT_CATEGORIES.includes(value as ProductCategory);
}
