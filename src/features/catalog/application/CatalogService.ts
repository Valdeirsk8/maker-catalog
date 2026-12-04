import type { ProductCategory } from '../domain/ProductCategory';

export interface ProductDTO {
  id: string;
  name: string;
  category: ProductCategory;
  priceCents: number;
  image: string;
  description: string;
  internalNotes: string;
  /** Etiquetas (para quem ou quando), na ordem do cadastro. Nunca vão para a cliente. */
  tags: string[];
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
  /** Sem etiquetas quando ausente. A grafia que vale é resolvida aqui (a de outros produtos, a sugestão ou a digitada). */
  tags?: string[];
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
  /** Chaves das etiquetas (sem acento e sem maiúscula): basta o produto ter uma delas. */
  tags?: string[];
  /** Só os produtos sem etiqueta. Não combina com `tags`. */
  untaggedOnly?: boolean;
  /** "Até R$ 20" / "Até R$ 50": preço máximo em centavos (inclusive). Vazio = qualquer preço. */
  maxPriceCents?: number | null;
}

/** Uma etiqueta em uso no catálogo. */
export interface ProductTagDTO {
  name: string;
  /** Sem acento e sem maiúscula: identifica a etiqueta no filtro. */
  key: string;
  /** Quantos produtos do catálogo inteiro a usam. */
  productCount: number;
}

export interface ProductTagsDTO {
  /** Da mais usada para a menos usada (empate: ordem alfabética). */
  tags: ProductTagDTO[];
  /** Quantos produtos não têm etiqueta. */
  untaggedCount: number;
}

export interface BulkTagInput {
  productIds: string[];
  /** Etiquetas a pôr (a grafia que vale é resolvida aqui). */
  add: string[];
  /** Chaves das etiquetas a tirar. Primeiro se tira, depois se põe. */
  remove: string[];
}

export interface BulkTagResultDTO {
  /** Produtos atualizados. */
  updated: number;
  /** Produtos que ficariam com mais de 8 etiquetas e não foram alterados. */
  skipped: number;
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
  /** Etiquetas em uso, com a contagem, e quantos produtos estão sem etiqueta. */
  tags(): ProductTagsDTO;
  /** Renomeia em todos os produtos. Para um nome que já existe, junta as duas. */
  renameTag(key: string, name: string): ProductTagDTO;
  /** Tira a etiqueta de todos os produtos. Devolve quantos foram alterados. */
  removeTag(key: string): number;
  /** Etiquetar em lote (modo seleção). */
  bulkTag(input: BulkTagInput): BulkTagResultDTO;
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
  'removeCategory',
  'tags',
  'renameTag',
  'removeTag',
  'bulkTag'
] as const satisfies readonly (keyof CatalogService)[];
