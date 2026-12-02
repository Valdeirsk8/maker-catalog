export type TransactionType = 'entrada' | 'saida';

export interface CategoryOption {
  value: string;
  label: string;
}

/** Categorias oferecidas no lançamento rápido, por tipo. */
export const TRANSACTION_CATEGORIES: Record<TransactionType, readonly CategoryOption[]> = {
  entrada: [
    { value: 'Venda de Peça', label: 'Venda de Peça / Kit' },
    { value: 'Sinal / Encomenda', label: 'Sinal / Encomenda' },
    { value: 'Outras Entradas', label: 'Outras Entradas' }
  ],
  saida: [
    { value: 'Filamento PLA/PETG', label: 'Filamento PLA/PETG' },
    { value: 'Peças & Manutenção', label: 'Peças & Manutenção (Bico / Placa PEI)' },
    { value: 'Argolas/Embalagens/Insumos', label: 'Argolas / Embalagens / Insumos' },
    { value: 'Energia/Outros', label: 'Energia / Outros' }
  ]
};

/** Categoria usada quando um pedido quitado é lançado automaticamente. */
export const ORDER_SALE_CATEGORY = 'Venda de Peça';

/** Percentual das entradas reservado para bicos e placa PEI. */
export const MAINTENANCE_RESERVE_PERCENT = 10;

export const isTransactionType = (v: unknown): v is TransactionType => v === 'entrada' || v === 'saida';
