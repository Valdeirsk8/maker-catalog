import type { IdGenerator } from '@shared/application/IdGenerator';
import type { ProductRepository } from '../domain/ProductRepository';
import type { CatalogFilter, CatalogService, ProductDTO, SaveProductInput } from './CatalogService';
import { toProductDTO } from './productMapper';
import { BuildFullCatalogText, BuildProductShareText } from './use-cases/BuildCatalogTexts';
import { DeleteProduct } from './use-cases/DeleteProduct';
import { ListProducts } from './use-cases/ListProducts';
import { SaveProduct } from './use-cases/SaveProduct';

/** Implementação da porta de entrada: orquestra os casos de uso do catálogo. */
export class CatalogFacade implements CatalogService {
  private readonly listProducts: ListProducts;
  private readonly saveProduct: SaveProduct;
  private readonly deleteProduct: DeleteProduct;
  private readonly productText: BuildProductShareText;
  private readonly catalogText: BuildFullCatalogText;

  constructor(private readonly products: ProductRepository, ids: IdGenerator) {
    this.listProducts = new ListProducts(products);
    this.saveProduct = new SaveProduct(products, ids);
    this.deleteProduct = new DeleteProduct(products);
    this.productText = new BuildProductShareText(products);
    this.catalogText = new BuildFullCatalogText(products);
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
}
