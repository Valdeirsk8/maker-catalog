import { assertDomain } from '@shared/domain/DomainError';
import { PhoneNumber } from '@shared/domain/PhoneNumber';
import { MIN_PHONE_SEARCH_DIGITS, normalizeSearchText } from '@shared/domain/SearchText';

export const CUSTOMER_NAME_MAX_LENGTH = 80;
export const CUSTOMER_ADDRESS_MAX_LENGTH = 300;

export interface CustomerProps {
  id: string;
  name: string;
  /** WhatsApp, só os dígitos (vazio = sem WhatsApp). */
  phone: string;
  /** Endereço de entrega em texto livre (vazio = não informado). */
  address: string;
}

/** Cliente da maker: quem faz os pedidos. Raiz do seu próprio agregado. */
export class Customer {
  private constructor(private props: CustomerProps) {}

  static create(props: CustomerProps): Customer {
    const normalized = Customer.normalize(props);
    Customer.validate(normalized);
    return new Customer(normalized);
  }

  /**
   * Recria do banco ou de um backup sem validar: dados antigos fora do padrão
   * (telefone sem DDD, nome comprido) continuam abrindo e só são cobrados ao editar.
   */
  static restore(props: CustomerProps): Customer {
    return new Customer(Customer.normalize(props));
  }

  get id(): string {
    return this.props.id;
  }
  get name(): string {
    return this.props.name;
  }
  get phone(): string {
    return this.props.phone;
  }
  get address(): string {
    return this.props.address;
  }

  update(changes: Omit<CustomerProps, 'id'>): void {
    const next = Customer.normalize({ ...changes, id: this.props.id });
    Customer.validate(next);
    this.props = next;
  }

  /** Busca por nome, endereço ou telefone (sem acentos, sem a máscara e com ou sem o 55). */
  matches(term: string, includeAddress = true): boolean {
    const text = normalizeSearchText(term);
    if (!text) return true;
    if (normalizeSearchText(this.props.name).includes(text)) return true;
    if (includeAddress && normalizeSearchText(this.props.address).includes(text)) return true;
    const digits = PhoneNumber.key(term);
    return digits.length >= MIN_PHONE_SEARCH_DIGITS && PhoneNumber.key(this.props.phone).includes(digits);
  }

  /** Mesmo telefone, escrito com ou sem o 55. */
  hasPhone(phone: string): boolean {
    const key = PhoneNumber.key(phone);
    return key.length > 0 && PhoneNumber.key(this.props.phone) === key;
  }

  toProps(): CustomerProps {
    return { ...this.props };
  }

  private static normalize(p: CustomerProps): CustomerProps {
    return {
      id: String(p.id ?? '').trim(),
      name: String(p.name ?? '').trim().replace(/\s+/g, ' '),
      phone: PhoneNumber.digits(p.phone),
      address: String(p.address ?? '').trim()
    };
  }

  private static validate(p: CustomerProps): void {
    assertDomain(p.id, 'Cliente sem identificador.');
    assertDomain(p.name.length > 0, 'Informe o nome da cliente.');
    assertDomain(p.name.length <= CUSTOMER_NAME_MAX_LENGTH, `O nome da cliente pode ter até ${CUSTOMER_NAME_MAX_LENGTH} caracteres.`);
    assertDomain(PhoneNumber.isValid(p.phone), 'Informe o WhatsApp com DDD: 10 ou 11 dígitos, como (11) 99999-8888.');
    assertDomain(p.address.length <= CUSTOMER_ADDRESS_MAX_LENGTH, `O endereço pode ter até ${CUSTOMER_ADDRESS_MAX_LENGTH} caracteres.`);
  }
}
