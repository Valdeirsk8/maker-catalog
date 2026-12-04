import { buildWhatsAppUrl } from '@features/sharing/domain/WhatsAppLink';
import { brl } from './SelectionText';

/**
 * Mensagens prontas da seleção, curtas e sem emojis. Os botões do PDF levam ao
 * WhatsApp DO ATELIÊ (a cliente completa e envia); a legenda vai para a cliente.
 */

/** "L12 - Ideias de Natal": como a lista aparece nas mensagens. */
export function listReference(label: string, title: string): string {
  return `${label} - ${title}`;
}

/** "Quero este": termina em "Quantidade: " na linha de baixo, para a cliente completar. */
export function wantItemMessage(list: string, number: number, productName: string, priceCents: number): string {
  return `Oi! Gostei do item ${number} da lista ${list}: ${productName} - ${brl(priceCents)}.\nQuantidade: `;
}

/** "Gostou de mais de um?". */
export function severalItemsMessage(list: string): string {
  return `Oi! Vi a lista ${list} e gostei dos itens: `;
}

/** "Não achou o que queria? Me chama". */
export function otherOptionsMessage(list: string): string {
  return `Oi! Vi a lista ${list} e queria ver outras opções.`;
}

/**
 * Legenda da conversa com a cliente. Um título "Ideias de …" vira "algumas ideias de …";
 * qualquer outro aparece entre aspas.
 */
export function captionMessage(firstName: string, title: string): string {
  const hello = firstName ? `Oi ${firstName}!` : 'Oi!';
  const what = /^ideias\b/i.test(title) ? `algumas ${title.charAt(0).toLowerCase()}${title.slice(1)}` : `a lista “${title}”`;
  return `${hello} Separei ${what} para você. É só tocar em "Quero este" no que gostar (ou me mandar o número do item).`;
}

/** Link do WhatsApp do ateliê com a mensagem (formato aprovado no teste do §0: api.whatsapp.com). */
export function atelierLink(atelierPhone: string, message: string): string {
  return buildWhatsAppUrl(message, atelierPhone);
}
