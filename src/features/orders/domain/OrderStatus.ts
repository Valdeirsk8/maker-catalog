export const PRODUCTION_STATUSES = ['Orçamento', 'Aprovado / Na Fila', 'Imprimindo', 'Pronto', 'Entregue'] as const;
export type ProductionStatus = (typeof PRODUCTION_STATUSES)[number];

export const PAYMENT_STATUSES = ['Pendente', 'Sinal 50% Pago', 'Pago Total'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const isProductionStatus = (v: unknown): v is ProductionStatus => PRODUCTION_STATUSES.includes(v as ProductionStatus);
export const isPaymentStatus = (v: unknown): v is PaymentStatus => PAYMENT_STATUSES.includes(v as PaymentStatus);

/** Situação do prazo em relação a hoje. */
export type DueState = 'done' | 'overdue' | 'today' | 'ok' | 'unscheduled';

/** Texto exibido no lugar da data quando o prazo ainda não foi combinado. */
export const DUE_DATE_TBD_LABEL = 'A Definir';

export const DUE_STATE_LABEL: Record<DueState, string> = {
  done: 'Concluído',
  overdue: 'ATRASADO',
  today: 'ENTREGAR HOJE',
  ok: 'No Prazo',
  unscheduled: DUE_DATE_TBD_LABEL
};

/** Percentual já pago para cada situação de pagamento. */
export const PAID_PERCENT: Record<PaymentStatus, number> = {
  Pendente: 0,
  'Sinal 50% Pago': 50,
  'Pago Total': 100
};
