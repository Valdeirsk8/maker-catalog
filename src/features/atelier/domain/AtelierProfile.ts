import { assertDomain } from '@shared/domain/DomainError';
import { PhoneNumber } from '@shared/domain/PhoneNumber';

export const DEFAULT_QUOTE_VALIDITY_DAYS = 7;
export const MIN_QUOTE_VALIDITY_DAYS = 1;
export const MAX_QUOTE_VALIDITY_DAYS = 60;

export interface AtelierProfileProps {
  /** WhatsApp do ateliê (só os dígitos), que recebe as respostas das clientes. Vazio = ainda não cadastrado. */
  whatsappPhone: string;
  /** Validade, em dias, dos preços das seleções e orçamentos. */
  quoteValidityDays: number;
}

/**
 * Dados do ateliê (Configurações → Dados do ateliê). O WhatsApp pode ficar vazio
 * até a primeira seleção em PDF, mas, quando preenchido, precisa estar completo
 * (com DDD): `PhoneNumber.isValid('')` é verdadeiro, por isso a regra própria.
 */
export class AtelierProfile {
  private constructor(private readonly props: AtelierProfileProps) {}

  static readonly DEFAULT = new AtelierProfile({ whatsappPhone: '', quoteValidityDays: DEFAULT_QUOTE_VALIDITY_DAYS });

  /** Telefone com DDD (10 ou 11 dígitos, com ou sem o 55). */
  static isCompletePhone(raw: unknown): boolean {
    return PhoneNumber.isValid(raw) && PhoneNumber.key(raw).length >= 10;
  }

  static create(props: AtelierProfileProps): AtelierProfile {
    const phone = PhoneNumber.digits(props.whatsappPhone);
    assertDomain(phone === '' || AtelierProfile.isCompletePhone(phone), 'Informe o WhatsApp do ateliê completo, com DDD.');
    const days = Number(props.quoteValidityDays);
    assertDomain(
      Number.isInteger(days) && days >= MIN_QUOTE_VALIDITY_DAYS && days <= MAX_QUOTE_VALIDITY_DAYS,
      `A validade precisa ser de ${MIN_QUOTE_VALIDITY_DAYS} a ${MAX_QUOTE_VALIDITY_DAYS} dias.`
    );
    return new AtelierProfile({ whatsappPhone: PhoneNumber.key(phone), quoteValidityDays: days });
  }

  /** Lido do banco ou de um backup: o que não estiver no formato volta ao padrão, sem recusar o resto. */
  static restore(raw: Partial<Record<keyof AtelierProfileProps, unknown>>): AtelierProfile {
    const phone = PhoneNumber.digits(raw.whatsappPhone);
    const days = Number(raw.quoteValidityDays);
    return new AtelierProfile({
      whatsappPhone: AtelierProfile.isCompletePhone(phone) ? PhoneNumber.key(phone) : '',
      quoteValidityDays:
        Number.isInteger(days) && days >= MIN_QUOTE_VALIDITY_DAYS && days <= MAX_QUOTE_VALIDITY_DAYS ? days : DEFAULT_QUOTE_VALIDITY_DAYS
    });
  }

  get whatsappPhone(): string {
    return this.props.whatsappPhone;
  }

  get quoteValidityDays(): number {
    return this.props.quoteValidityDays;
  }

  get hasWhatsApp(): boolean {
    return this.props.whatsappPhone !== '';
  }

  toProps(): AtelierProfileProps {
    return { ...this.props };
  }
}
