import type { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import type { Order } from './Order';
import { DUE_DATE_TBD_LABEL, type ProductionStatus } from './OrderStatus';

const SMILE = '😊';
const BOX = '📦';
const GEAR = '⚙️';
const CALENDAR = '📅';
const MONEY = '💰';
const CHECK = '✅';
const HOURGLASS = '⏳';
const PRINTER = '🖨️';
const PARTY = '🎉';
const HEART = '💜';

/** Etapas do caminho de uma encomenda, cada uma com o seu roteiro de mensagem. */
export const MESSAGE_STAGES = ['quote', 'followUp', 'approved', 'printing', 'ready', 'delivered', 'charge'] as const;
export type MessageStage = (typeof MESSAGE_STAGES)[number];

export const MESSAGE_STAGE_LABEL: Record<MessageStage, string> = {
  quote: 'Orçamento',
  followUp: 'Retomada',
  approved: 'Aprovado / Na Fila',
  printing: 'Imprimindo',
  ready: 'Pronto',
  delivered: 'Entregue',
  charge: 'Cobrança'
};

export const isMessageStage = (v: unknown): v is MessageStage => MESSAGE_STAGES.includes(v as MessageStage);

/** Que valor vai no Pix deste envio (escolhido na hora; nada fica gravado no pedido). */
export type PixKind = 'deposit' | 'remaining' | 'custom' | 'none';

/** Título da imagem: proposta, cobrança ou só o resumo (sem nada a receber fora do orçamento). */
export type MessageImageTitle = 'ORÇAMENTO' | 'COBRANÇA' | 'PEDIDO';

export interface MessageContext {
  /** Primeiro nome da cliente, para a saudação. */
  firstName: string;
  /** Valor do Pix deste envio; 0 = sem Pix (o texto não fala em código). */
  pixCents: number;
  pixKind: PixKind;
  /** Só no orçamento e na retomada. */
  validUntil: LocalDate | null;
  /** Assinatura do ateliê (vazia = sem). */
  signature: string;
  /** Nome do ateliê (vazio = as frases ficam sem o nome). */
  brandName: string;
}

const STAGE_OF_STATUS: Record<ProductionStatus, MessageStage> = {
  Orçamento: 'quote',
  'Aprovado / Na Fila': 'approved',
  Imprimindo: 'printing',
  Pronto: 'ready',
  Entregue: 'delivered'
};

const isQuote = (stage: MessageStage) => stage === 'quote' || stage === 'followUp';

/** "11/12" (a validade é sempre próxima; o prazo usa a data completa). */
const dayMonth = (date: LocalDate) => date.formatBR().slice(0, 5);

function itemsBlock(order: Order): string {
  const items = order.items;
  if (items.length === 1) return `${BOX} *Item:* ${items[0]!.quantity}x ${items[0]!.description}\n`;
  return `${BOX} *Itens:*\n${items.map((i) => `• ${i.quantity}x ${i.description}: ${i.amount.format()}\n`).join('')}`;
}

const dueLine = (order: Order) => `${CALENDAR} *Previsão/Prazo:* ${order.dueDate?.formatBR() ?? DUE_DATE_TBD_LABEL}\n`;

/** Total, já pago e pendente; quitado; ou só o total (brinde de R$ 0,00 não está "quitado"). */
function paymentBlock(order: Order): string {
  const total = order.total();
  const pending = order.pendingAmount();
  if (pending.isPositive()) {
    const paid = order.paid.isPositive() ? ` (já pago: ${order.paid.format()})` : '';
    return `${MONEY} *Total:* ${total.format()}${paid}\n${MONEY} *Valor pendente:* ${pending.format()}\n`;
  }
  if (order.paymentStatus() === 'Pago Total') return `${CHECK} *Pagamento:* Quitado (${total.format()})\n`;
  return `${MONEY} *Total:* ${total.format()}\n`;
}

/** Frase do Pix: o código vai numa mensagem separada, para a cliente copiar com um toque. */
function pixSentence(ctx: MessageContext, lead = ''): string {
  if (ctx.pixCents <= 0) return '';
  const amount = Money.fromCents(ctx.pixCents).format();
  const what = ctx.pixKind === 'deposit' ? `o sinal é de *${amount}* no Pix` : `o Pix é de *${amount}*`;
  const sentence = lead ? `${lead}, ${what}` : what.charAt(0).toUpperCase() + what.slice(1);
  return `${sentence} (mando o código copia e cola logo abaixo).\n`;
}

/** " na *Ateliê X*" (ou nada, sem nome): o fim das frases que citam o ateliê. */
const atBrand = (ctx: MessageContext, preposition = 'na') => (ctx.brandName ? ` ${preposition} *${ctx.brandName}*` : '');

const signed = (text: string, ctx: MessageContext) => (ctx.signature ? `${text.trimEnd()}\n\n${ctx.signature}` : text.trimEnd());

const ROTEIROS: Record<MessageStage, (order: Order, ctx: MessageContext) => string> = {
  quote(order, ctx) {
    let msg = `Olá, *${ctx.firstName}*! Tudo bem? ${SMILE}\n`;
    msg += `Segue o orçamento do seu pedido${atBrand(ctx)}:\n\n`;
    msg += itemsBlock(order);
    msg += `${MONEY} *Total:* ${order.total().format()}\n`;
    if (order.paid.isPositive()) msg += `${CHECK} *Já recebido:* ${order.paid.format()}\n`;
    msg += dueLine(order);
    if (ctx.validUntil) msg += `${HOURGLASS} Orçamento válido até ${dayMonth(ctx.validUntil)}.\n`;
    msg += '\n';
    msg += pixSentence(ctx, 'Para reservar a vaga na fila') || 'Para reservar a vaga na fila, é só me confirmar por aqui.\n';
    msg += 'Qualquer dúvida estou à disposição!';
    return msg;
  },

  followUp(order, ctx) {
    let msg = `Oi, *${ctx.firstName}*! Tudo bem? ${SMILE}\n`;
    msg += `Passando para saber se você conseguiu ver o orçamento do seu pedido${atBrand(ctx)}:\n\n`;
    msg += itemsBlock(order);
    msg += `${MONEY} *Total:* ${order.total().format()}\n`;
    if (ctx.validUntil) msg += `${HOURGLASS} Orçamento válido até ${dayMonth(ctx.validUntil)}.\n`;
    msg += '\nSe quiser ajustar alguma coisa, é só me falar.\n';
    msg += pixSentence(ctx, 'Para garantir a vaga na fila');
    msg += 'Fico à disposição!';
    return msg;
  },

  approved(order, ctx) {
    let msg = `Oba, *${ctx.firstName}*! Seu pedido está confirmado e já entrou na fila de produção${atBrand(ctx, 'da')} ${CHECK}\n\n`;
    msg += itemsBlock(order);
    msg += order.dueDate ? dueLine(order) : `${CALENDAR} *Previsão/Prazo:* ${DUE_DATE_TBD_LABEL} (te aviso assim que tiver a data)\n`;
    if (order.pendingAmount().isPositive() || order.paid.isPositive()) msg += paymentBlock(order);
    msg += '\n';
    msg += pixSentence(ctx);
    msg += 'Qualquer dúvida estou à disposição!';
    return msg;
  },

  printing(order, ctx) {
    let msg = `Oi, *${ctx.firstName}*! Passando para avisar que o seu pedido já está sendo impresso ${PRINTER}\n\n`;
    msg += itemsBlock(order);
    msg += dueLine(order);
    msg += '\n';
    msg += pixSentence(ctx);
    msg += 'Assim que ficar pronto, te aviso!';
    return msg;
  },

  ready(order, ctx) {
    let msg = `Oi, *${ctx.firstName}*! Seu pedido está pronto! ${PARTY}\n\n`;
    msg += itemsBlock(order);
    msg += paymentBlock(order);
    msg += '\n';
    msg += pixSentence(ctx);
    msg += 'Como prefere: retirar aqui ou combinar a entrega?';
    return msg;
  },

  delivered(order, ctx) {
    let msg = `Oi, *${ctx.firstName}*! Muito obrigada pela encomenda${atBrand(ctx)} ${HEART}\n`;
    msg += 'Espero que tenha gostado! Se puder, depois me manda uma foto: vou adorar ver.\n';
    if (order.pendingAmount().isPositive()) {
      msg += `\n${paymentBlock(order)}`;
      msg += pixSentence(ctx);
    }
    msg += '\nSempre que precisar, é só chamar!';
    return msg;
  },

  charge(order, ctx) {
    let msg = `Olá, *${ctx.firstName}*! Tudo bem? ${SMILE}\n`;
    msg += `Passando para atualizar sobre o seu pedido${atBrand(ctx)}:\n\n`;
    msg += itemsBlock(order);
    msg += `${GEAR} *Status:* ${order.status}\n`;
    msg += dueLine(order);
    msg += paymentBlock(order);
    msg += '\n';
    msg += pixSentence(ctx);
    msg += 'Qualquer dúvida estou à disposição!';
    return msg;
  }
};

/** Serviço de domínio: roteiro de mensagem por etapa, valor sugerido do Pix e o que vai na imagem. */
export const OrderMessages = {
  /** Primeira palavra do nome do cadastro ("Camila Andrade" → "Camila"). */
  firstName(name: string): string {
    return String(name ?? '').trim().split(/\s+/)[0] ?? '';
  },

  /** Etapa do status (aviso ao mudar o status pela troca rápida). */
  stageForStatus(status: ProductionStatus): MessageStage {
    return STAGE_OF_STATUS[status];
  },

  /** Etapa do botão "Cobrar / Avisar" do card: a do status, ou Cobrança quando Pronto/Entregue tem saldo. */
  stageFor(order: Order): MessageStage {
    if (order.pendingAmount().isPositive() && (order.status === 'Pronto' || order.status === 'Entregue')) return 'charge';
    return STAGE_OF_STATUS[order.status];
  },

  /** Sinal sugerido: % do total menos o que já foi pago, sem passar do que falta (zero = já pago). */
  depositFor(order: Order, percent: number): Money {
    const target = order.total().percentage(percent).subtract(order.paid);
    const pending = order.pendingAmount();
    if (!target.isPositive()) return Money.ZERO;
    return target.cents > pending.cents ? pending : target;
  },

  /** Padrões da etapa: imagem e valor do Pix. Sem saldo, nunca há Pix. */
  defaults(stage: MessageStage, order: Order, deposit: Money): { image: boolean; pix: PixKind } {
    const hasBalance = order.pendingAmount().isPositive();
    const depositOr = (fallback: PixKind): PixKind => (deposit.isPositive() ? 'deposit' : fallback);
    switch (stage) {
      case 'quote':
      case 'followUp':
        return { image: true, pix: hasBalance ? depositOr('none') : 'none' };
      case 'approved':
      case 'printing':
        return { image: false, pix: 'none' };
      case 'ready':
        return { image: hasBalance, pix: hasBalance ? 'remaining' : 'none' };
      case 'delivered':
        return { image: false, pix: hasBalance ? 'remaining' : 'none' };
      case 'charge':
        return { image: true, pix: hasBalance ? 'remaining' : 'none' };
    }
  },

  imageTitle(stage: MessageStage, order: Order): MessageImageTitle {
    if (isQuote(stage)) return 'ORÇAMENTO';
    return order.pendingAmount().isPositive() ? 'COBRANÇA' : 'PEDIDO';
  },

  /** A validade só aparece no orçamento e na retomada. */
  showsValidity(stage: MessageStage): boolean {
    return isQuote(stage);
  },

  compose(stage: MessageStage, order: Order, ctx: MessageContext): string {
    return signed(ROTEIROS[stage](order, ctx), ctx);
  }
};
