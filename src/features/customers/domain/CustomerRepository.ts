import type { Customer } from './Customer';

/** Porta de saída (driven port) para persistência de clientes. */
export interface CustomerRepository {
  /** Todas as clientes, na ordem de cadastro (a mais antiga primeiro). */
  findAll(): Customer[];
  findById(id: string): Customer | null;
  save(customer: Customer): void;
  delete(id: string): void;
  deleteAll(): void;
}
