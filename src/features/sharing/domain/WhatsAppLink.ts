import { PhoneNumber } from '@shared/domain/PhoneNumber';

/**
 * Link de conversa do WhatsApp com texto pré-preenchido.
 * Telefones com 10+ dígitos recebem o DDI 55 (Brasil) quando ausente.
 */
export function buildWhatsAppUrl(text: string, phone = ''): string {
  const cleanText = String(text ?? '').replace(/\uFFFD/g, '');
  const encoded = encodeURIComponent(cleanText);
  // Número nacional (sem o 55): um DDD 55 (RS) com 10 ou 11 dígitos não é confundido com o código do país.
  const national = PhoneNumber.key(phone);
  if (national.length >= 10) {
    return `https://api.whatsapp.com/send?phone=55${national}&text=${encoded}`;
  }
  return `https://api.whatsapp.com/send?text=${encoded}`;
}

/** Nome de arquivo seguro a partir do nome do produto (sem acentos). */
export function toFileSlug(name: string, fallback = 'produto-3d'): string {
  const slug = String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return slug || fallback;
}
