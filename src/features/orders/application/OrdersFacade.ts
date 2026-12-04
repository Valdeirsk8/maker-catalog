import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import type { AtelierProfileRepository } from '@features/atelier/domain/AtelierProfileRepository';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import type { OrderEventRepository } from '../domain/OrderEventRepository';
import type { OrderRepository } from '../domain/OrderRepository';
import type { ProductionStatus } from '../domain/OrderStatus';
import type {
  ApproveOrderInput,
  ApproveOrderResultDTO,
  MarkAsPaidResultDTO,
  MessageOpenedInput,
  OrderEventDTO,
  OrderDTO,
  OrderFilter,
  OrderMessageDTO,
  OrderMessageInput,
  OrdersService,
  OrdersSummaryDTO,
  SaveOrderInput,
  SaveOrderResultDTO
} from './OrdersService';
import { OrderContacts } from './OrderContacts';
import { orderEventText } from './orderEventText';
import { toOrderDTO } from './orderMapper';
import { ApproveOrder } from './use-cases/ApproveOrder';
import { RecordMessageOpened } from './use-cases/RecordMessageOpened';
import { ChangeOrderStatus } from './use-cases/ChangeOrderStatus';
import { ComposeOrderMessage } from './use-cases/ComposeOrderMessage';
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
  private readonly composeMessage: ComposeOrderMessage;
  private readonly recordMessageOpened: RecordMessageOpened;
  private readonly approveOrder: ApproveOrder;

  constructor(
    private readonly orders: OrderRepository,
    private readonly customers: CustomerRepository,
    ids: IdGenerator,
    private readonly clock: Clock,
    private readonly uow: UnitOfWork,
    atelier: AtelierProfileRepository,
    private readonly events: OrderEventRepository
  ) {
    this.listOrders = new ListOrders(orders, customers, events, clock);
    this.getSummary = new GetOrdersSummary(orders, clock);
    this.saveOrder = new SaveOrder(orders, customers, events, ids, clock, uow);
    this.changeOrderStatus = new ChangeOrderStatus(orders, customers, events, ids, clock, uow);
    this.markOrderAsPaid = new MarkOrderAsPaid(orders, customers, events, clock);
    this.composeMessage = new ComposeOrderMessage(orders, customers, atelier, clock);
    this.recordMessageOpened = new RecordMessageOpened(orders, events, atelier, ids, clock);
    this.approveOrder = new ApproveOrder(orders, customers, events, atelier, ids, clock, uow);
  }

  list(filter?: OrderFilter): OrderDTO[] {
    return this.listOrders.execute(filter);
  }

  summary(): OrdersSummaryDTO {
    return this.getSummary.execute();
  }

  get(id: string): OrderDTO | null {
    const order = this.orders.findById(id);
    return order
      ? toOrderDTO(order, this.clock.today(), OrderContacts.of(this.customers, order).contactOf(order), this.events.forOrder(order.id))
      : null;
  }

  save(input: SaveOrderInput): SaveOrderResultDTO {
    return this.saveOrder.execute(input);
  }

  /** O pedido sai com a linha do tempo dele (no SQLite, também pelo ON DELETE CASCADE). */
  remove(id: string): void {
    this.uow.run(() => {
      this.events.deleteForOrder(id);
      this.orders.delete(id);
    });
  }

  changeStatus(id: string, status: ProductionStatus): OrderDTO {
    return this.changeOrderStatus.execute(id, status);
  }

  markAsPaid(id: string): MarkAsPaidResultDTO {
    return this.markOrderAsPaid.execute(id);
  }

  message(input: OrderMessageInput): OrderMessageDTO {
    return this.composeMessage.execute(input);
  }

  messageOpened(input: MessageOpenedInput): void {
    this.recordMessageOpened.execute(input);
  }

  approve(input: ApproveOrderInput): ApproveOrderResultDTO {
    return this.approveOrder.execute(input);
  }

  timeline(orderId: string): OrderEventDTO[] {
    return this.events
      .forOrder(orderId)
      .reverse()
      .map((e) => ({ id: e.id, at: e.at, kind: e.kind, text: orderEventText(e) }));
  }
}
