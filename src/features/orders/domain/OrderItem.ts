import { assertDomain } from '@shared/domain/DomainError';
import type { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';

export const ORDER_ITEM_DESCRIPTION_MAX_LENGTH = 200;

/** Linha do pedido: um produto (do catálogo ou descrição livre), a quantidade e o subtotal combinado. */
export interface OrderItemProps {
  id: string;
  /** Produto do catálogo de onde veio. Só informativo: o produto pode sair do catálogo. */
  productId: string | null;
  description: string;
  quantity: number;
  /** Subtotal da linha (não é preço unitário): pode ter desconto ou valor combinado. */
  amount: Money;
  /** Quando o item entrou no pedido; `null` nos itens que vieram da versão anterior. */
  addedOn: LocalDate | null;
}

/** Item como chega do formulário: sem id (item novo) ou com o id de um item existente. */
export interface OrderItemDraft {
  id?: string | null;
  productId?: string | null;
  description: string;
  quantity: number;
  amount: Money;
}

export const OrderItem = {
  normalize(p: OrderItemProps): OrderItemProps {
    return {
      id: String(p.id ?? '').trim(),
      productId: String(p.productId ?? '').trim() || null,
      description: String(p.description ?? '').trim().replace(/\s+/g, ' '),
      quantity: Number(p.quantity),
      amount: p.amount,
      addedOn: p.addedOn ?? null
    };
  },

  validate(p: OrderItemProps): void {
    assertDomain(p.id, 'Item do pedido sem identificador.');
    assertDomain(p.description.length > 0, 'Informe a descrição de cada item do pedido.');
    assertDomain(
      p.description.length <= ORDER_ITEM_DESCRIPTION_MAX_LENGTH,
      `A descrição do item pode ter até ${ORDER_ITEM_DESCRIPTION_MAX_LENGTH} caracteres.`
    );
    assertDomain(Number.isInteger(p.quantity) && p.quantity >= 1, `A quantidade de "${p.description}" deve ser um número inteiro maior que zero.`);
    assertDomain(p.amount instanceof Money && !p.amount.isNegative(), `O subtotal de "${p.description}" não pode ser negativo.`);
  },

  /** Mesmo conteúdo (produto, descrição, quantidade e subtotal), ignorando id e data. */
  sameContent(a: Omit<OrderItemProps, 'id' | 'addedOn'>, b: Omit<OrderItemProps, 'id' | 'addedOn'>): boolean {
    return a.productId === b.productId && a.description === b.description && a.quantity === b.quantity && a.amount.equals(b.amount);
  },

  copy(p: OrderItemProps): OrderItemProps {
    return { ...p };
  }
};
