export type TransactionType = 'entrada' | 'saida';

export interface CategoryOption {
  value: string;
  label: string;
}

export interface DefaultCategory {
  id: string;
  type: TransactionType;
  /** Nome gravado nos lançamentos. */
  name: string;
  /** Texto exibido na lista de categorias. */
  label: string;
}

/**
 * Categorias padrão, que vêm na instalação e não podem ser alteradas nem
 * excluídas. A migração 3 do banco grava esta mesma lista; se ela mudar,
 * crie uma nova migração.
 */
export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { id: 'cat_venda_peca', type: 'entrada', name: 'Venda de Peça', label: 'Venda de Peça / Kit' },
  { id: 'cat_sinal_encomenda', type: 'entrada', name: 'Sinal / Encomenda', label: 'Sinal / Encomenda' },
  { id: 'cat_outras_entradas', type: 'entrada', name: 'Outras Entradas', label: 'Outras Entradas' },
  { id: 'cat_filamento', type: 'saida', name: 'Filamento PLA/PETG', label: 'Filamento PLA/PETG' },
  { id: 'cat_pecas_manutencao', type: 'saida', name: 'Peças & Manutenção', label: 'Peças & Manutenção (Bico / Placa PEI)' },
  { id: 'cat_insumos', type: 'saida', name: 'Argolas/Embalagens/Insumos', label: 'Argolas / Embalagens / Insumos' },
  { id: 'cat_energia_outros', type: 'saida', name: 'Energia/Outros', label: 'Energia / Outros' }
];

/** Categoria usada quando um pedido quitado é lançado automaticamente. */
export const ORDER_SALE_CATEGORY = 'Venda de Peça';

/** Percentual das entradas reservado para bicos e placa PEI. */
export const MAINTENANCE_RESERVE_PERCENT = 10;

export const isTransactionType = (v: unknown): v is TransactionType => v === 'entrada' || v === 'saida';
