import type { ProductCategory } from '../domain/ProductCategory';

export interface ProductDTO {
  id: string;
  name: string;
  category: ProductCategory;
  priceCents: number;
  image: string;
  description: string;
  internalNotes: string;
}

export interface SaveProductInput {
  /** Ausente para um novo produto. */
  id?: string | null;
  name: string;
  category: ProductCategory;
  priceCents: number;
  image: string;
  description: string;
  internalNotes: string;
}

export interface ProductCategoryDTO {
  id: string;
  name: string;
  /** Categoria padrão da instalação: não pode ser alterada nem excluída. */
  isDefault: boolean;
  /** Quantos produtos usam esta categoria. */
  productCount: number;
}

export interface CatalogFilter {
  search?: string;
  category?: ProductCategory | 'Todas';
}

/** Porta de entrada (driving port) da feature Catálogo. */
export interface CatalogService {
  list(filter?: CatalogFilter): ProductDTO[];
  get(id: string): ProductDTO | null;
  save(input: SaveProductInput): ProductDTO;
  remove(id: string): void;
  productShareText(id: string): string;
  fullCatalogText(): string;
  /** Cadastro de categorias: padrão primeiro, depois as da usuária. */
  categories(): ProductCategoryDTO[];
  addCategory(name: string): ProductCategoryDTO;
  /** Renomeia uma categoria da usuária e atualiza os produtos que a usam. */
  renameCategory(id: string, name: string): ProductCategoryDTO;
  /** Exclui uma categoria da usuária que nenhum produto usa. */
  removeCategory(id: string): void;
}

export const CATALOG_FEATURE = 'catalog';
export const CATALOG_METHODS = [
  'list',
  'get',
  'save',
  'remove',
  'productShareText',
  'fullCatalogText',
  'categories',
  'addCategory',
  'renameCategory',
  'removeCategory'
] as const satisfies readonly (keyof CatalogService)[];
