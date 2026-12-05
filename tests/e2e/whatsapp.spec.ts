import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { brl, fromSettings, launch } from './support';

/** Pasta das capturas de tela para conferir o visual (opcional). */
const SHOTS = process.env.MAKER_CATALOG_SHOTS;

let dataDir: string;
let app: ElectronApplication;
let page: Page;

test.beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'maker-catalog-e2e-'));
  ({ app, page } = await launch(dataDir));
  await app.evaluate(({ shell, clipboard }) => {
    const g = globalThis as unknown as { openedUrls: string[] };
    g.openedUrls = [];
    shell.openExternal = async (url: string) => void g.openedUrls.push(url);
    clipboard.clear();
  });
});

test.afterEach(async () => {
  await app?.close();
  rmSync(dataDir, { recursive: true, force: true });
});

const openedUrls = () => app.evaluate(() => (globalThis as unknown as { openedUrls: string[] }).openedUrls);
const clipboardText = () => app.evaluate(({ clipboard }) => clipboard.readText());
const clipboardHasImage = () => app.evaluate(({ clipboard }) => clipboard.has('image/png'));
const textOf = (url: string) => decodeURIComponent(url.split('text=')[1]!);
const orderCard = (text: string): Locator => page.locator('#orders-list [data-order-id]', { hasText: text });
const modal = () => page.locator('#modal-order-message');
const pixChip = (kind: string) => page.locator(`#order-message-pix-options [data-pix-kind="${kind}"]`);

/** CRC-16/CCITT-FALSE, calculado aqui de novo para conferir o código copiado. */
function crcOk(code: string): boolean {
  let crc = 0xffff;
  for (const byte of Buffer.from(code.slice(0, -4), 'utf-8')) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0') === code.slice(-4);
}

/** Dados do ateliê com Pix, pela ponte (o cadastro pela tela tem um teste próprio). */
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
      signature: 'Vanessa · Ateliê Exemplo 3D'
    })
  );
}

async function shot(name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

/** Grava a imagem da prévia em tamanho real (para conferir o visual). */
async function saveImage(name: string): Promise<void> {
  if (!SHOTS) return;
  const src = await page.locator('#order-message-preview').getAttribute('src');
  writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(src!.split(',')[1]!, 'base64'));
}

async function openOrders(): Promise<void> {
  await page.click('[data-tab="pedidos"]');
  await expect(page.locator('#orders-list [data-order-id]').first()).toBeVisible();
}

test('Dados do ateliê: Pix normalizado, aviso de CPF/Celular e "Testar Pix de R$ 0,01"', async () => {
  await fromSettings(page, 'open-atelier');
  await expect(page.locator('#modal-atelier')).toBeVisible();
  // App novo: sem nome do ateliê, e o recebedor do Pix acompanha o nome enquanto não for digitado à parte.
  await expect(page.locator('#atelier-brand-name')).toBeFocused();
  await expect(page.locator('#atelier-pix-name')).toHaveValue('');
  await page.fill('#atelier-brand-name', 'Ateliê Exemplo 3D');
  await expect(page.locator('#atelier-pix-name')).toHaveValue('Ateliê Exemplo 3D');
  await expect(page.locator('#atelier-pix-preview')).toHaveText('No Pix: ATELIE EXEMPLO 3D · —');
  await expect(page.locator('#atelier-deposit')).toHaveValue('50');
  await expect(page.locator('#atelier-pix-test')).toBeDisabled();

  await page.selectOption('#atelier-pix-type', 'cpf');
  await page.fill('#atelier-pix-key', '529.982.247-25');
  await page.fill('#atelier-pix-name', 'Ateliê da Nessa ❤️');
  await page.fill('#atelier-pix-city', 'São José');
  await expect(page.locator('#atelier-pix-preview')).toHaveText('No Pix: ATELIE DA NESSA · SAO JOSE');
  await expect(page.locator('#atelier-pix-warning')).toHaveText('A chave vai em todas as cobranças: prefira chave aleatória, e-mail ou CNPJ.');
  await expect(page.locator('#atelier-pix-error')).toBeHidden();

  // Celular fixo é recusado; o erro aparece ao digitar.
  await page.selectOption('#atelier-pix-type', 'phone');
  await page.fill('#atelier-pix-key', '(66) 3532-9017');
  await expect(page.locator('#atelier-pix-error')).toContainText('Número fixo');
  await expect(page.locator('#atelier-pix-test')).toBeDisabled();

  await page.selectOption('#atelier-pix-type', 'email');
  await page.fill('#atelier-pix-key', 'MeuAtelie@Gmail.com');
  await expect(page.locator('#atelier-pix-warning')).toBeHidden();
  await page.click('#atelier-pix-test');
  await expect(page.locator('#atelier-pix-test-box')).toBeVisible();
  const testCode = (await page.locator('#atelier-pix-test-code').textContent())!;
  expect(testCode).toContain('0119meuatelie@gmail.com');
  expect(testCode).toContain('54040.01');
  expect(testCode).toContain('0507MCTESTE');
  expect(crcOk(testCode)).toBe(true);
  expect(await page.locator('#atelier-pix-test-qr').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThanOrEqual(240);
  await page.click('#atelier-pix-test-copy');
  await expect.poll(clipboardText).toBe(testCode);

  await page.fill('#atelier-deposit', '40');
  await page.fill('#atelier-signature', 'Vanessa · Ateliê Exemplo 3D');
  await shot('atelier-pix');
  await page.click('#atelier-form button[type="submit"]');
  await expect(page.locator('#modal-atelier')).toBeHidden();

  await fromSettings(page, 'open-atelier');
  await expect(page.locator('#atelier-pix-key')).toHaveValue('meuatelie@gmail.com');
  await expect(page.locator('#atelier-pix-name')).toHaveValue('ATELIE DA NESSA');
  await expect(page.locator('#atelier-pix-city')).toHaveValue('SAO JOSE');
  await expect(page.locator('#atelier-deposit')).toHaveValue('40');
  await expect(page.locator('#atelier-signature')).toHaveValue('Vanessa · Ateliê Exemplo 3D');
  // Sem chave, tudo continua funcionando sem Pix.
  await page.fill('#atelier-pix-key', '');
  await page.click('#atelier-form button[type="submit"]');
  expect(await page.evaluate(() => window.makerCatalog.atelier.profile())).toMatchObject({ hasPix: false, depositPercent: 40 });
});

test('orçamento: destinatário na prévia, imagem na área de transferência, Copiar Pix só com o código e a prévia continua aberta', async () => {
  await withPix();
  await page.evaluate(() =>
    window.makerCatalog.orders.save({
      customerId: 'cli_1',
      items: [
        { description: 'Kit de Colorir', quantity: 2, amountCents: 7600 },
        { description: 'Topo de Bolo Dinossauro', quantity: 1, amountCents: 3200 }
      ],
      paidCents: 0,
      dueDate: null,
      status: 'Orçamento',
      notes: 'Anotação interna: cliente pediu desconto'
    })
  );
  await openOrders();
  await orderCard('Topo de Bolo Dinossauro').locator('[data-order-action="notify"]').click();

  await expect(modal()).toBeVisible();
  await expect(page.locator('#order-message-title')).toHaveText('Enviar orçamento');
  await expect(page.locator('#order-message-recipient-name')).toHaveText('Camila Andrade · (11) 98888-7777');
  await expect(page.locator('#order-message-stage')).toHaveValue('quote');
  await expect(pixChip('deposit')).toHaveAttribute('aria-pressed', 'true');
  expect(brl(await pixChip('deposit').textContent())).toBe('Sinal sugerido (50%) · R$ 54,00');
  const text = brl(await page.locator('#order-message-text').inputValue());
  expect(text).toContain('Olá, *Camila*!');
  expect(text).toContain('• 2x Kit de Colorir: R$ 76,00');
  expect(text).toContain('Para reservar a vaga na fila, o sinal é de *R$ 54,00* no Pix');
  expect(text).not.toContain('Anotação interna');
  expect(text.endsWith('Vanessa · Ateliê Exemplo 3D')).toBe(true);
  await expect(page.locator('#order-message-image')).toBeChecked();
  await expect(page.locator('#order-message-howto')).toContainText('1) Abrir no WhatsApp e colar a imagem (Ctrl+V). 2) Copiar Pix');
  await expect.poll(() => page.locator('#order-message-preview').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(720);
  await shot('whatsapp-preview-orcamento');
  await saveImage('imagem-orcamento');

  await page.click('#order-message-open');
  await expect.poll(openedUrls).toHaveLength(1);
  const [url] = await openedUrls();
  expect(url!.startsWith('https://api.whatsapp.com/send?phone=5511988887777&text=')).toBe(true);
  expect(textOf(url!)).toBe(await page.locator('#order-message-text').inputValue());
  expect(await clipboardHasImage()).toBe(true);
  await expect(modal()).toBeVisible();
  await expect(page.locator('#order-message-status')).toContainText('Imagem copiada: cole na conversa com Ctrl+V.');
  await expect(page.locator('#order-message-copy-pix')).toHaveClass(/bg-emerald-600/);
  await expect(page.locator('#order-message-copy-pix')).toHaveCSS('background-color', 'rgb(5, 150, 105)');
  // Com o mouse em cima, o botão destacado continua legível (verde mais escuro, texto branco).
  // (se a prévia se acomodar logo depois de abrir, o mouse é levado de novo até o botão)
  await expect(async () => {
    await page.hover('#order-message-copy-pix');
    await expect(page.locator('#order-message-copy-pix')).toHaveCSS('background-color', 'rgb(4, 120, 87)', { timeout: 1000 });
  }).toPass();
  await page.mouse.move(0, 0);
  await expect(page.locator('#order-message-copy-pix')).toHaveCSS('background-color', 'rgb(5, 150, 105)');
  await shot('whatsapp-preview-aberto');

  await page.click('#order-message-copy-pix');
  await expect.poll(clipboardText).toMatch(/^000201/);
  const code = await clipboardText();
  expect(code).toMatch(/^[\x20-\x7e]+$/); // só o código, sem nenhum outro caractere
  expect(code).toContain('540554.00');
  expect(code).toContain('0119meuatelie@gmail.com');
  expect(code).toContain('5917ATELIE EXEMPLO 3D');
  expect(crcOk(code)).toBe(true);
  await expect(page.locator('#order-message-copy-pix')).not.toHaveClass(/bg-emerald-600/);

  // Trocar o QR (ou a etapa, ou o valor) tira o aviso do passo 1: a imagem copiada já não vale.
  await page.uncheck('#order-message-qr');
  await expect(page.locator('#order-message-status')).toBeHidden();
  await expect.poll(() => page.locator('#order-message-preview').evaluate((img: HTMLImageElement) => img.naturalHeight)).toBeLessThan(700);
  await saveImage('imagem-sem-qr');
  await page.check('#order-message-qr');

  // Desistir de refazer o texto mantém a edição, a etapa e o valor.
  await page.locator('#order-message-text').press('Control+End');
  await page.locator('#order-message-text').pressSequentially(' Fico no aguardo.');
  await page.selectOption('#order-message-stage', 'charge');
  await page.click('#confirm-cancel-btn');
  await expect(page.locator('#order-message-stage')).toHaveValue('quote');
  await expect(page.locator('#order-message-text')).toHaveValue(/Fico no aguardo\.$/);
  await pixChip('none').click();
  await page.click('#confirm-cancel-btn');
  await expect(pixChip('deposit')).toHaveAttribute('aria-pressed', 'true');

  // O valor é escolhido na hora; o texto editado só é refeito depois de confirmar.
  await page.locator('#order-message-text').pressSequentially(' Beijos!');
  await pixChip('remaining').click();
  await expect(page.locator('#modal-confirm')).toBeVisible();
  await page.click('#confirm-ok-btn');
  await expect(pixChip('remaining')).toHaveAttribute('aria-pressed', 'true');
  expect(brl(await page.locator('#order-message-text').inputValue())).toContain('o Pix é de *R$ 108,00*');
  expect(await page.locator('#order-message-text').inputValue()).not.toContain('Beijos!');

  await pixChip('custom').click();
  await page.fill('#order-message-pix-custom', '150');
  await page.locator('#order-message-pix-custom').press('Enter');
  await expect(page.locator('#order-message-pix-warning')).toContainText('maior do que falta receber');
  await page.fill('#order-message-pix-custom', '0');
  await page.locator('#order-message-pix-custom').press('Enter');
  await expect(page.locator('#toast-container')).toContainText('Informe um valor maior que zero para o Pix.');
  // O campo volta ao valor em uso: o que se vê é o que vai.
  await expect(page.locator('#order-message-pix-custom')).toHaveValue('150.00');

  // Digitou outro valor e clicou direto em "Copiar Pix": o valor novo vale antes de copiar.
  await page.fill('#order-message-pix-custom', '30');
  await page.click('#order-message-copy-pix');
  await expect.poll(clipboardText).toContain('540530.00');
  expect(brl(await page.locator('#order-message-text').inputValue())).toContain('o Pix é de *R$ 30,00*');

  // Valor inválido e clique direto num botão: nada é copiado nem aberto, e o campo volta ao valor em uso.
  await page.evaluate(() => window.makerCatalog.sharing.copyText('marcador'));
  const opened = (await openedUrls()).length;
  await page.fill('#order-message-pix-custom', '0');
  await page.click('#order-message-copy-pix');
  await expect(page.locator('#toast-container')).toContainText('Informe um valor maior que zero para o Pix.');
  await expect(page.locator('#order-message-pix-custom')).toHaveValue('30.00');
  await page.fill('#order-message-pix-custom', '');
  await page.click('#order-message-open');
  await expect(page.locator('#order-message-pix-custom')).toHaveValue('30.00');
  expect(await clipboardText()).toBe('marcador');
  expect(await openedUrls()).toHaveLength(opened);

  // Texto editado, outro valor e clique direto: desistir de refazer o texto também cancela a cópia.
  await page.locator('#order-message-text').press('Control+End');
  await page.locator('#order-message-text').pressSequentially(' Até já!');
  await page.fill('#order-message-pix-custom', '25');
  await page.click('#order-message-copy-pix');
  await page.click('#confirm-cancel-btn');
  await expect(page.locator('#order-message-pix-custom')).toHaveValue('30.00');
  await expect(page.locator('#order-message-text')).toHaveValue(/Até já!$/);
  expect(await clipboardText()).toBe('marcador');

  await page.click('#order-message-copy-text');
  await expect.poll(clipboardText).toBe(await page.locator('#order-message-text').inputValue());
  await page.keyboard.press('Escape');
  await expect(modal()).toBeHidden();
});

test('aviso ao mudar o status pela troca rápida: abre a prévia no roteiro Pronto com o restante no Pix', async () => {
  await withPix();
  await openOrders();
  // Camila: Imprimindo, R$ 76,00 com R$ 38,00 pagos.
  await orderCard('Camila Andrade').locator('[data-order-status]').selectOption('Pronto');
  const toast = page.locator('#toast-container [role="status"]');
  await expect(toast).toContainText('Status atualizado para “Pronto”. Avisar Camila no WhatsApp?');
  await expect(toast).toHaveCSS('opacity', '1');
  await shot('whatsapp-aviso-status');

  // Mudar vários status em sequência não empilha avisos.
  await orderCard('Rafael Costa').locator('[data-order-status]').selectOption('Imprimindo');
  await expect(page.locator('#toast-container [role="status"]', { hasText: 'Rafael' })).toBeVisible();
  await expect(page.locator('#toast-container [role="status"]', { hasText: 'Camila' })).toHaveCount(0);
  await orderCard('Camila Andrade').locator('[data-order-status]').selectOption('Imprimindo');
  await orderCard('Camila Andrade').locator('[data-order-status]').selectOption('Pronto');
  await page.locator('#toast-container [role="status"]', { hasText: 'Camila' }).getByRole('button', { name: 'Avisar no WhatsApp' }).click();

  await expect(modal()).toBeVisible();
  await expect(page.locator('#order-message-stage')).toHaveValue('ready');
  await expect(pixChip('remaining')).toHaveAttribute('aria-pressed', 'true');
  expect(brl(await pixChip('remaining').textContent())).toBe('Restante · R$ 38,00');
  expect(brl(await page.locator('#order-message-text').inputValue())).toContain('Seu pedido está pronto!');
  await expect(page.locator('#order-message-image')).toBeChecked();
  await expect.poll(() => page.locator('#order-message-preview').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(720);
  await saveImage('imagem-cobranca');
  await page.click('[data-action="close-order-message"] >> nth=-1');
  await expect(modal()).toBeHidden();

  // O aviso some sozinho (cerca de 8 s).
  await orderCard('Juliana Mendes').locator('[data-order-status]').selectOption('Entregue');
  await expect(page.locator('#toast-container [role="status"]', { hasText: 'Juliana' })).toBeVisible();
  await expect(page.locator('#toast-container [role="status"]', { hasText: 'Juliana' })).toHaveCount(0, { timeout: 12_000 });

  // Pelo formulário do pedido, não há aviso.
  await orderCard('Rafael Costa').locator('[data-order-action="edit"]').click();
  await page.selectOption('#order-status', 'Pronto');
  await page.click('#order-form button[type="submit"]');
  await expect(page.locator('#modal-order')).toBeHidden();
  await expect(page.locator('#toast-container [data-toast-action]')).toHaveCount(0);
});

test('cliente sem WhatsApp: abrir fica desativado, as cópias funcionam e "Editar cliente" libera', async () => {
  await withPix();
  await page.evaluate(async () => {
    const bia = await window.makerCatalog.customers.save({ name: 'Bia Souza', phone: '', address: '' });
    await window.makerCatalog.orders.save({ customerId: bia.id, items: [{ description: 'Luminária Lua', quantity: 1, amountCents: 5000 }], paidCents: 0, dueDate: null, status: 'Imprimindo', notes: '' });
  });
  await openOrders();

  // Sem WhatsApp, a troca rápida só confirma o status (sem o botão).
  await orderCard('Bia Souza').locator('[data-order-status]').selectOption('Pronto');
  await expect(page.locator('#toast-container')).toContainText('Status atualizado para "Pronto"!');
  await expect(page.locator('#toast-container [data-toast-action]')).toHaveCount(0);

  await orderCard('Bia Souza').locator('[data-order-action="notify"]').click();
  await expect(page.locator('#order-message-title')).toHaveText('Enviar cobrança');
  await expect(page.locator('#order-message-open')).toBeDisabled();
  await expect(page.locator('#order-message-no-phone')).toBeVisible();
  await expect(page.locator('#order-message-howto')).toContainText('use os botões de copiar');
  await expect(page.locator('#order-message-recipient-name')).toHaveText('Bia Souza');
  await shot('whatsapp-sem-telefone');

  await page.click('#order-message-copy-text');
  await expect.poll(clipboardText).toBe(await page.locator('#order-message-text').inputValue());
  await page.click('#order-message-copy-pix');
  await expect.poll(clipboardText).toMatch(/^000201.*540550\.00/);
  await page.click('#order-message-copy-image');
  await expect.poll(clipboardHasImage).toBe(true);

  await page.click('#order-message-edit-customer');
  await expect(page.locator('#modal-customer')).toBeVisible();
  await page.fill('#customer-phone', '(66) 99632-9017');
  await page.click('#customer-form button[type="submit"]');
  await expect(page.locator('#modal-customer')).toBeHidden();
  await expect(page.locator('#order-message-open')).toBeEnabled();
  await expect(page.locator('#order-message-recipient-name')).toHaveText('Bia Souza · (66) 99632-9017');
  await page.click('#order-message-open');
  await expect.poll(openedUrls).toHaveLength(1);
  expect((await openedUrls())[0]).toContain('phone=5566996329017');
});

test('sem chave a prévia avisa e o atalho cadastra o Pix; quitado e brinde de R$ 0,00 não oferecem Pix', async () => {
  await openOrders();
  await orderCard('Camila Andrade').locator('[data-order-action="notify"]').click();
  await expect(page.locator('#order-message-stage')).toHaveValue('printing');
  await page.selectOption('#order-message-stage', 'charge');
  await expect(page.locator('#order-message-pix-missing')).toBeVisible();
  await expect(page.locator('#order-message-copy-pix')).toBeHidden();
  expect(await page.locator('#order-message-text').inputValue()).not.toContain('Pix');
  await shot('whatsapp-sem-chave');

  await page.click('#order-message-pix-missing [data-action="open-atelier"]');
  await expect(page.locator('#modal-atelier')).toBeVisible();
  await page.fill('#atelier-pix-key', '7f3c9a1e7b4d4c8e9a210d5e6f7a9a21');
  await page.fill('#atelier-pix-city', 'Sinop');
  // Com chave, o recebedor é obrigatório (não há nome padrão): o nome do ateliê o preenche.
  await expect(page.locator('#atelier-pix-error')).toContainText('nome do recebedor');
  await page.fill('#atelier-brand-name', 'Ateliê Exemplo 3D');
  await expect(page.locator('#atelier-pix-name')).toHaveValue('Ateliê Exemplo 3D');
  await expect(page.locator('#atelier-pix-error')).toBeHidden();
  await page.click('#atelier-form button[type="submit"]');
  await expect(page.locator('#modal-atelier')).toBeHidden();
  await expect(modal()).toBeVisible();
  await expect(pixChip('remaining')).toHaveAttribute('aria-pressed', 'true');
  expect(brl(await page.locator('#order-message-text').inputValue())).toContain('O Pix é de *R$ 38,00*');
  await page.click('#order-message-copy-pix');
  await expect.poll(clipboardText).toContain('7f3c9a1e-7b4d-4c8e-9a21-0d5e6f7a9a21');
  await page.keyboard.press('Escape');

  // Juliana: Pronto e quitado. Brinde: total R$ 0,00.
  await page.evaluate(() =>
    window.makerCatalog.orders.save({ customerId: 'cli_2', items: [{ description: 'Brinde chaveiro', quantity: 1, amountCents: 0 }], paidCents: 0, dueDate: null, status: 'Pronto', notes: '' })
  );
  await page.click('[data-tab="catalogo"]');
  await openOrders();
  for (const name of ['Juliana Mendes', 'Brinde chaveiro']) {
    await orderCard(name).locator('[data-order-action="notify"]').click();
    await expect(page.locator('#order-message-pix-none')).toBeVisible();
    await expect(page.locator('#order-message-pix-options [data-pix-kind]')).toHaveCount(0);
    await expect(page.locator('#order-message-copy-pix')).toBeHidden();
    expect(await page.locator('#order-message-text').inputValue(), name).not.toMatch(/Pix|Quitado \(R\$ 0,00\)/);
    await page.keyboard.press('Escape');
  }
});

test('a imagem cresce com os itens; acima de 8, as linhas ficam compactas', async () => {
  await withPix();
  const heightFor = async (count: number) => {
    const description = `Pedido de ${count} itens`;
    await page.evaluate(
      ({ count, description }) =>
        window.makerCatalog.orders.save({
          customerId: 'cli_2',
          items: Array.from({ length: count }, (_, i) => ({ description: i === 0 ? description : `Chaveiro modelo ${i} com um nome bem comprido para cortar`, quantity: i + 1, amountCents: 1000 + i })),
          paidCents: 0,
          dueDate: null,
          status: 'Orçamento',
          notes: ''
        }),
      { count, description }
    );
    await page.click('[data-tab="catalogo"]');
    await openOrders();
    await orderCard(description).locator('[data-order-action="notify"]').click();
    const preview = page.locator('#order-message-preview');
    await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(720);
    const height = await preview.evaluate((img: HTMLImageElement) => img.naturalHeight);
    await saveImage(`imagem-${count}-itens`);
    // O texto lista todos os itens, mesmo com a imagem compacta.
    expect((await page.locator('#order-message-text').inputValue()).match(/^• /gm)).toHaveLength(count);
    await page.keyboard.press('Escape');
    return height;
  };
  const [eight, nine, twelve] = [await heightFor(8), await heightFor(9), await heightFor(12)];
  expect(nine).toBeLessThan(eight); // compacta a partir do 9º item
  expect(twelve).toBeGreaterThan(nine);
});
