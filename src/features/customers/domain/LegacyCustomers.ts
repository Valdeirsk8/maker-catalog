import { PhoneNumber } from '@shared/domain/PhoneNumber';
import { normalizeSearchText } from '@shared/domain/SearchText';

/** Nome e telefone como eram digitados em cada pedido, antes do cadastro de clientes. */
export interface LegacyOrderContact {
  client: string;
  phone: string;
}

export interface LegacyCustomer {
  name: string;
  /** Só os dígitos. */
  phone: string;
}

export interface LegacyGrouping {
  customers: LegacyCustomer[];
  /** Para cada pedido (mesma posição da entrada), o índice da cliente em `customers`. */
  customerOf: number[];
}

const UNNAMED = 'Cliente sem nome';

/**
 * Cria as clientes a partir dos pedidos antigos (usado ao importar backups sem
 * clientes). Os pedidos chegam do mais recente para o mais antigo.
 *  - Nomes iguais sem diferenciar maiúsculas, acentos e espaços são a mesma cliente.
 *  - Mesmo nome com telefones diferentes (com ou sem 55) vira uma cliente por telefone.
 *  - Pedido sem telefone fica com a cliente do pedido mais recente daquele nome que tem telefone.
 *  - O nome e o telefone gravados são os do pedido mais recente.
 *
 * A migração 6 do banco tem uma cópia congelada desta regra.
 */
export function groupLegacyCustomers(orders: readonly LegacyOrderContact[]): LegacyGrouping {
  const customers: LegacyCustomer[] = [];
  const customerOf: number[] = new Array(orders.length);
  const byName = new Map<string, number[]>();

  orders.forEach((o, i) => {
    const key = normalizeSearchText(o.client);
    byName.set(key, [...(byName.get(key) ?? []), i]);
  });

  for (const indexes of byName.values()) {
    const byPhone = new Map<string, number>();
    for (const i of indexes) {
      const order = orders[i]!;
      const phoneKey = PhoneNumber.key(order.phone);
      if (!phoneKey || byPhone.has(phoneKey)) continue;
      byPhone.set(phoneKey, customers.length);
      customers.push({ name: displayName(order.client), phone: PhoneNumber.digits(order.phone) });
    }
    let fallback = byPhone.values().next().value as number | undefined;
    for (const i of indexes) {
      const phoneKey = PhoneNumber.key(orders[i]!.phone);
      if (phoneKey) {
        customerOf[i] = byPhone.get(phoneKey)!;
        continue;
      }
      if (fallback === undefined) {
        fallback = customers.length;
        customers.push({ name: displayName(orders[i]!.client), phone: '' });
      }
      customerOf[i] = fallback;
    }
  }
  return { customers, customerOf };
}

function displayName(client: string): string {
  return String(client ?? '').trim().replace(/\s+/g, ' ') || UNNAMED;
}
