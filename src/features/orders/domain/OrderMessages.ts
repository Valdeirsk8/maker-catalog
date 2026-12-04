import type { Order } from './Order';
import { DUE_DATE_TBD_LABEL } from './OrderStatus';

const SMILE = '😊';
const BOX = '📦';
const GEAR = '⚙️';
const CALENDAR = '📅';
const MONEY = '💰';
const CHECK = '✅';

/** Serviço de domínio: mensagem de atualização/cobrança para a cliente. */
export const OrderMessages = {
  statusUpdate(order: Order, clientName: string): string {
    const total = order.total();
    const pending = order.pendingAmount();
    const items = order.items;
    let msg = `Olá *${clientName}*! Tudo bem? ${SMILE}\n`;
    msg += 'Passando para atualizar sobre o seu pedido na *nessadaia Maker 3D*:\n\n';
    if (items.length === 1) {
      msg += `${BOX} *Item:* ${items[0]!.quantity}x ${items[0]!.description}\n`;
    } else {
      msg += `${BOX} *Itens:*\n`;
      for (const item of items) msg += `• ${item.quantity}x ${item.description}: ${item.amount.format()}\n`;
    }
    msg += `${GEAR} *Status:* ${order.status}\n`;
    msg += `${CALENDAR} *Previsão/Prazo:* ${order.dueDate?.formatBR() ?? DUE_DATE_TBD_LABEL}\n`;
    if (pending.isPositive()) {
      const paid = order.paid.isPositive() ? ` (já pago: ${order.paid.format()})` : '';
      msg += `${MONEY} *Total:* ${total.format()}${paid}\n`;
      msg += `${MONEY} *Valor pendente:* ${pending.format()}\n`;
    } else if (order.paymentStatus() === 'Pago Total') {
      msg += `${CHECK} *Pagamento:* Quitado (${total.format()})\n`;
    } else {
      msg += `${MONEY} *Total:* ${total.format()}\n`; // total zero (brinde): não está "quitado"
    }
    msg += '\nQualquer dúvida estou à disposição!';
    return msg;
  }
};
