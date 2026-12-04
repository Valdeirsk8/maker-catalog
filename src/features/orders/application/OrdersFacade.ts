import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import { DomainError } from '@shared/domain/DomainError';
import { OrderMessages } from '../domain/OrderMessages';
import type { OrderRepository } from '../domain/OrderRepository';
import type { ProductionStatus } from '../domain/OrderStatus';
import type {
  MarkAsPaidResultDTO,
  OrderDTO,
  OrderFilter,
  OrderMessageDTO,
  OrdersService,
  OrdersSummaryDTO,
  SaveOrderInput,
  SaveOrderResultDTO
} from './OrdersService';
import { OrderContacts } from './OrderContacts';
import { toOrderDTO } from './orderMapper';
import { ChangeOrderStatus } from './use-cases/ChangeOrderStatus';
import { GetOrdersSummary } from './use-cases/GetOrdersSummary';
import { ListOrders } from './use-cases/ListOrders';
import { MarkOrderAsPaid } from './use-cases/MarkOrderAsPaid';
import { SaveOrder } from './use-cases/SaveOrder';

export class OrdersFacade implements OrdersService {
  private readonly listOrders: ListOrders;
  private readonly getSummary: GetOrdersSummary;
  private readonly saveOrder: SaveOrder;
  private readonly changeOrderStatus: ChangeOrderStatus;
  private readonly markOrderAsPaid: MarkOrderAsPaid;

  constructor(
    private readonly orders: OrderRepository,
    private readonly customers: CustomerRepository,
    ids: IdGenerator,
    private readonly clock: Clock,
    uow: UnitOfWork
  ) {
    this.listOrders = new ListOrders(orders, customers, clock);
    this.getSummary = new GetOrdersSummary(orders, clock);
    this.saveOrder = new SaveOrder(orders, customers, ids, clock, uow);
    this.changeOrderStatus = new ChangeOrderStatus(orders, customers, clock);
    this.markOrderAsPaid = new MarkOrderAsPaid(orders, customers, clock);
  }

  list(filter?: OrderFilter): OrderDTO[] {
    return this.listOrders.execute(filter);
  }

  summary(): OrdersSummaryDTO {
    return this.getSummary.execute();
  }

  get(id: string): OrderDTO | null {
    const order = this.orders.findById(id);
    return order ? toOrderDTO(order, this.clock.today(), OrderContacts.of(this.customers, order).contactOf(order)) : null;
  }

  save(input: SaveOrderInput): SaveOrderResultDTO {
    return this.saveOrder.execute(input);
  }

  remove(id: string): void {
    this.orders.delete(id);
  }

  changeStatus(id: string, status: ProductionStatus): OrderDTO {
    return this.changeOrderStatus.execute(id, status);
  }

  markAsPaid(id: string): MarkAsPaidResultDTO {
    return this.markOrderAsPaid.execute(id);
  }

  statusMessage(id: string): OrderMessageDTO {
    const order = this.orders.findById(id);
    if (!order) throw new DomainError('Pedido não encontrado.');
    const contact = OrderContacts.of(this.customers, order).requireContact(order);
    return { text: OrderMessages.statusUpdate(order, contact.name), phone: contact.phone };
  }
}
