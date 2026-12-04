export interface CustomerDTO {
  id: string;
  name: string;
  /** Só os dígitos (vazio = sem WhatsApp). */
  phone: string;
  /** "(11) 99999-8888", ou vazio. */
  phoneFormatted: string;
  address: string;
  orderCount: number;
  /** Pedidos ainda não entregues. */
  openOrderCount: number;
}

export interface SaveCustomerInput {
  id?: string | null;
  name: string;
  phone: string;
  address: string;
}

export type CustomerSort = 'name' | 'recent';

export interface CustomerFilter {
  /** Nome, endereço ou telefone (sem acentos e sem a máscara do telefone). */
  search?: string;
  /** false: a busca olha só nome e telefone (campo "Cliente" do pedido, que não mostra o endereço). Padrão: true. */
  includeAddress?: boolean;
  /** 'name' (padrão): A–Z. 'recent': quem fez pedido mais recentemente primeiro. */
  sort?: CustomerSort;
}

/** Quem já usa um telefone (para avisar de cadastro repetido). */
export interface PhoneOwnerDTO {
  id: string;
  name: string;
}

/** Porta de entrada (driving port) da feature Clientes. */
export interface CustomersService {
  list(filter?: CustomerFilter): CustomerDTO[];
  get(id: string): CustomerDTO | null;
  save(input: SaveCustomerInput): CustomerDTO;
  remove(id: string): void;
  phoneOwner(phone: string, exceptId?: string | null): PhoneOwnerDTO | null;
}

export const CUSTOMERS_FEATURE = 'customers';
export const CUSTOMERS_METHODS = ['list', 'get', 'save', 'remove', 'phoneOwner'] as const satisfies readonly (keyof CustomersService)[];

/** Números dos pedidos de uma cliente. */
export interface CustomerOrderStats {
  orderCount: number;
  openOrderCount: number;
  /** Posição do pedido mais recente dela na fila inteira (0 = o pedido mais recente de todos). */
  latestOrderRank: number;
}

/**
 * Porta de saída: o que a feature Clientes precisa saber dos pedidos. É
 * implementada fora daqui (pela feature Pedidos), para Clientes não depender de Pedidos.
 */
export interface CustomerOrdersReader {
  statsByCustomer(): Map<string, CustomerOrderStats>;
}
