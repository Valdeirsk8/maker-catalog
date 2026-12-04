import type { CustomerOrderStats, CustomerOrdersReader } from '@features/customers/application/CustomersService';
import type { OrderRepository } from '../domain/OrderRepository';

/**
 * Adaptador da porta `CustomerOrdersReader` da feature Clientes: conta os
 * pedidos de cada cliente. Fica em Pedidos para Clientes não importar Pedidos.
 */
export class CustomerOrderStatsReader implements CustomerOrdersReader {
  constructor(private readonly orders: OrderRepository) {}

  statsByCustomer(): Map<string, CustomerOrderStats> {
    const stats = new Map<string, CustomerOrderStats>();
    // findAll vem do mais recente para o mais antigo: o primeiro pedido visto é o mais recente.
    this.orders.findAll().forEach((order, rank) => {
      const current = stats.get(order.customerId) ?? { orderCount: 0, openOrderCount: 0, latestOrderRank: rank };
      current.orderCount += 1;
      if (order.isOpen()) current.openOrderCount += 1;
      stats.set(order.customerId, current);
    });
    return stats;
  }
}
