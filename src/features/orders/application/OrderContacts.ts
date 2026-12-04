import { DomainError } from '@shared/domain/DomainError';
import type { Customer } from '@features/customers/domain/Customer';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import type { Order, OrderContact } from '../domain/Order';

const MISSING: OrderContact = { name: 'Cliente não encontrada', phone: '' };

/** Nome e telefone das clientes dos pedidos, lidos do cadastro de clientes. */
export class OrderContacts {
  private constructor(private readonly byId: Map<string, Customer>) {}

  /** Carrega todas as clientes de uma vez (para listas). */
  static all(customers: CustomerRepository): OrderContacts {
    return new OrderContacts(new Map(customers.findAll().map((c) => [c.id, c])));
  }

  /** Só a cliente de um pedido. */
  static of(customers: CustomerRepository, order: Order): OrderContacts {
    const customer = customers.findById(order.customerId);
    return new OrderContacts(new Map(customer ? [[customer.id, customer]] : []));
  }

  contactOf(order: Order): OrderContact {
    const customer = this.byId.get(order.customerId);
    return customer ? { name: customer.name, phone: customer.phone } : MISSING;
  }

  /** A cliente precisa existir para mandar mensagem. */
  requireContact(order: Order): OrderContact {
    if (!this.byId.has(order.customerId)) throw new DomainError('A cliente deste pedido não foi encontrada no cadastro.');
    return this.contactOf(order);
  }
}
