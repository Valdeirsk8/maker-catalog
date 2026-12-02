import { assertDomain } from '@shared/domain/DomainError';
import type { LocalDate } from '@shared/domain/LocalDate';
import type { Money } from '@shared/domain/Money';
import { isTransactionType, type TransactionType } from './TransactionCategory';

export interface CashTransactionProps {
  id: string;
  type: TransactionType;
  category: string;
  description: string;
  amount: Money;
  date: LocalDate;
}

/** Lançamento financeiro (entrada ou saída). Imutável depois de criado. */
export class CashTransaction {
  private constructor(private readonly props: CashTransactionProps) {}

  static create(props: CashTransactionProps): CashTransaction {
    const p = { ...props, category: String(props.category ?? '').trim(), description: String(props.description ?? '').trim() };
    assertDomain(p.id, 'Lançamento sem identificador.');
    assertDomain(isTransactionType(p.type), 'Escolha se é uma entrada ou uma saída.');
    assertDomain(p.category.length > 0, 'Escolha uma categoria.');
    assertDomain(p.description.length > 0, 'Informe a descrição do lançamento.');
    assertDomain(p.amount.isPositive(), 'O valor deve ser maior que zero.');
    return new CashTransaction(p);
  }

  static restore(props: CashTransactionProps): CashTransaction {
    return new CashTransaction({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get type(): TransactionType {
    return this.props.type;
  }
  get category(): string {
    return this.props.category;
  }
  get description(): string {
    return this.props.description;
  }
  get amount(): Money {
    return this.props.amount;
  }
  get date(): LocalDate {
    return this.props.date;
  }

  isIncome(): boolean {
    return this.props.type === 'entrada';
  }

  /** `month` no formato AAAA-MM; vazio significa "todo o período". */
  inMonth(month: string): boolean {
    return !month || this.props.date.month === month;
  }

  toProps(): CashTransactionProps {
    return { ...this.props };
  }
}
