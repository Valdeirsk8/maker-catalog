import type { CashCategory } from '../domain/CashCategory';
import type { CashTransaction } from '../domain/CashTransaction';
import type { CashCategoryDTO } from './CashFlowService';

export function toCategoryDTO(c: CashCategory, transactions: readonly CashTransaction[]): CashCategoryDTO {
  return {
    id: c.id,
    type: c.type,
    name: c.name,
    label: c.label,
    isDefault: c.isDefault,
    transactionCount: transactions.filter((t) => c.classifies(t)).length
  };
}
