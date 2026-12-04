import type { Order } from './Order';
import { DUE_DATE_TBD_LABEL } from './OrderStatus';

const SMILE = '\uD83D\uDE0A';
const BOX = '\uD83D\uDCE6';
const GEAR = '\u2699\uFE0F';
const CALENDAR = '\uD83D\uDCC5';
const MONEY = '\uD83D\uDCB0';
const CHECK = '\u2705';

/** Serviço de domínio: mensagem de atualização/cobrança para a cliente. */
export const OrderMessages = {
  statusUpdate(order: Order, clientName: string): string {
    const pending = order.pendingAmount();
    let msg = `Olá *${clientName}*! Tudo bem? ${SMILE}\n`;
    msg += 'Passando para atualizar sobre o seu pedido na *nessadaia Maker 3D*:\n\n';
    msg += `${BOX} *Item:* ${order.quantity}x ${order.item}\n`;
    msg += `${GEAR} *Status:* ${order.status}\n`;
    msg += `${CALENDAR} *Previsão/Prazo:* ${order.dueDate?.formatBR() ?? DUE_DATE_TBD_LABEL}\n`;
    if (pending.isPositive()) {
      msg += `${MONEY} *Valor pendente:* ${pending.format()} (${order.payment})\n`;
    } else {
      msg += `${CHECK} *Pagamento:* Quitado (${order.total.format()})\n`;
    }
    msg += '\nQualquer dúvida estou à disposição!';
    return msg;
  }
};
