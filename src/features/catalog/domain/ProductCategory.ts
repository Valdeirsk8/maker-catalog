/** Nome da categoria gravado no produto. */
export type ProductCategory = string;

export interface DefaultProductCategory {
  id: string;
  name: string;
}

/**
 * Categorias padrão, que vêm na instalação e não podem ser alteradas nem
 * excluídas. A migração 4 do banco grava esta mesma lista; se ela mudar,
 * crie uma nova migração.
 */
export const DEFAULT_PRODUCT_CATEGORIES: readonly DefaultProductCategory[] = [
  { id: 'pcat_chaveiros', name: 'Chaveiros' },
  { id: 'pcat_kits', name: 'Kits' },
  { id: 'pcat_decoracao', name: 'Decoração' },
  { id: 'pcat_utilidades', name: 'Utilidades' }
];
