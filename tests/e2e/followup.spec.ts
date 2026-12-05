import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { brl, launch } from './support';

/**
 * Fase 2 do atendimento guiado: "Cliente aprovou", linha do tempo, validade, "sem resposta"
 * (com o relógio fixado por MAKER_CATALOG_NOW) e Calculadora → Orçamento.
 */
const SHOTS = process.env.MAKER_CATALOG_SHOTS;

let dataDir: string;
let app: ElectronApplication;
let page: Page;

async function start(now: string): Promise<void> {
  ({ app, page } = await launch(dataDir, { MAKER_CATALOG_NOW: now }));
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { openedUrls: string[] };
    g.openedUrls = [];
    shell.openExternal = async (url: string) => void g.openedUrls.push(url);
  });
}

test.beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'maker-catalog-e2e-'));
});

test.afterEach(async () => {
  await app?.close();
  rmSync(dataDir, { recursive: true, force: true });
});

const openedUrls = () => app.evaluate(() => (globalThis as unknown as { openedUrls: string[] }).openedUrls);
const orderCard = (text: string): Locator => page.locator('#orders-list [data-order-id]', { hasText: text });
const preview = () => page.locator('#modal-order-message');

async function shot(name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

async function withPix(): Promise<void> {
  await page.evaluate(() =>
    window.makerCatalog.atelier.saveProfile({
      whatsappPhone: '',
      quoteValidityDays: 7,
      pixKeyType: 'email',
      pixKey: 'meuatelie@gmail.com',
      pixName: 'atelie exemplo 3d',
      pixCity: 'Sinop',
      depositPercent: 50,
      signature: ''
    })
  );
}

/** Orçamento de R$ 108,00 para uma cliente nova, com prazo "A Definir". */
async function quoteFor(name: string, phone: string, paidCents = 0): Promise<void> {
  await page.evaluate(
    ({ name, phone, paidCents }) =>
      window.makerCatalog.orders.save({
        newCustomer: { name, phone, address: '' },
        items: [{ description: 'Kit Dino', quantity: 2, amountCents: 10800 }],
        paidCents,
        dueDate: null,
        status: 'Orçamento',
        notes: 'Rua das Flores, 10'
      }),
    { name, phone, paidCents }
  );
}

async function openOrders(): Promise<void> {
  await page.click('[data-tab="catalogo"]');
  await page.click('[data-tab="pedidos"]');
  await expect(page.locator('#orders-list [data-order-id]').first()).toBeVisible();
}

/** Abre a prévia do card e clica em "Abrir no WhatsApp"; depois fecha a prévia. */
async function sendFromCard(card: Locator, action = 'notify'): Promise<void> {
  await card.locator(`[data-order-action="${action}"]`).click();
  await expect(preview()).toBeVisible();
  const before = (await openedUrls()).length;
  await page.click('#order-message-open');
  await expect.poll(async () => (await openedUrls()).length).toBe(before + 1);
  await expect(page.locator('#order-message-status')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(preview()).toBeHidden();
}

test('"Cliente aprovou": pergunta o prazo, vai para Aprovado / Na Fila e já oferece a cobrança do sinal; tudo na linha do tempo', async () => {
  await start('2026-12-04T14:20');
  await withPix();
  await quoteFor('Bianca Souza', '(11) 97777-1234');
  await openOrders();
  const card = orderCard('Bianca Souza');
  await expect(card.locator('[data-order-action="approve"]')).toBeVisible();
  await expect(card.locator('[data-order-followup]')).toHaveCount(0); // ainda não enviado
  await expect(card.locator('[data-order-action="notify"]')).toHaveText('Enviar orçamento');

  // Enviar o orçamento: o card mostra quando e até quando vale.
  await sendFromCard(card);
  await expect(card.locator('[data-order-followup]')).toHaveText('💬 Enviado em 04/12 14:20 · válido até 11/12');

  // Aprovar: sem prazo, pergunta a data.
  await card.locator('[data-order-action="approve"]').click();
  await expect(page.locator('#modal-approve-order')).toBeVisible();
  await expect(page.locator('#approve-order-question')).toHaveText('Qual o prazo de entrega combinado com Bianca?');
  await expect(page.locator('#approve-order-ok')).toBeDisabled();
  await page.fill('#approve-order-date', '2026-12-12');
  await shot('aprovar-prazo');
  await page.click('#approve-order-ok');

  // Sem o aviso genérico de status: a prévia da cobrança do sinal abre direto.
  await expect(preview()).toBeVisible();
  await expect(page.locator('#order-message-title')).toHaveText('Enviar cobrança');
  await expect(page.locator('#order-message-stage')).toHaveValue('charge');
  await expect(page.locator('#order-message-pix-options [data-pix-kind="deposit"]')).toHaveAttribute('aria-pressed', 'true');
  expect(brl(await page.locator('#order-message-text').inputValue())).toContain('O sinal é de *R$ 54,00* no Pix');
  await expect(page.locator('#toast-container')).toContainText('Pedido aprovado e na fila!');
  await expect(page.locator('#toast-container')).not.toContainText('Avisar');
  await shot('aprovar-cobranca');
  await page.click('#order-message-open');
  await expect.poll(async () => (await openedUrls()).length).toBe(2);
  await page.keyboard.press('Escape');

  await expect(card.locator('[data-order-status]')).toHaveValue('Aprovado / Na Fila');
  await expect(card).toContainText('12/12/2026');
  await expect(card.locator('[data-order-action="approve"]')).toHaveCount(0);
  await expect(card.locator('[data-order-followup]')).toHaveCount(0);
  await expect(card.locator('[data-order-action="notify"]')).toHaveText('Cobrar / Avisar no WhatsApp');

  // Linha do tempo no pedido; mudar o status pelo formulário também entra.
  await card.locator('[data-order-action="edit"]').click();
  await expect(page.locator('#order-timeline-box')).toBeVisible();
  await expect(page.locator('#order-timeline-count')).toHaveText('(3)');
  await expect(page.locator('#order-timeline-last')).toContainText('Último: 04/12 14:20 · Cobrança aberta no WhatsApp · Pix R$');
  await page.click('#order-timeline-box summary');
  expect((await page.locator('#order-timeline li').allTextContents()).map(brl)).toEqual([
    '04/12 14:20 Cobrança aberta no WhatsApp · Pix R$ 54,00',
    '04/12 14:20 Cliente aprovou',
    '04/12 14:20 Orçamento aberto no WhatsApp · Pix R$ 54,00 · válido até 11/12'
  ]);
  await shot('linha-do-tempo');
  await page.selectOption('#order-status', 'Imprimindo');
  await page.click('#order-form button[type="submit"]');
  await expect(page.locator('#modal-order')).toBeHidden();
  await card.locator('[data-order-action="edit"]').click();
  await expect(page.locator('#order-timeline-count')).toHaveText('(4)');
  await expect(page.locator('#order-timeline-last')).toHaveText('Último: 04/12 14:20 · Status mudou para “Imprimindo”');
});

test('"Cliente aprovou" com o sinal já pago e prazo "A Definir": abre o aviso de Aprovado / Na Fila, sem Pix', async () => {
  await start('2026-12-04T14:20');
  await withPix();
  await quoteFor('Paula Lima', '(11) 96666-5555', 5400);
  await openOrders();
  const card = orderCard('Paula Lima');
  await card.locator('[data-order-action="approve"]').click();
  // Desistir não aprova.
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-approve-order')).toBeHidden();
  await expect(card.locator('[data-order-status]')).toHaveValue('Orçamento');

  await card.locator('[data-order-action="approve"]').click();
  await page.click('#approve-order-tbd');
  await expect(preview()).toBeVisible();
  await expect(page.locator('#order-message-stage')).toHaveValue('approved');
  await expect(page.locator('#order-message-pix-options [data-pix-kind="none"]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(card.locator('[data-order-status]')).toHaveValue('Aprovado / Na Fila');
  await expect(card.locator('[data-due-tbd]')).toBeVisible();
});

test('"Cliente aprovou" com prazo já combinado e sem chave Pix: não pergunta a data e, ao cadastrar a chave pela prévia, continua o sinal', async () => {
  await start('2026-12-04T14:20');
  await page.evaluate(() =>
    window.makerCatalog.orders.save({
      newCustomer: { name: 'Marta Reis', phone: '(11) 94444-3333', address: '' },
      items: [{ description: 'Kit Dino', quantity: 2, amountCents: 10800 }],
      paidCents: 0,
      dueDate: '2026-12-20',
      status: 'Orçamento',
      notes: ''
    })
  );
  await openOrders();
  const card = orderCard('Marta Reis');
  await card.locator('[data-order-action="approve"]').click();
  // Prazo já combinado: aprova direto, sem perguntar.
  await expect(preview()).toBeVisible();
  await expect(page.locator('#modal-approve-order')).toBeHidden();
  await expect(page.locator('#order-message-stage')).toHaveValue('charge');
  await expect(page.locator('#order-message-pix-missing')).toBeVisible();

  await page.click('#order-message-pix-missing [data-action="open-atelier"]');
  await expect(page.locator('#modal-atelier')).toBeVisible();
  await page.fill('#atelier-pix-key', '7f3c9a1e7b4d4c8e9a210d5e6f7a9a21');
  await page.fill('#atelier-pix-name', 'atelie exemplo 3d');
  await page.fill('#atelier-pix-city', 'Sinop');
  await page.click('#atelier-form button[type="submit"]');
  await expect(page.locator('#modal-atelier')).toBeHidden();
  // Continua o sinal (50%), não o total.
  await expect(page.locator('#order-message-pix-options [data-pix-kind="deposit"]')).toHaveAttribute('aria-pressed', 'true');
  expect(brl(await page.locator('#order-message-text').inputValue())).toContain('O sinal é de *R$ 54,00* no Pix');
  await page.keyboard.press('Escape');
  await expect(card.locator('[data-order-status]')).toHaveValue('Aprovado / Na Fila');
  await expect(card).toContainText('20/12/2026');
});

test('com MAKER_CATALOG_NOW 3 dias depois do envio: "Orçamentos sem resposta", Retomar conversa e, depois da validade, "Vencido"', async () => {
  await start('2026-12-04T14:20');
  await withPix();
  await quoteFor('Bianca Souza', '(11) 97777-1234');
  await quoteFor('Nunca Enviado', '(11) 95555-4444');
  await openOrders();
  await sendFromCard(orderCard('Bianca Souza'));
  await app.close();

  // Dois dias depois: ainda não.
  await start('2026-12-06T09:00');
  await openOrders();
  await page.selectOption('#filter-order-status', 'Sem resposta');
  await expect(page.locator('#orders-list')).toContainText('Nenhum orçamento sem resposta.');
  await app.close();

  // Três dias depois: aparece, com o selo e o botão de retomar.
  await start('2026-12-07T09:00');
  await openOrders();
  await page.selectOption('#filter-order-status', 'Sem resposta');
  await expect(page.locator('#orders-list [data-order-id]')).toHaveCount(1);
  const card = orderCard('Bianca Souza');
  await expect(card.locator('[data-order-no-reply]')).toHaveText('Sem resposta há 3 dias');
  await expect(card.locator('[data-order-expired]')).toHaveCount(0);
  // O botão do WhatsApp vira "Retomar conversa" (um só no card).
  await expect(card.locator('[data-order-action="follow-up"]')).toHaveText('↻ Retomar conversa');
  await expect(card.locator('[data-order-action="notify"]')).toHaveCount(0);
  await expect(page.locator('#orders-result-info')).toContainText('orçamentos sem resposta');
  await shot('sem-resposta');

  await card.locator('[data-order-action="follow-up"]').click();
  await expect(preview()).toBeVisible();
  await expect(page.locator('#order-message-title')).toHaveText('Retomar conversa');
  await expect(page.locator('#order-message-stage')).toHaveValue('followUp');
  await page.click('#order-message-open');
  await expect.poll(async () => (await openedUrls()).length).toBe(1);
  await page.keyboard.press('Escape');
  // Retomou: a contagem recomeça e o pedido sai do filtro.
  await expect(page.locator('#orders-list')).toContainText('Nenhum orçamento sem resposta.');
  await app.close();

  // Depois da validade da retomada (14/12): "Vencido", só como aviso.
  await start('2026-12-15T09:00');
  await openOrders();
  const later = orderCard('Bianca Souza');
  await expect(later.locator('[data-order-followup]')).toContainText('Enviado em 07/12 09:00 · válido até 14/12');
  await expect(later.locator('[data-order-expired]')).toHaveText('Vencido');
  await expect(later.locator('[data-order-no-reply]')).toHaveText('Sem resposta há 8 dias');
  await expect(orderCard('Nunca Enviado').locator('[data-order-followup]')).toHaveCount(0);
  await later.scrollIntoViewIfNeeded();
  await shot('vencido');
});

test('Calculadora → "Gerar Orçamento": pedido novo em Orçamento, A Definir, uma peça com o preço sugerido e peso/tempo só nas observações', async () => {
  await start('2026-12-04T14:20');
  await page.click('[data-tab="calculadora"]');
  await expect(page.locator('#res-suggested-price')).not.toHaveText('R$ 0,00');
  const suggested = brl(await page.locator('#res-suggested-price').innerText());
  await shot('calculadora');
  await page.click('#calc-create-quote');

  await expect(page.locator('#modal-order')).toBeVisible();
  await expect(page.locator('#tab-btn-pedidos')).toHaveClass(/bg-indigo-600/);
  await expect(page.locator('#order-status')).toHaveValue('Orçamento');
  await expect(page.locator('#order-due-tbd')).toBeChecked();
  const row = page.locator('#order-items [data-item-key]');
  await expect(row).toHaveCount(1);
  await expect(row.locator('[data-item-field="description"]')).toHaveValue('Peça 3D sob encomenda');
  await expect(row.locator('[data-item-field="quantity"]')).toHaveValue('1');
  expect(brl(`R$ ${(await row.locator('[data-item-field="amount"]').inputValue()).replace('.', ',')}`)).toBe(suggested);
  await expect(page.locator('#order-notes')).toHaveValue('Calculadora: 1.5h | 35g PLA');
  await shot('calculadora-orcamento');

  // A descrição é editável; a cliente é escolhida como em qualquer pedido.
  await row.locator('[data-item-field="description"]').fill('Luminária Lua 15 cm');
  await page.fill('#order-customer-search', 'Carla Dias');
  await page.locator('#order-customer-options [role="option"]', { hasText: 'Cadastrar “Carla Dias”' }).click();
  await page.fill('#order-new-customer-phone', '(11) 94444-3333');
  await page.click('#order-form button[type="submit"]');
  await expect(page.locator('#modal-order')).toBeHidden();

  const card = orderCard('Carla Dias');
  await expect(card.locator('[data-order-status]')).toHaveValue('Orçamento');
  await expect(card.locator('[data-due-tbd]')).toBeVisible();
  expect(brl(await card.innerText())).toContain(suggested);
  // As observações nunca vão para a cliente.
  await card.locator('[data-order-action="notify"]').click();
  const text = await page.locator('#order-message-text').inputValue();
  expect(text).toContain('Luminária Lua 15 cm');
  expect(text).not.toContain('PLA');
  expect(text).not.toContain('Calculadora');
});
