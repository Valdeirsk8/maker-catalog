import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { DomainError } from '@shared/domain/DomainError';
import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import { Customer } from '@features/customers/domain/Customer';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import { Order } from '../../domain/Order';
import type { OrderRepository } from '../../domain/OrderRepository';
import type { OrderDTO, SaveOrderInput } from '../OrdersService';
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
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly uow: UnitOfWork
  ) {}

  execute(input: SaveOrderInput): OrderDTO {
    const due = String(input.dueDate ?? '').trim();
    if (due && !LocalDate.isValid(due)) throw new DomainError('Informe um prazo de entrega válido ou marque "A definir".');

    return this.uow.run(() => {
      const customer = this.resolveCustomer(input);
      const data = {
        customerId: customer.id,
        item: input.item,
        quantity: Number(input.quantity),
        total: Money.fromCents(Number(input.totalCents)),
        dueDate: due ? LocalDate.parse(due) : null,
        status: input.status,
        payment: input.payment,
        notes: input.notes
      };

      let order: Order;
      if (input.id) {
        const existing = this.orders.findById(input.id);
        if (!existing) throw new DomainError('Pedido não encontrado. Ele pode ter sido excluído.');
        existing.update(data);
        order = existing;
      } else {
        order = Order.create({ id: this.ids.next(), ...data });
      }

      // Tudo validado: só agora grava (a cliente nova antes, por causa da chave estrangeira).
      if (!this.customers.findById(customer.id)) this.customers.save(customer);
      this.orders.save(order);
      return toOrderDTO(order, this.clock.today(), { name: customer.name, phone: customer.phone });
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
