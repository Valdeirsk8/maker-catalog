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
}

export const CATALOG_FEATURE = 'catalog';
export const CATALOG_METHODS = ['list', 'get', 'save', 'remove', 'productShareText', 'fullCatalogText'] as const satisfies readonly (keyof CatalogService)[];
