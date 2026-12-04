import { assertDomain, DomainError } from '@shared/domain/DomainError';
import type { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import { PhoneNumber } from '@shared/domain/PhoneNumber';
import { MIN_PHONE_SEARCH_DIGITS, normalizeSearchText } from '@shared/domain/SearchText';
import {
  isPaymentStatus,
  isProductionStatus,
  PAID_PERCENT,
  type DueState,
  type PaymentStatus,
  type ProductionStatus
} from './OrderStatus';

export interface OrderProps {
  id: string;
  /** Cliente do cadastro (agregado Customer, referenciado pelo id). */
  customerId: string;
  item: string;
  quantity: number;
  total: Money;
  /** Prazo de entrega; `null` = "A Definir" (ex.: orçamento ainda sem data). */
  dueDate: LocalDate | null;
  status: ProductionStatus;
  payment: PaymentStatus;
  notes: string;
}

/** Nome e telefone da cliente do pedido, vindos do cadastro de clientes. */
export interface OrderContact {
  name: string;
  phone: string;
}

/** Resultado da quitação de um pedido: quanto entrou agora no caixa. */
export interface PaymentReceipt {
  amountReceived: Money;
  description: string;
}

/** Entidade raiz do agregado Pedido/Orçamento. */
export class Order {
  private constructor(private props: OrderProps) {}

  static create(props: OrderProps): Order {
    const normalized = Order.normalize(props);
    Order.validate(normalized);
    return new Order(normalized);
  }

  static restore(props: OrderProps): Order {
    return new Order({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get customerId(): string {
    return this.props.customerId;
  }
  get item(): string {
    return this.props.item;
  }
  get quantity(): number {
    return this.props.quantity;
  }
  get total(): Money {
    return this.props.total;
  }
  get dueDate(): LocalDate | null {
    return this.props.dueDate;
  }
  get status(): ProductionStatus {
    return this.props.status;
  }
  get payment(): PaymentStatus {
    return this.props.payment;
  }
  get notes(): string {
    return this.props.notes;
  }

  /** Pedido ainda não entregue (conta na fila). */
  isOpen(): boolean {
    return this.props.status !== 'Entregue';
  }

  dueState(today: LocalDate): DueState {
    const due = this.props.dueDate;
    if (this.props.status === 'Entregue') return 'done';
    if (!due) return 'unscheduled';
    if (due.isBefore(today)) return 'overdue';
    if (due.equals(today)) return 'today';
    return 'ok';
  }

  /**
   * Busca da Fila: cliente, telefone, produto e observações, sem diferenciar
   * maiúsculas nem acentos. Termos com dígitos também casam com o telefone
   * sem a máscara ("99999" encontra "(11) 99999-8888").
   */
  matches(term: string, contact: OrderContact): boolean {
    const text = normalizeSearchText(term);
    if (!text) return true;
    const { item, notes } = this.props;
    if ([contact.name, contact.phone, item, notes].some((field) => normalizeSearchText(field).includes(text))) return true;
    const digits = PhoneNumber.key(term); // "+55 11 9..." colado do WhatsApp também acha
    return digits.length >= MIN_PHONE_SEARCH_DIGITS && PhoneNumber.key(contact.phone).includes(digits);
  }

  isUrgent(today: LocalDate): boolean {
    const state = this.dueState(today);
    return state === 'overdue' || state === 'today';
  }

  /** Quanto ainda falta receber (desconta o sinal de 50%, se pago). */
  pendingAmount(): Money {
    return this.props.total.subtract(this.props.total.percentage(PAID_PERCENT[this.props.payment]));
  }

  update(changes: Omit<OrderProps, 'id'>): void {
    const next = Order.normalize({ ...changes, id: this.props.id });
    Order.validate(next);
    this.props = next;
  }

  changeStatus(status: ProductionStatus): void {
    assertDomain(isProductionStatus(status), 'Status de produção inválido.');
    this.props.status = status;
  }

  /** Quita o pedido e devolve o valor que entrou agora, para lançar no caixa. */
  markAsPaid(clientName: string): PaymentReceipt {
    if (this.props.payment === 'Pago Total') throw new DomainError('Este pedido já está quitado.');
    const amountReceived = this.pendingAmount();
    this.props.payment = 'Pago Total';
    return {
      amountReceived,
      description: `Pedido: ${clientName} (${this.props.quantity}x ${this.props.item})`
    };
  }

  toProps(): OrderProps {
    return { ...this.props };
  }

  private static normalize(props: OrderProps): OrderProps {
    return {
      ...props,
      customerId: String(props.customerId ?? '').trim(),
      item: String(props.item ?? '').trim(),
      notes: String(props.notes ?? '').trim()
    };
  }

  private static validate(p: OrderProps): void {
    assertDomain(p.id, 'Pedido sem identificador.');
    assertDomain(p.customerId.length > 0, 'Escolha a cliente do pedido ou cadastre uma nova.');
    assertDomain(p.item.length > 0, 'Informe o produto ou a descrição do pedido.');
    assertDomain(Number.isInteger(p.quantity) && p.quantity >= 1, 'A quantidade deve ser um número inteiro maior que zero.');
    assertDomain(!p.total.isNegative(), 'O valor total não pode ser negativo.');
    assertDomain(isProductionStatus(p.status), 'Status de produção inválido.');
    assertDomain(isPaymentStatus(p.payment), 'Status de pagamento inválido.');
  }
}
