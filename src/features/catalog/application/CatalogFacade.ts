import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import type { CatalogCategoryRepository } from '../domain/CatalogCategoryRepository';
import type { ProductRepository } from '../domain/ProductRepository';
import type { CatalogFilter, CatalogService, ProductCategoryDTO, ProductDTO, SaveProductInput } from './CatalogService';
import { toProductDTO } from './productMapper';
import { BuildFullCatalogText, BuildProductShareText } from './use-cases/BuildCatalogTexts';
import { DeleteProduct } from './use-cases/DeleteProduct';
import { ListProducts } from './use-cases/ListProducts';
import { ManageCatalogCategories } from './use-cases/ManageCatalogCategories';
import { SaveProduct } from './use-cases/SaveProduct';

/** Implementação da porta de entrada: orquestra os casos de uso do catálogo. */
export class CatalogFacade implements CatalogService {
  private readonly listProducts: ListProducts;
  private readonly saveProduct: SaveProduct;
  private readonly deleteProduct: DeleteProduct;
  private readonly productText: BuildProductShareText;
  private readonly catalogText: BuildFullCatalogText;
  private readonly manageCategories: ManageCatalogCategories;

  constructor(
    private readonly products: ProductRepository,
    categories: CatalogCategoryRepository,
    ids: IdGenerator,
    uow: UnitOfWork
  ) {
    this.listProducts = new ListProducts(products);
    this.saveProduct = new SaveProduct(products, categories, ids);
    this.deleteProduct = new DeleteProduct(products);
    this.productText = new BuildProductShareText(products);
    this.catalogText = new BuildFullCatalogText(products, categories);
    this.manageCategories = new ManageCatalogCategories(categories, products, ids, uow);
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
}
