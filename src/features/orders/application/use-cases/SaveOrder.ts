import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { DomainError } from '@shared/domain/DomainError';
import { LocalDate } from '@shared/domain/LocalDate';
import { LocalDateTime } from '@shared/domain/LocalDateTime';
import { Money } from '@shared/domain/Money';
import { Customer } from '@features/customers/domain/Customer';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import { Order, type OrderChanges } from '../../domain/Order';
import { OrderEvent } from '../../domain/OrderEvent';
import type { OrderEventRepository } from '../../domain/OrderEventRepository';
import type { OrderRepository } from '../../domain/OrderRepository';
import type { SaveOrderInput, SaveOrderResultDTO } from '../OrdersService';
import { toOrderDTO } from '../orderMapper';

/**
 * Cadastra ou edita um pedido. A cliente vem do cadastro (`customerId`) ou é
 * criada junto (`newCustomer`), na mesma transação: se o pedido for inválido,
 * a cliente nova não é gravada.
 */
export class SaveOrder {
  constructor(
    private readonly orders: OrderRepository,
    private readonly customers: CustomerRepository,
    private readonly events: OrderEventRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly uow: UnitOfWork
  ) {}

  execute(input: SaveOrderInput): SaveOrderResultDTO {
    const due = String(input.dueDate ?? '').trim();
    if (due && !LocalDate.isValid(due)) throw new DomainError('Informe um prazo de entrega válido ou marque "A definir".');
    // Uma leitura só do relógio para o dia dos itens e a hora da linha do tempo.
    const now = this.clock.now();
    const today = LocalDateTime.dateOf(now);
    const newId = () => this.ids.next();

    return this.uow.run(() => {
      const customer = this.resolveCustomer(input);
      const changes: OrderChanges = {
        customerId: customer.id,
        items: (input.items ?? []).map((i) => ({
          id: i.id ?? null,
          productId: i.productId ?? null,
          description: i.description,
          quantity: Number(i.quantity),
          amount: Money.fromCents(Number(i.amountCents))
        })),
        dueDate: due ? LocalDate.parse(due) : null,
        status: input.status,
        paid: Money.fromCents(Number(input.paidCents) || 0),
        notes: input.notes
      };

      let order: Order;
      let paidBefore = Money.ZERO;
      let statusBefore: Order['status'] | null = null;
      if (input.id) {
        const existing = this.orders.findById(input.id);
        if (!existing) throw new DomainError('Pedido não encontrado. Ele pode ter sido excluído.');
        paidBefore = existing.paid;
        statusBefore = existing.status;
        existing.update(changes, today, newId);
        order = existing;
      } else {
        order = Order.place(newId(), changes, today, newId);
      }

      // Tudo validado: só agora grava (a cliente nova antes, por causa da chave estrangeira).
      if (!this.customers.findById(customer.id)) this.customers.save(customer);
      this.orders.save(order);
      // Mudança de status pelo formulário também entra na linha do tempo.
      if (statusBefore && statusBefore !== order.status) {
        this.events.add(OrderEvent.statusChanged(this.ids.next(), order.id, now, order.status));
      }
      return {
        order: toOrderDTO(order, today, { name: customer.name, phone: customer.phone }, this.events.forOrder(order.id)),
        receivedDeltaCents: order.paid.subtract(paidBefore).cents,
        cashDescription: order.cashDescription(customer.name)
      };
    });
  }

  private resolveCustomer(input: SaveOrderInput): Customer {
    if (input.customerId && input.newCustomer) {
      throw new DomainError('Informe uma cliente cadastrada ou os dados da nova cliente, não os dois.');
    }
    if (input.newCustomer) {
      return Customer.create({ id: this.ids.next(), ...input.newCustomer });
    }
    if (!input.customerId) throw new DomainError('Escolha a cliente do pedido ou cadastre uma nova.');
    const customer = this.customers.findById(input.customerId);
    if (!customer) throw new DomainError('Cliente não encontrada. Escolha a cliente de novo.');
    return customer;
  }
}
