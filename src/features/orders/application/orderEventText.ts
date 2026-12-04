import { isMessageStage, type MessageStage } from '../domain/OrderMessages';
import type { OrderEvent } from '../domain/OrderEvent';

/** O app sabe só que a conversa foi aberta (não se a mensagem saiu): por isso "aberto". */
const OPENED: Record<MessageStage, string> = {
  quote: 'Orçamento aberto no WhatsApp',
  followUp: 'Retomada da conversa aberta no WhatsApp',
  approved: 'Aviso de aprovação aberto no WhatsApp',
  printing: 'Aviso de impressão aberto no WhatsApp',
  ready: 'Aviso de pronto aberto no WhatsApp',
  delivered: 'Aviso de entrega aberto no WhatsApp',
  charge: 'Cobrança aberta no WhatsApp'
};

/** "Orçamento aberto no WhatsApp · Pix R$ 54,00 · válido até 11/12". */
export function orderEventText(event: OrderEvent): string {
  if (event.kind === 'approved') return 'Cliente aprovou';
  if (event.kind === 'status_changed') return `Status mudou para “${event.stage ?? ''}”`;
  const parts = [isMessageStage(event.stage) ? OPENED[event.stage] : 'Conversa aberta no WhatsApp'];
  if (event.amount?.isPositive()) parts.push(`Pix ${event.amount.format()}`);
  if (event.validUntil) parts.push(`válido até ${event.validUntil.formatBR().slice(0, 5)}`);
  return parts.join(' · ');
}
