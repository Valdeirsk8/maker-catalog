import type { CashTransaction } from './CashTransaction';
import type { TransactionType } from './TransactionCategory';

/** Porta de saída (driven port) para persistência dos lançamentos. */
export interface CashTransactionRepository {
  /** Todos os lançamentos, do cadastro mais recente para o mais antigo. */
  findAll(): CashTransaction[];
  save(transaction: CashTransaction): void;
  delete(id: string): void;
  deleteAll(): void;
  /** Troca o nome da categoria nos lançamentos daquele tipo. */
  renameCategory(type: TransactionType, from: string, to: string): void;
}
