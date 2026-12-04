import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { DomainError } from '@shared/domain/DomainError';
import { assertCategoryNotInUse, assertUniqueCatalogCategory, CatalogCategory } from '../../domain/CatalogCategory';
import type { CatalogCategoryRepository } from '../../domain/CatalogCategoryRepository';
import type { Product } from '../../domain/Product';
import type { ProductRepository } from '../../domain/ProductRepository';
import type { ProductCategoryDTO } from '../CatalogService';

const toDTO = (c: CatalogCategory, products: readonly Product[]): ProductCategoryDTO => ({
  id: c.id,
  name: c.name,
  isDefault: c.isDefault,
  productCount: products.filter((p) => c.classifies(p)).length
});

/** Cadastro das categorias de produtos do catálogo. */
export class ManageCatalogCategories {
  constructor(
    private readonly categories: CatalogCategoryRepository,
    private readonly products: ProductRepository,
    private readonly ids: IdGenerator,
    private readonly uow: UnitOfWork
  ) {}

  list(): ProductCategoryDTO[] {
    const products = this.products.findAll();
    return this.categories.findAll().map((c) => toDTO(c, products));
  }

  add(name: string): ProductCategoryDTO {
    const category = CatalogCategory.create({ id: this.ids.next(), name });
    assertUniqueCatalogCategory(this.categories.findAll(), category);
    this.categories.save(category);
    return toDTO(category, []);
  }

  rename(id: string, name: string): ProductCategoryDTO {
    const current = this.find(id);
    const renamed = current.rename(name);
    assertUniqueCatalogCategory(this.categories.findAll(), renamed);
    this.uow.run(() => {
      this.categories.save(renamed);
      this.products.renameCategory(current.name, renamed.name);
    });
    return toDTO(renamed, this.products.findAll());
  }

  remove(id: string): void {
    const category = this.find(id);
    category.assertEditable();
    assertCategoryNotInUse(category, this.products.findAll());
    this.categories.delete(id);
  }

  private find(id: string): CatalogCategory {
    const category = this.categories.findById(id);
    if (!category) throw new DomainError('Categoria não encontrada.');
    return category;
  }
}
