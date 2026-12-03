import type { IdGenerator } from '@shared/application/IdGenerator';
import { assertDomain, DomainError } from '@shared/domain/DomainError';
import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import type { CashCategoryRepository } from '../../domain/CashCategoryRepository';
import { CashTransaction } from '../../domain/CashTransaction';
import type { CashTransactionRepository } from '../../domain/CashTransactionRepository';
import type { AddTransactionInput, CashTransactionDTO } from '../CashFlowService';
import { toTransactionDTO } from '../transactionMapper';

export class AddCashTransaction {
  constructor(
    private readonly transactions: CashTransactionRepository,
    private readonly categories: CashCategoryRepository,
    private readonly ids: IdGenerator
  ) {}

  execute(input: AddTransactionInput): CashTransactionDTO {
    if (!LocalDate.isValid(input.date)) throw new DomainError('Informe uma data válida.');
    const transaction = CashTransaction.create({
      id: this.ids.next(),
      type: input.type,
      category: input.category,
      description: input.description,
      amount: Money.fromCents(Number(input.amountCents)),
      date: LocalDate.parse(input.date)
    });
    assertDomain(
      this.categories.findAll().some((c) => c.classifies(transaction)),
      'Categoria não encontrada. Escolha uma categoria da lista.'
    );
    this.transactions.save(transaction);
    return toTransactionDTO(transaction);
  }
}
