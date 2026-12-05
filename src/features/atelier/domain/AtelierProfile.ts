import { assertDomain } from '@shared/domain/DomainError';
import { PhoneNumber } from '@shared/domain/PhoneNumber';
import { PixKey, type PixKeyType } from './PixKey';
import { PIX_CITY_MAX, PIX_NAME_MAX, PixPayload, pixText } from './PixPayload';

export const DEFAULT_QUOTE_VALIDITY_DAYS = 7;
export const MIN_QUOTE_VALIDITY_DAYS = 1;
export const MAX_QUOTE_VALIDITY_DAYS = 60;
export const DEFAULT_DEPOSIT_PERCENT = 50;
export const MAX_SIGNATURE_LENGTH = 120;
export const MAX_BRAND_NAME_LENGTH = 40;

export interface AtelierProfileProps {
  /** Nome do ateliê nas mensagens, imagens, PDF e vitrine; vazio = textos sem nome. */
  brandName: string;
  /** WhatsApp do ateliê (só os dígitos), que recebe as respostas das clientes. Vazio = ainda não cadastrado. */
  whatsappPhone: string;
  /** Validade, em dias, dos preços das seleções e orçamentos. */
  quoteValidityDays: number;
  /** Tipo da chave Pix; vazio = sem Pix. */
  pixKeyType: PixKeyType | '';
  /** Chave normalizada (`PixKey.normalize`); vazio = sem Pix. */
  pixKey: string;
  /** Nome do recebedor como vai no Pix (só no Pix; os textos usam o `brandName`). Vazio só sem chave. */
  pixName: string;
  /** Cidade como vai no Pix; obrigatória quando há chave. */
  pixCity: string;
  /** Sinal sugerido, em % do total do pedido. */
  depositPercent: number;
  /** Assinatura no fim das mensagens; vazio = sem assinatura. */
  signature: string;
}

/** Campos que a tela manda; os ausentes ficam com o padrão. */
export type AtelierProfileInput = Pick<AtelierProfileProps, 'whatsappPhone' | 'quoteValidityDays'> &
  Partial<Record<Exclude<keyof AtelierProfileProps, 'whatsappPhone' | 'quoteValidityDays'>, unknown>>;

const isInt = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
const signatureText = (raw: unknown) => String(raw ?? '').replace(/\r\n?/g, '\n').trim();
/** Nome do ateliê numa linha só, com os espaços colapsados. */
export const brandNameText = (raw: unknown) => String(raw ?? '').replace(/\s+/g, ' ').trim();

/**
 * Dados do ateliê (Configurações → Dados do ateliê). O WhatsApp pode ficar vazio
 * até a primeira seleção em PDF, mas, quando preenchido, precisa estar completo
 * (com DDD): `PhoneNumber.isValid('')` é verdadeiro, por isso a regra própria.
 * Sem chave Pix, tudo funciona sem Pix.
 */
export class AtelierProfile {
  private constructor(private readonly props: AtelierProfileProps) {}

  static readonly DEFAULT = new AtelierProfile({
    brandName: '',
    whatsappPhone: '',
    quoteValidityDays: DEFAULT_QUOTE_VALIDITY_DAYS,
    pixKeyType: '',
    pixKey: '',
    pixName: '',
    pixCity: '',
    depositPercent: DEFAULT_DEPOSIT_PERCENT,
    signature: ''
  });

  /** Telefone com DDD (10 ou 11 dígitos, com ou sem o 55). */
  static isCompletePhone(raw: unknown): boolean {
    return PhoneNumber.isValid(raw) && PhoneNumber.key(raw).length >= 10;
  }

  static create(input: AtelierProfileInput): AtelierProfile {
    const phone = PhoneNumber.digits(input.whatsappPhone);
    assertDomain(phone === '' || AtelierProfile.isCompletePhone(phone), 'Informe o WhatsApp do ateliê completo, com DDD.');
    const days = Number(input.quoteValidityDays);
    assertDomain(
      isInt(days, MIN_QUOTE_VALIDITY_DAYS, MAX_QUOTE_VALIDITY_DAYS),
      `A validade precisa ser de ${MIN_QUOTE_VALIDITY_DAYS} a ${MAX_QUOTE_VALIDITY_DAYS} dias.`
    );
    const percent = input.depositPercent === undefined ? DEFAULT_DEPOSIT_PERCENT : Number(input.depositPercent);
    assertDomain(isInt(percent, 1, 100), 'O sinal sugerido precisa ser de 1% a 100%.');
    const signature = signatureText(input.signature);
    assertDomain(signature.length <= MAX_SIGNATURE_LENGTH, `A assinatura pode ter até ${MAX_SIGNATURE_LENGTH} caracteres.`);
    const brandName = brandNameText(input.brandName);
    assertDomain(brandName.length <= MAX_BRAND_NAME_LENGTH, `O nome do ateliê pode ter até ${MAX_BRAND_NAME_LENGTH} caracteres.`);

    const pix = AtelierProfile.pixFields(input.pixKeyType, input.pixKey, input.pixName, input.pixCity);
    return new AtelierProfile({
      brandName,
      whatsappPhone: PhoneNumber.key(phone),
      quoteValidityDays: days,
      ...pix,
      depositPercent: percent,
      signature
    });
  }

  /**
   * Chave, nome e cidade do Pix, já no formato que vai no código. Sem chave, nada é exigido.
   * Nome e cidade sem acentos e em maiúsculas; vazios (depois de ajustados) são recusados.
   */
  static pixFields(rawType: unknown, rawKey: unknown, rawName: unknown, rawCity: unknown): Pick<AtelierProfileProps, 'pixKeyType' | 'pixKey' | 'pixName' | 'pixCity'> {
    const keyText = String(rawKey ?? '').trim();
    const name = pixText(rawName, PIX_NAME_MAX);
    const city = pixText(rawCity, PIX_CITY_MAX);
    if (!keyText) return { pixKeyType: '', pixKey: '', pixName: name, pixCity: city };
    assertDomain(PixKey.isType(rawType), 'Escolha o tipo da chave Pix.');
    const pixKey = PixKey.normalize(rawType, keyText);
    assertDomain(name.length > 0, 'Informe o nome do recebedor do Pix (letras e números, sem símbolos).');
    assertDomain(city.length > 0, 'Informe a cidade do Pix (letras e números, sem símbolos).');
    return { pixKeyType: rawType, pixKey, pixName: name, pixCity: city };
  }

  /** Lido do banco ou de um backup: o que não estiver no formato volta ao padrão, sem recusar o resto. */
  static restore(raw: Partial<Record<keyof AtelierProfileProps, unknown>>): AtelierProfile {
    const phone = PhoneNumber.digits(raw.whatsappPhone);
    const days = Number(raw.quoteValidityDays);
    const percent = Number(raw.depositPercent);
    const signature = signatureText(raw.signature);
    const brandName = brandNameText(raw.brandName);
    let pix: Pick<AtelierProfileProps, 'pixKeyType' | 'pixKey' | 'pixName' | 'pixCity'>;
    try {
      pix = AtelierProfile.pixFields(raw.pixKeyType, raw.pixKey, raw.pixName, raw.pixCity);
    } catch {
      // Chave fora do formato: sem Pix, mas o nome e a cidade continuam.
      pix = AtelierProfile.pixFields('', '', raw.pixName, raw.pixCity);
    }
    return new AtelierProfile({
      brandName: brandName.length <= MAX_BRAND_NAME_LENGTH ? brandName : '',
      whatsappPhone: AtelierProfile.isCompletePhone(phone) ? PhoneNumber.key(phone) : '',
      quoteValidityDays: isInt(days, MIN_QUOTE_VALIDITY_DAYS, MAX_QUOTE_VALIDITY_DAYS) ? days : DEFAULT_QUOTE_VALIDITY_DAYS,
      ...pix,
      depositPercent: isInt(percent, 1, 100) ? percent : DEFAULT_DEPOSIT_PERCENT,
      signature: signature.length <= MAX_SIGNATURE_LENGTH ? signature : ''
    });
  }

  get brandName(): string {
    return this.props.brandName;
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

  get hasPix(): boolean {
    return this.props.pixKey !== '';
  }

  get depositPercent(): number {
    return this.props.depositPercent;
  }

  get signature(): string {
    return this.props.signature;
  }

  /** Pix copia e cola deste valor, ou `null` sem chave cadastrada (ou sem valor). */
  pixCode(amountCents: number, txid: string): string | null {
    if (!this.hasPix || amountCents <= 0) return null;
    return PixPayload.build({ key: this.props.pixKey, name: this.props.pixName, city: this.props.pixCity, amountCents, txid });
  }

  /** O mesmo perfil com alguns campos trocados (validados de novo); o resto não muda. */
  with(changes: Partial<AtelierProfileProps>): AtelierProfile {
    return AtelierProfile.create({ ...this.props, ...changes });
  }

  toProps(): AtelierProfileProps {
    return { ...this.props };
  }
}
