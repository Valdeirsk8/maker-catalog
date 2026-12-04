import { assertDomain, DomainError } from '@shared/domain/DomainError';
import type { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import { PhoneNumber } from '@shared/domain/PhoneNumber';
import { MIN_PHONE_SEARCH_DIGITS, normalizeSearchText } from '@shared/domain/SearchText';
import { OrderItem, type OrderItemDraft, type OrderItemProps } from './OrderItem';
import { isProductionStatus, type DueState, type PaymentStatus, type ProductionStatus } from './OrderStatus';

export interface OrderProps {
  id: string;
  /** Cliente do cadastro (agregado Customer, referenciado pelo id). */
  customerId: string;
  /** Um ou mais itens; o total do pedido é a soma dos subtotais. */
  items: OrderItemProps[];
  /** Prazo de entrega; `null` = "A Definir" (ex.: orçamento ainda sem data). */
  dueDate: LocalDate | null;
  status: ProductionStatus;
  /** Quanto a cliente já pagou, em reais (não um percentual: itens podem entrar depois do sinal). */
  paid: Money;
  notes: string;
}

/** O que o formulário pode mudar no pedido (os itens chegam como rascunho). */
export interface OrderChanges {
  customerId: string;
  items: OrderItemDraft[];
  dueDate: LocalDate | null;
  status: ProductionStatus;
  paid: Money;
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

/** Limite da descrição do lançamento no Fluxo de Caixa. */
export const CASH_DESCRIPTION_MAX_LENGTH = 120;
const ELLIPSIS = '…';

/** Entidade raiz do agregado Pedido/Orçamento. Os itens são entidades internas dele. */
export class Order {
  private constructor(private props: OrderProps) {}

  static create(props: OrderProps): Order {
    const normalized = Order.normalize(props);
    Order.validate(normalized);
    return new Order(normalized);
  }

  /** Pedido novo a partir do formulário: os itens ganham id e a data de hoje. */
  static place(id: string, changes: OrderChanges, today: LocalDate, newId: () => string): Order {
    const items = changes.items.map((draft) => Order.itemFromDraft(draft, newId(), today));
    return Order.create({ id, ...changes, items });
  }

  static restore(props: OrderProps): Order {
    return new Order({ ...props, items: props.items.map(OrderItem.copy) });
  }

  get id(): string {
    return this.props.id;
  }
  get customerId(): string {
    return this.props.customerId;
  }
  get items(): readonly OrderItemProps[] {
    return this.props.items.map(OrderItem.copy);
  }
  get dueDate(): LocalDate | null {
    return this.props.dueDate;
  }
  get status(): ProductionStatus {
    return this.props.status;
  }
  get paid(): Money {
    return this.props.paid;
  }
  get notes(): string {
    return this.props.notes;
  }

  /** Soma dos subtotais dos itens. */
  total(): Money {
    return this.props.items.reduce((sum, item) => sum.add(item.amount), Money.ZERO);
  }

  /** Pendente (nada recebido, ou total zero), Sinal Pago (parte) ou Pago Total (tudo ou mais). */
  paymentStatus(): PaymentStatus {
    const total = this.total();
    if (!total.isPositive() || !this.props.paid.isPositive()) return 'Pendente';
    return this.props.paid.cents >= total.cents ? 'Pago Total' : 'Sinal Pago';
  }

  /** Falta receber: total − recebido, nunca negativo. */
  pendingAmount(): Money {
    const rest = this.total().subtract(this.props.paid);
    return rest.isPositive() ? rest : Money.ZERO;
  }

  /** Recebido além do total (ex.: um item saiu depois de quitado). O app só avisa. */
  overpaidAmount(): Money {
    const extra = this.props.paid.subtract(this.total());
    return extra.isPositive() ? extra : Money.ZERO;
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
   * Busca da Fila: cliente, telefone, itens e observações, sem diferenciar
   * maiúsculas nem acentos. Termos com dígitos também casam com o telefone
   * sem a máscara ("99999" encontra "(11) 99999-8888").
   */
  matches(term: string, contact: OrderContact): boolean {
    const text = normalizeSearchText(term);
    if (!text) return true;
    const fields = [contact.name, contact.phone, this.props.notes, ...this.props.items.map((i) => i.description)];
    if (fields.some((field) => normalizeSearchText(field).includes(text))) return true;
    const digits = PhoneNumber.key(term); // "+55 11 9..." colado do WhatsApp também acha
    return digits.length >= MIN_PHONE_SEARCH_DIGITS && PhoneNumber.key(contact.phone).includes(digits);
  }

  isUrgent(today: LocalDate): boolean {
    const state = this.dueState(today);
    return state === 'overdue' || state === 'today';
  }

  /**
   * Edita o pedido. Os itens são reconciliados pelo id: os novos entram com a
   * data de hoje, os existentes mantêm a data, e os que sumiram saem. Um pedido
   * entregue (antes e depois da edição) não aceita mudança nos itens.
   */
  update(changes: OrderChanges, today: LocalDate, newId: () => string): void {
    const current = new Map(this.props.items.map((i) => [i.id, i]));
    const items = changes.items.map((draft) => {
      const existing = draft.id ? current.get(draft.id) : undefined;
      return existing ? { ...Order.itemFromDraft(draft, existing.id, today), addedOn: existing.addedOn } : Order.itemFromDraft(draft, newId(), today);
    });

    if (this.props.status === 'Entregue' && changes.status === 'Entregue') {
      const added = items.some((i) => !current.has(i.id));
      if (added) throw new DomainError('Pedido já entregue. Crie um novo pedido.');
      const kept = new Set(items.map((i) => i.id));
      const changed =
        this.props.items.some((i) => !kept.has(i.id)) ||
        items.some((i) => !OrderItem.sameContent(OrderItem.normalize(i), current.get(i.id)!));
      if (changed) throw new DomainError('Pedido já entregue: para alterar os itens, mude antes o status da produção.');
    }

    const next = Order.normalize({ ...changes, id: this.props.id, items });
    Order.validate(next);
    this.props = next;
  }

  changeStatus(status: ProductionStatus): void {
    assertDomain(isProductionStatus(status), 'Status de produção inválido.');
    this.props.status = status;
  }

  /**
   * "Cliente aprovou": o orçamento vai para Aprovado / Na Fila, e o prazo combinado
   * (se vier) entra junto. Só um pedido em Orçamento pode ser aprovado.
   */
  approve(dueDate?: LocalDate | null): void {
    if (this.props.status !== 'Orçamento') throw new DomainError('Só um pedido em Orçamento pode ser aprovado.');
    this.props.status = 'Aprovado / Na Fila';
    if (dueDate) this.props.dueDate = dueDate;
  }

  /** Quita o pedido e devolve o valor que entrou agora, para lançar no caixa. */
  markAsPaid(clientName: string): PaymentReceipt {
    const amountReceived = this.pendingAmount();
    if (!amountReceived.isPositive()) throw new DomainError('Este pedido já está quitado.');
    this.props.paid = this.props.paid.add(amountReceived);
    return { amountReceived, description: this.cashDescription(clientName) };
  }

  /** "Pedido: Mariana (2x Chaveiro, 1x Vaso…)", com no máximo 120 caracteres. */
  cashDescription(clientName: string): string {
    const head = `Pedido: ${clientName} (`;
    const summary = this.props.items.map((i) => `${i.quantity}x ${i.description}`).join(', ');
    const room = CASH_DESCRIPTION_MAX_LENGTH - head.length - 1;
    if (summary.length <= room) return `${head}${summary})`;
    if (room > 1) return `${head}${summary.slice(0, room - 1).replace(/[\s,]+$/, '')}${ELLIPSIS})`;
    return `${head}${summary}`.slice(0, CASH_DESCRIPTION_MAX_LENGTH - 1) + ELLIPSIS;
  }

  toProps(): OrderProps {
    return { ...this.props, items: this.props.items.map(OrderItem.copy) };
  }

  private static itemFromDraft(draft: OrderItemDraft, id: string, today: LocalDate): OrderItemProps {
    return {
      id,
      productId: draft.productId ?? null,
      description: draft.description,
      quantity: Number(draft.quantity),
      amount: draft.amount,
      addedOn: today
    };
  }

  private static normalize(props: OrderProps): OrderProps {
    return {
      ...props,
      customerId: String(props.customerId ?? '').trim(),
      items: (props.items ?? []).map(OrderItem.normalize),
      notes: String(props.notes ?? '').trim()
    };
  }

  private static validate(p: OrderProps): void {
    assertDomain(p.id, 'Pedido sem identificador.');
    assertDomain(p.customerId.length > 0, 'Escolha a cliente do pedido ou cadastre uma nova.');
    assertDomain(p.items.length > 0, 'O pedido precisa de pelo menos um item.');
    p.items.forEach(OrderItem.validate);
    assertDomain(new Set(p.items.map((i) => i.id)).size === p.items.length, 'O pedido tem itens repetidos.');
    assertDomain(p.paid instanceof Money && !p.paid.isNegative(), 'O valor recebido não pode ser negativo.');
    assertDomain(isProductionStatus(p.status), 'Status de produção inválido.');
  }
}
