import type { IdGenerator } from '@shared/application/IdGenerator';
import { DomainError } from '@shared/domain/DomainError';
import { PhoneNumber } from '@shared/domain/PhoneNumber';
import { Customer } from '../domain/Customer';
import type { CustomerRepository } from '../domain/CustomerRepository';
import type {
  CustomerDTO,
  CustomerFilter,
  CustomerOrderStats,
  CustomerOrdersReader,
  CustomersService,
  PhoneOwnerDTO,
  SaveCustomerInput
} from './CustomersService';

const NO_ORDERS: CustomerOrderStats = { orderCount: 0, openOrderCount: 0, latestOrderRank: Number.POSITIVE_INFINITY };
const byName = new Intl.Collator('pt-BR', { sensitivity: 'base' });

export function toCustomerDTO(customer: Customer, stats: CustomerOrderStats = NO_ORDERS): CustomerDTO {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    phoneFormatted: PhoneNumber.format(customer.phone),
    address: customer.address,
    orderCount: stats.orderCount,
    openOrderCount: stats.openOrderCount
  };
}

export class CustomersFacade implements CustomersService {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly orders: CustomerOrdersReader,
    private readonly ids: IdGenerator
  ) {}

  list(filter: CustomerFilter = {}): CustomerDTO[] {
    const stats = this.orders.statsByCustomer();
    const statsOf = (c: Customer) => stats.get(c.id) ?? NO_ORDERS;
    const found = this.customers.findAll().filter((c) => c.matches(filter.search ?? '', filter.includeAddress ?? true));
    found.sort((a, b) =>
      filter.sort === 'recent'
        ? statsOf(a).latestOrderRank - statsOf(b).latestOrderRank || byName.compare(a.name, b.name)
        : byName.compare(a.name, b.name)
    );
    return found.map((c) => toCustomerDTO(c, statsOf(c)));
  }

  get(id: string): CustomerDTO | null {
    const customer = this.customers.findById(id);
    return customer ? toCustomerDTO(customer, this.orders.statsByCustomer().get(id)) : null;
  }

  save(input: SaveCustomerInput): CustomerDTO {
    const data = { name: input.name, phone: input.phone, address: input.address };
    let customer: Customer;
    if (input.id) {
      const existing = this.customers.findById(input.id);
      if (!existing) throw new DomainError('Cliente não encontrada. Ela pode ter sido excluída.');
      existing.update(data);
      customer = existing;
    } else {
      customer = Customer.create({ id: this.ids.next(), ...data });
    }
    this.customers.save(customer);
    return toCustomerDTO(customer, this.orders.statsByCustomer().get(customer.id));
  }

  remove(id: string): void {
    const customer = this.customers.findById(id);
    if (!customer) return;
    const count = this.orders.statsByCustomer().get(id)?.orderCount ?? 0;
    if (count > 0) {
      const orders = count === 1 ? '1 pedido' : `${count} pedidos`;
      throw new DomainError(`A cliente ${customer.name} tem ${orders}. Exclua os pedidos ou troque a cliente deles antes.`);
    }
    this.customers.delete(id);
  }

  phoneOwner(phone: string, exceptId: string | null = null): PhoneOwnerDTO | null {
    const owner = this.customers.findAll().find((c) => c.id !== exceptId && c.hasPhone(phone));
    return owner ? { id: owner.id, name: owner.name } : null;
  }
}
