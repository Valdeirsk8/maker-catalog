import { describe, expect, it } from 'vitest';
import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import { Order, type OrderProps } from './Order';
import type { OrderItemProps } from './OrderItem';
import { MESSAGE_STAGES, OrderMessages, type MessageContext, type MessageStage } from './OrderMessages';

const day = LocalDate.parse('2026-12-04');
const item = (over: Partial<OrderItemProps> = {}): OrderItemProps => ({
  id: 'i1',
  productId: null,
  description: 'Kit de Colorir',
  quantity: 2,
  amount: Money.fromReais(76),
  addedOn: day,
  ...over
});
const twoItems = [item(), item({ id: 'i2', description: 'Topo de Bolo Dinossauro', quantity: 1, amount: Money.fromReais(32) })];
const order = (over: Partial<OrderProps> = {}) =>
  Order.create({ id: 'o1', customerId: 'c1', items: twoItems, dueDate: null, status: 'Orçamento', paid: Money.ZERO, notes: 'anotação interna', ...over });
const ctx = (over: Partial<MessageContext> = {}): MessageContext => ({ firstName: 'Camila', pixCents: 0, pixKind: 'none', validUntil: null, signature: '', brandName: 'Ateliê Exemplo 3D', ...over });
const nb = (s: string) => s.replace(/\u00a0/g, ' ');
const compose = (stage: MessageStage, o: Order, c: Partial<MessageContext> = {}) => nb(OrderMessages.compose(stage, o, ctx(c)));

describe('OrderMessages: roteiros por etapa', () => {
  it('orçamento: itens, total, validade, sinal no Pix e pedido de confirmação', () => {
    const text = compose('quote', order(), { pixCents: 5400, pixKind: 'deposit', validUntil: LocalDate.parse('2026-12-11') });
    expect(text).toBe(
      [
        'Olá, *Camila*! Tudo bem? 😊',
        'Segue o orçamento do seu pedido na *Ateliê Exemplo 3D*:',
        '',
        '📦 *Itens:*',
        '• 2x Kit de Colorir: R$ 76,00',
        '• 1x Topo de Bolo Dinossauro: R$ 32,00',
        '💰 *Total:* R$ 108,00',
        '📅 *Previsão/Prazo:* A Definir',
        '⏳ Orçamento válido até 11/12.',
        '',
        'Para reservar a vaga na fila, o sinal é de *R$ 54,00* no Pix (mando o código copia e cola logo abaixo).',
        'Qualquer dúvida estou à disposição!'
      ].join('\n')
    );
    expect(text).not.toContain('anotação interna');
  });

  it('orçamento sem Pix (sem chave ou sem saldo) pede só a confirmação; com assinatura no fim', () => {
    const text = compose('quote', order(), { signature: 'Vanessa · Ateliê Exemplo 3D' });
    expect(text).toContain('Para reservar a vaga na fila, é só me confirmar por aqui.');
    expect(text).not.toContain('Pix');
    expect(text.endsWith('Qualquer dúvida estou à disposição!\n\nVanessa · Ateliê Exemplo 3D')).toBe(true);
  });

  it('sem nome do ateliê, as frases que o citam ficam sem ele (e continuam corretas)', () => {
    const none = { brandName: '' };
    expect(compose('quote', order(), none)).toContain('Segue o orçamento do seu pedido:\n');
    expect(compose('followUp', order(), none)).toContain('Passando para saber se você conseguiu ver o orçamento do seu pedido:\n');
    expect(compose('approved', order(), none)).toContain('Seu pedido está confirmado e já entrou na fila de produção ✅');
    expect(compose('delivered', order(), none)).toContain('Muito obrigada pela encomenda 💜');
    expect(compose('charge', order(), none)).toContain('Passando para atualizar sobre o seu pedido:\n');
    expect(compose('approved', order())).toContain('fila de produção da *Ateliê Exemplo 3D* ✅');
    for (const stage of MESSAGE_STAGES) expect(compose(stage, order(), none)).not.toMatch(/\*\s*\*|na \*|da \*/);
  });

  it('um item só aparece sem a lista; o já recebido aparece no orçamento', () => {
    const text = compose('quote', order({ items: [item()], paid: Money.fromReais(20) }));
    expect(text).toContain('📦 *Item:* 2x Kit de Colorir\n');
    expect(text).toContain('✅ *Já recebido:* R$ 20,00');
  });

  it('retomada: sem pressão, com validade e o sinal se houver Pix', () => {
    const text = compose('followUp', order(), { pixCents: 5400, pixKind: 'deposit', validUntil: LocalDate.parse('2026-12-11') });
    expect(text).toContain('Oi, *Camila*!');
    expect(text).toContain('Passando para saber se você conseguiu ver o orçamento');
    expect(text).toContain('Se quiser ajustar alguma coisa, é só me falar.');
    expect(text).toContain('Para garantir a vaga na fila, o sinal é de *R$ 54,00* no Pix');
    expect(compose('followUp', order())).not.toContain('Pix');
  });

  it('aprovado: confirma a vaga e o prazo (ou avisa que a data vem depois)', () => {
    expect(compose('approved', order({ status: 'Aprovado / Na Fila' }))).toContain('*Previsão/Prazo:* A Definir (te aviso assim que tiver a data)');
    const dated = compose('approved', order({ status: 'Aprovado / Na Fila', dueDate: LocalDate.parse('2026-12-20'), paid: Money.fromReais(54) }));
    expect(dated).toContain('Seu pedido está confirmado e já entrou na fila de produção');
    expect(dated).toContain('*Previsão/Prazo:* 20/12/2026');
    expect(dated).toContain('*Total:* R$ 108,00 (já pago: R$ 54,00)');
  });

  it('imprimindo: aviso de início da produção, sem falar em pagamento', () => {
    const text = compose('printing', order({ status: 'Imprimindo' }));
    expect(text).toContain('já está sendo impresso');
    expect(text).not.toContain('Valor pendente');
  });

  it('pronto: retirada ou entrega e o restante no Pix; quitado diz quitado', () => {
    const text = compose('ready', order({ status: 'Pronto', paid: Money.fromReais(54) }), { pixCents: 5400, pixKind: 'remaining' });
    expect(text).toContain('Seu pedido está pronto!');
    expect(text).toContain('*Valor pendente:* R$ 54,00');
    expect(text).toContain('O Pix é de *R$ 54,00* (mando o código copia e cola logo abaixo).');
    expect(text).toContain('retirar aqui ou combinar a entrega?');
    expect(compose('ready', order({ status: 'Pronto', paid: Money.fromReais(108) }))).toContain('*Pagamento:* Quitado (R$ 108,00)');
  });

  it('entregue: agradecimento; o saldo só aparece se houver', () => {
    const paid = compose('delivered', order({ status: 'Entregue', paid: Money.fromReais(108) }));
    expect(paid).toContain('Muito obrigada pela encomenda');
    expect(paid).not.toContain('Total');
    expect(compose('delivered', order({ status: 'Entregue' }), { pixCents: 10800, pixKind: 'remaining' })).toContain('*Valor pendente:* R$ 108,00');
  });

  it('cobrança: a mensagem de antes (status, prazo, total, já pago e pendente) e o Pix', () => {
    const text = compose('charge', order({ status: 'Pronto', paid: Money.fromReais(38) }), { pixCents: 7000, pixKind: 'remaining' });
    expect(text).toContain('Passando para atualizar sobre o seu pedido');
    expect(text).toContain('⚙️ *Status:* Pronto');
    expect(text).toContain('*Total:* R$ 108,00 (já pago: R$ 38,00)');
    expect(text).toContain('*Valor pendente:* R$ 70,00');
    expect(text).toContain('O Pix é de *R$ 70,00*');
  });

  it('brinde de R$ 0,00: nenhuma etapa fala em quitado nem em Pix', () => {
    const gift = order({ items: [item({ amount: Money.ZERO })], status: 'Pronto' });
    for (const stage of MESSAGE_STAGES) {
      const text = compose(stage, gift);
      expect(text, stage).not.toContain('Quitado');
      expect(text, stage).not.toContain('Pix');
    }
  });
});

describe('OrderMessages: etapa, sinal e padrões', () => {
  it('primeiro nome', () => {
    expect(OrderMessages.firstName('  Camila  Andrade ')).toBe('Camila');
    expect(OrderMessages.firstName('Rafa')).toBe('Rafa');
  });

  it('etapa do card: a do status; Pronto ou Entregue com saldo vão para Cobrança', () => {
    expect(OrderMessages.stageFor(order())).toBe('quote');
    expect(OrderMessages.stageFor(order({ status: 'Imprimindo' }))).toBe('printing');
    expect(OrderMessages.stageFor(order({ status: 'Pronto' }))).toBe('charge');
    expect(OrderMessages.stageFor(order({ status: 'Entregue' }))).toBe('charge');
    expect(OrderMessages.stageFor(order({ status: 'Pronto', paid: Money.fromReais(108) }))).toBe('ready');
    expect(OrderMessages.stageForStatus('Pronto')).toBe('ready');
  });

  it('sinal sugerido: % do total menos o já pago, sem passar do que falta', () => {
    expect(OrderMessages.depositFor(order(), 50).cents).toBe(5400);
    expect(OrderMessages.depositFor(order({ paid: Money.fromReais(20) }), 50).cents).toBe(3400);
    expect(OrderMessages.depositFor(order({ paid: Money.fromReais(54) }), 50).cents).toBe(0);
    expect(OrderMessages.depositFor(order(), 100).cents).toBe(10800);
    expect(OrderMessages.depositFor(order({ items: [item({ amount: Money.fromCents(333) })] }), 50).cents).toBe(167);
  });

  it('padrões da tabela: imagem e Pix por etapa; sem saldo nunca há Pix', () => {
    const o = order();
    const deposit = Money.fromReais(54);
    expect(OrderMessages.defaults('quote', o, deposit)).toEqual({ image: true, pix: 'deposit' });
    expect(OrderMessages.defaults('followUp', o, deposit)).toEqual({ image: true, pix: 'deposit' });
    expect(OrderMessages.defaults('approved', o, deposit)).toEqual({ image: false, pix: 'none' });
    expect(OrderMessages.defaults('printing', o, deposit)).toEqual({ image: false, pix: 'none' });
    expect(OrderMessages.defaults('ready', o, deposit)).toEqual({ image: true, pix: 'remaining' });
    expect(OrderMessages.defaults('delivered', o, deposit)).toEqual({ image: false, pix: 'remaining' });
    expect(OrderMessages.defaults('charge', o, deposit)).toEqual({ image: true, pix: 'remaining' });
    // Sinal já pago: o orçamento não sugere Pix.
    expect(OrderMessages.defaults('quote', o, Money.ZERO)).toEqual({ image: true, pix: 'none' });

    const settled = order({ paid: Money.fromReais(108) });
    for (const stage of MESSAGE_STAGES) expect(OrderMessages.defaults(stage, settled, Money.ZERO).pix, stage).toBe('none');
    expect(OrderMessages.defaults('ready', settled, Money.ZERO).image).toBe(false);
  });

  it('título da imagem: ORÇAMENTO no orçamento e na retomada; COBRANÇA só com saldo', () => {
    expect(OrderMessages.imageTitle('quote', order())).toBe('ORÇAMENTO');
    expect(OrderMessages.imageTitle('followUp', order())).toBe('ORÇAMENTO');
    expect(OrderMessages.imageTitle('charge', order())).toBe('COBRANÇA');
    expect(OrderMessages.imageTitle('ready', order({ paid: Money.fromReais(108) }))).toBe('PEDIDO');
    expect(OrderMessages.showsValidity('quote')).toBe(true);
    expect(OrderMessages.showsValidity('ready')).toBe(false);
  });
});
