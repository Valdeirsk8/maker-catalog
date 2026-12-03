import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { DomainError } from '@shared/domain/DomainError';
import { assertUniqueCategory, CashCategory } from '../../domain/CashCategory';
import type { CashCategoryRepository } from '../../domain/CashCategoryRepository';
import type { CashTransactionRepository } from '../../domain/CashTransactionRepository';
import type { AddCategoryInput, CashCategoryDTO } from '../CashFlowService';
import { toCategoryDTO } from '../categoryMapper';

/** Cadastro das categorias financeiras (entrada e saída). */
export class ManageCashCategories {
  constructor(
    private readonly categories: CashCategoryRepository,
    private readonly transactions: CashTransactionRepository,
    private readonly ids: IdGenerator,
    private readonly uow: UnitOfWork
  ) {}

  list(): CashCategoryDTO[] {
    const transactions = this.transactions.findAll();
    return this.categories.findAll().map((c) => toCategoryDTO(c, transactions));
  }

  add(input: AddCategoryInput): CashCategoryDTO {
    const category = CashCategory.create({ id: this.ids.next(), type: input.type, name: input.name });
    assertUniqueCategory(this.categories.findAll(), category);
    this.categories.save(category);
    return toCategoryDTO(category, []);
  }

  rename(id: string, name: string): CashCategoryDTO {
    const current = this.find(id);
    const renamed = current.rename(name);
    assertUniqueCategory(this.categories.findAll(), renamed);
    this.uow.run(() => {
      this.categories.save(renamed);
      this.transactions.renameCategory(current.type, current.name, renamed.name);
    });
    return toCategoryDTO(renamed, this.transactions.findAll());
  }

  remove(id: string): void {
    this.find(id).assertEditable();
    this.categories.delete(id);
  }

  private find(id: string): CashCategory {
    const category = this.categories.findById(id);
    if (!category) throw new DomainError('Categoria não encontrada.');
    return category;
  }
}
