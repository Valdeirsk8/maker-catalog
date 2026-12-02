/**
 * Link de conversa do WhatsApp com texto pré-preenchido.
 * Telefones com 10+ dígitos recebem o DDI 55 (Brasil) quando ausente.
 */
export function buildWhatsAppUrl(text: string, phone = ''): string {
  const cleanText = String(text ?? '').replace(/\uFFFD/g, '');
  const encoded = encodeURIComponent(cleanText);
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (digits.length >= 10) {
    const fullPhone = digits.startsWith('55') ? digits : `55${digits}`;
    return `https://api.whatsapp.com/send?phone=${fullPhone}&text=${encoded}`;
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
