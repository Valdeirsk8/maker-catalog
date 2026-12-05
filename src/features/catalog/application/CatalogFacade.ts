import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import type { AtelierProfileRepository } from '@features/atelier/domain/AtelierProfileRepository';
import type { CatalogCategoryRepository } from '../domain/CatalogCategoryRepository';
import type { ProductRepository } from '../domain/ProductRepository';
import type {
  BulkTagInput,
  BulkTagResultDTO,
  CatalogFilter,
  CatalogService,
  ProductCategoryDTO,
  ProductDTO,
  ProductTagDTO,
  ProductTagsDTO,
  SaveProductInput
} from './CatalogService';
import { toProductDTO } from './productMapper';
import { BuildFullCatalogText, BuildProductShareText } from './use-cases/BuildCatalogTexts';
import { DeleteProduct } from './use-cases/DeleteProduct';
import { ListProducts } from './use-cases/ListProducts';
import { ManageCatalogCategories } from './use-cases/ManageCatalogCategories';
import { ManageProductTags } from './use-cases/ManageProductTags';
import { SaveProduct } from './use-cases/SaveProduct';

/** Implementação da porta de entrada: orquestra os casos de uso do catálogo. */
export class CatalogFacade implements CatalogService {
  private readonly listProducts: ListProducts;
  private readonly saveProduct: SaveProduct;
  private readonly deleteProduct: DeleteProduct;
  private readonly productText: BuildProductShareText;
  private readonly catalogText: BuildFullCatalogText;
  private readonly manageCategories: ManageCatalogCategories;
  private readonly manageTags: ManageProductTags;

  constructor(
    private readonly products: ProductRepository,
    categories: CatalogCategoryRepository,
    ids: IdGenerator,
    uow: UnitOfWork,
    atelier: AtelierProfileRepository
  ) {
    this.listProducts = new ListProducts(products);
    this.saveProduct = new SaveProduct(products, categories, ids);
    this.deleteProduct = new DeleteProduct(products);
    this.productText = new BuildProductShareText(products, atelier);
    this.catalogText = new BuildFullCatalogText(products, categories, atelier);
    this.manageCategories = new ManageCatalogCategories(categories, products, ids, uow);
    this.manageTags = new ManageProductTags(products, uow);
  }

  list(filter?: CatalogFilter): ProductDTO[] {
    return this.listProducts.execute(filter);
  }

  get(id: string): ProductDTO | null {
    const product = this.products.findById(id);
    return product ? toProductDTO(product) : null;
  }

  save(input: SaveProductInput): ProductDTO {
    return this.saveProduct.execute(input);
  }

  remove(id: string): void {
    this.deleteProduct.execute(id);
  }

  productShareText(id: string): string {
    return this.productText.execute(id);
  }

  fullCatalogText(): string {
    return this.catalogText.execute();
  }

  categories(): ProductCategoryDTO[] {
    return this.manageCategories.list();
  }

  addCategory(name: string): ProductCategoryDTO {
    return this.manageCategories.add(name);
  }

  renameCategory(id: string, name: string): ProductCategoryDTO {
    return this.manageCategories.rename(id, name);
  }

  removeCategory(id: string): void {
    this.manageCategories.remove(id);
  }

  tags(): ProductTagsDTO {
    return this.manageTags.list();
  }

  renameTag(key: string, name: string): ProductTagDTO {
    return this.manageTags.rename(key, name);
  }

  removeTag(key: string): number {
    return this.manageTags.remove(key);
  }

  bulkTag(input: BulkTagInput): BulkTagResultDTO {
    return this.manageTags.bulkTag(input);
  }
}
