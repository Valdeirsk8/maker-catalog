import type { CategoryOption, TransactionType } from '../domain/TransactionCategory';

export interface CashTransactionDTO {
  id: string;
  type: TransactionType;
  category: string;
  description: string;
  amountCents: number;
  /** AAAA-MM-DD */
  date: string;
}

export interface AddTransactionInput {
  type: TransactionType;
  category: string;
  description: string;
  amountCents: number;
  date: string;
}

export interface CashFlowFilter {
  /** AAAA-MM; vazio = tudo. Afeta resumo, gráficos e tabela. */
  month?: string;
  /** Afeta somente a tabela de histórico. */
  type?: 'Todos' | TransactionType;
}

export interface CashFlowReportDTO {
  totalInCents: number;
  totalOutCents: number;
  netBalanceCents: number;
  maintenanceReserveCents: number;
  expensesByCategory: { category: string; amountCents: number }[];
  /** Histórico ordenado da data mais recente para a mais antiga. */
  transactions: CashTransactionDTO[];
}

/** Porta de entrada (driving port) da feature Fluxo de Caixa. */
export interface CashFlowService {
  categories(type: TransactionType): CategoryOption[];
  report(filter?: CashFlowFilter): CashFlowReportDTO;
  add(input: AddTransactionInput): CashTransactionDTO;
  /** Lança a entrada de um pedido quitado, com a data de hoje. */
  registerOrderPayment(description: string, amountCents: number): CashTransactionDTO;
  remove(id: string): void;
}

export const CASHFLOW_FEATURE = 'cashflow';
export const CASHFLOW_METHODS = [
  'categories',
  'report',
  'add',
  'registerOrderPayment',
  'remove'
] as const satisfies readonly (keyof CashFlowService)[];
