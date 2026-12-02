import type { CashTransaction } from '../domain/CashTransaction';
import type { CashTransactionDTO } from './CashFlowService';

export function toTransactionDTO(t: CashTransaction): CashTransactionDTO {
  return {
    id: t.id,
    type: t.type,
    category: t.category,
    description: t.description,
    amountCents: t.amount.cents,
    date: t.date.iso
  };
}
