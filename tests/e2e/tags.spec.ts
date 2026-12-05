import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { fromSettings, launch } from './support';

/** Pasta das capturas de tela para conferir o visual (opcional). */
const SHOTS = process.env.MAKER_CATALOG_SHOTS;

let dataDir: string;
let app: ElectronApplication;
let page: Page;

test.beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'maker-catalog-e2e-'));
  ({ app, page } = await launch(dataDir));
});

test.afterEach(async () => {
  await app?.close();
  rmSync(dataDir, { recursive: true, force: true });
});

interface SeedProduct {
  id: string;
  name: string;
  category?: string;
  price?: number;
  tags?: string[];
}

/** Substitui os dados por estes produtos, importando um backup pela tela (aceita grafias como "pascoa"). */
async function seed(products: SeedProduct[]): Promise<void> {
  const doc = {
    version: 7,
    isDemo: false,
    products: products.map((p) => ({ id: p.id, name: p.name, category: p.category ?? 'Decoração', price: p.price ?? 20, image: '', desc: '', internal: '', tags: p.tags ?? [] })),
    orders: [],
    transactions: []
  };
  const file = join(dataDir, 'seed.json');
  writeFileSync(file, JSON.stringify(doc));
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [path] })) as typeof dialog.showOpenDialog;
  }, file);
  await fromSettings(page, 'import-backup');
  await page.click('#confirm-ok-btn');
  await expect(page.locator('#toast-container')).toContainText('Backup restaurado com sucesso!');
  await expect(cards()).toHaveCount(products.length);
}

const exitVitrine = () => page.locator('button.vitrine-only.sm\\:inline-flex').click();

const tagsOf = (id: string) => page.evaluate((pid) => window.makerCatalog.catalog.get(pid).then((p) => p?.tags), id);
const card = (id: string) => page.locator(`#catalog-grid [data-product-id="${id}"]`);
const cards = () => page.locator('#catalog-grid [data-product-id]');
const stripChip = (key: string) => page.locator(`#catalog-tag-filters [data-tag-strip][data-tag-filter="${key}"]`);
const chips = () => page.locator('#prod-tags-box [data-tag-chip]');

async function paste(text: string): Promise<void> {
  await page.locator('#prod-tags-input').evaluate((input, value) => {
    const data = new DataTransfer();
    data.setData('text/plain', value);
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}

test('etiquetas no produto: autocompletar, Enter, sugestão, vírgula, colar e texto pendente ao salvar', async () => {
  // Os exemplos vêm etiquetados; o Topo de Bolo fica sem etiqueta de propósito.
  await expect(card('prod_1').locator('[data-card-tags]')).toHaveText(/Lembrancinha\s*Aniversário/);
  await expect(card('prod_3').locator('[data-card-tags]')).toHaveCount(0);
  await expect(page.locator('#catalog-tag-filters [data-tag-untagged]')).toHaveText('Sem etiqueta · 1');

  await card('prod_2').locator('[data-product-action="edit"]').click();
  await expect(chips()).toHaveText([/Infantil/]);

  // Autocompletar ignora acento e maiúscula e mostra a contagem; Enter aplica e não envia o formulário.
  await page.fill('#prod-tags-input', 'LEM');
  await expect(page.locator('#prod-tags-options [role="option"]').first()).toContainText('Lembrancinha');
  await expect(page.locator('#prod-tags-options [role="option"]').first()).toContainText('1 produto');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'tags-product.png') });
  await page.press('#prod-tags-input', 'Enter');
  await expect(page.locator('#modal-product')).toBeVisible();
  await expect(chips()).toHaveText([/Infantil/, /Lembrancinha/]);

  // Sugestão em um clique; as que o produto já tem não aparecem.
  await expect(page.locator('#prod-tags-suggestions [data-tag-suggestion="Infantil"]')).toHaveCount(0);
  await page.click('#prod-tags-suggestions [data-tag-suggestion="Natal"]');
  await expect(chips()).toHaveText([/Infantil/, /Lembrancinha/, /Natal/]);

  // "+ Criar etiqueta" quando não existe igual; Backspace com o campo vazio tira a última.
  await page.fill('#prod-tags-input', 'Dino');
  await expect(page.locator('#prod-tags-options [role="option"]').last()).toHaveText('+ Criar etiqueta “Dino”');
  await page.press('#prod-tags-input', 'Escape');
  await expect(page.locator('#prod-tags-options')).toBeHidden();
  await expect(page.locator('#modal-product')).toBeVisible(); // Esc fecha só a lista
  await page.press('#prod-tags-input', ',');
  await expect(chips()).toHaveText([/Infantil/, /Lembrancinha/, /Natal/, /Dino/]);
  await page.press('#prod-tags-input', 'Backspace');
  await expect(chips()).toHaveText([/Infantil/, /Lembrancinha/, /Natal/]);

  // Texto digitado e não confirmado vira etiqueta ao salvar.
  await page.fill('#prod-tags-input', 'ani');
  await page.click('#product-form button[type="submit"]');
  await expect(page.locator('#modal-product')).toBeHidden();
  expect(await tagsOf('prod_2')).toEqual(['Infantil', 'Lembrancinha', 'Natal', 'ani']);
  // No card: até 3 e "+N" (as outras no tooltip).
  await expect(card('prod_2').locator('[data-tag-filter]')).toHaveText(['Infantil', 'Lembrancinha', 'Natal']);
  await expect(card('prod_2').locator('[data-card-tags-more]')).toHaveText('+1');
  await expect(card('prod_2').locator('[data-card-tags-more]')).toHaveAttribute('title', 'ani');

  // Produto novo: "#natal" vira a grafia existente, "Pascoa" vira a sugestão "Páscoa".
  await page.click('[data-action="new-product"]');
  await page.fill('#prod-name', 'Rena');
  await page.fill('#prod-price', '14');
  await page.fill('#prod-tags-input', '#natal');
  await page.press('#prod-tags-input', ',');
  await page.fill('#prod-tags-input', 'Pascoa');
  await page.press('#prod-tags-input', ',');
  await expect(chips()).toHaveText([/Natal/, /Páscoa/]);
  // Colar uma lista cria várias; repetidas são ignoradas.
  await paste('Natal, Lembrancinha; Infantil');
  await expect(chips()).toHaveText([/Natal/, /Páscoa/, /Lembrancinha/, /Infantil/]);
  // Colar 10: entram as que couberem (até 8) e um aviso explica.
  await paste(Array.from({ length: 10 }, (_, i) => `Tema ${i + 1}`).join('\n'));
  await expect(chips()).toHaveCount(8);
  await expect(page.locator('#prod-tags-warning')).toContainText('Até 8 etiquetas por produto: “Tema 5”');
  await page.click('#product-form button[type="submit"]');
  await expect(page.locator('#modal-product')).toBeHidden();
  const rena = await page.evaluate(() => window.makerCatalog.catalog.list({ search: 'Rena' }).then((list) => list[0]!.tags));
  expect(rena).toEqual(['Natal', 'Páscoa', 'Lembrancinha', 'Infantil', 'Tema 1', 'Tema 2', 'Tema 3', 'Tema 4']);
});

test('corrigir a grafia no único produto com a etiqueta grava a correção', async () => {
  await seed([{ id: 'a', name: 'Anjo', tags: ['natalino'] }]);
  await card('a').locator('[data-product-action="edit"]').click();
  await page.locator('#prod-tags-box [data-tag-remove="0"]').click();
  // A etiqueta que só este produto usa não aparece como existente: Enter cria com a grafia nova.
  await expect(page.locator('#prod-tags-suggestions [data-tag-suggestion="natalino"]')).toHaveCount(0);
  await page.fill('#prod-tags-input', 'Natalino');
  await expect(page.locator('#prod-tags-options [role="option"]')).toHaveText(['+ Criar etiqueta “Natalino”']);
  await page.press('#prod-tags-input', 'Enter');
  await expect(chips()).toHaveText([/Natalino/]);
  // Etiqueta longa demais fica de fora, com aviso.
  await page.fill('#prod-tags-input', 'x'.repeat(31));
  await page.press('#prod-tags-input', ',');
  await expect(page.locator('#prod-tags-warning')).toContainText('passa de 30 caracteres e ficou de fora');
  await page.click('#product-form button[type="submit"]');
  await expect(page.locator('#modal-product')).toBeHidden();
  expect(await tagsOf('a')).toEqual(['Natalino']);
});

test('autocompletar: a etiqueta igual ao texto digitado vem primeiro', async () => {
  await seed([
    ...Array.from({ length: 5 }, (_, i) => ({ id: `n${i}`, name: `Anjo ${i}`, tags: ['Natalino'] })),
    { id: 'r', name: 'Rena', tags: ['Natal'] },
    { id: 'novo', name: 'Sino' }
  ]);
  await card('novo').locator('[data-product-action="edit"]').click();
  await page.fill('#prod-tags-input', 'natal');
  await expect(page.locator('#prod-tags-options [role="option"]')).toHaveText([/Natal\s*1 produto/, /Natalino\s*5 produtos/]);
  await page.press('#prod-tags-input', 'Enter');
  await expect(chips()).toHaveText([/^\s*Natal×$/]);
});

test('autocompletar: sugestão pronta exata antes de etiqueta em uso parecida', async () => {
  await seed([
    ...Array.from({ length: 9 }, (_, i) => ({ id: `n${i}`, name: `Anjo ${i}`, tags: [`Natal ${i + 1}`] })),
    { id: 'novo', name: 'Sino' }
  ]);
  await card('novo').locator('[data-product-action="edit"]').click();
  await page.fill('#prod-tags-input', 'natal');
  await expect(page.locator('#prod-tags-options [role="option"]').first()).toContainText(/Natal\s*sugestão/);
  await page.press('#prod-tags-input', 'Enter');
  await expect(chips()).toHaveText([/^\s*Natal×$/]);
});

test('filtra por etiquetas, "Sem etiqueta", busca e categoria; chips do card e Modo Vitrine', async () => {
  await seed([
    { id: 'rena', name: 'Chaveiro Rena', category: 'Chaveiros', tags: ['Natal', 'Lembrancinha'] },
    { id: 'estrela', name: 'Enfeite Estrela', tags: ['Natal'] },
    { id: 'noel', name: 'Papai Noel Porta-Doces', tags: ['Natal', 'Lembrancinha', 'Infantil', 'Brinde corporativo'] },
    { id: 'topo', name: 'Topo de Bolo' },
    { id: 'dino', name: 'Kit Dino', category: 'Kits', price: 45, tags: ['Infantil'] }
  ]);
  await expect(cards()).toHaveCount(5);
  await expect(page.locator('#catalog-filter-summary')).toBeHidden();
  await expect(stripChip('natal')).toHaveText('Natal · 3');

  // Várias etiquetas: quem tem qualquer uma delas, cada produto uma vez só.
  await stripChip('natal').click();
  await stripChip('infantil').click();
  await expect(cards()).toHaveCount(4);
  for (const id of ['rena', 'estrela', 'noel', 'dino']) await expect(card(id)).toBeVisible(); // noel tem as duas; dino só a 2ª
  await expect(card('topo')).toBeHidden();
  await expect(stripChip('natal')).toHaveAttribute('aria-pressed', 'true');
  await expect(stripChip('infantil')).toHaveAttribute('aria-pressed', 'true');
  // Soma com o preço e com a busca.
  await page.click('#catalog-price-filters [data-price="2000"]');
  await expect(cards()).toHaveCount(3);
  await expect(card('dino')).toBeHidden();
  await page.click('#catalog-price-filters [data-price=""]');
  await page.fill('#catalog-search', 'kit');
  await expect(cards()).toHaveCount(1);
  await expect(card('dino')).toBeVisible();
  await page.fill('#catalog-search', '');
  await expect(cards()).toHaveCount(4);
  await expect(page.locator('#catalog-filter-summary')).toContainText('4 produtos · Limpar filtros');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'tags-filter.png'), fullPage: true });
  // Soma com a categoria e a busca.
  await page.click('.cat-filter-btn[data-cat="Decoração"]');
  await expect(cards()).toHaveCount(2);
  await expect(card('estrela')).toBeVisible();
  await expect(card('noel')).toBeVisible();
  await page.fill('#catalog-search', 'rena');
  await expect(page.locator('#catalog-grid')).toContainText('Nenhum produto combina com esses filtros.');
  await page.locator('#catalog-grid [data-action="clear-catalog-filters"]').click();
  await expect(cards()).toHaveCount(5);
  await expect(page.locator('#catalog-search')).toHaveValue('');
  await expect(page.locator('.cat-filter-btn[data-cat="Todas"]')).toHaveClass(/bg-slate-900/);
  await expect(page.locator('#catalog-filter-summary')).toBeHidden();

  // "Sem etiqueta" e as etiquetas se excluem.
  await stripChip('infantil').click();
  await page.click('#catalog-tag-filters [data-tag-untagged]');
  await expect(cards()).toHaveCount(1);
  await expect(card('topo')).toBeVisible();
  await expect(stripChip('infantil')).toHaveAttribute('aria-pressed', 'false');
  await stripChip('natal').click();
  await expect(page.locator('#catalog-tag-filters [data-tag-untagged]')).toHaveAttribute('aria-pressed', 'false');
  await expect(cards()).toHaveCount(3);
  await page.locator('#catalog-filter-summary [data-action="clear-catalog-filters"]').click();

  // A busca por texto encontra a etiqueta ("natal" acha a Rena).
  await page.fill('#catalog-search', 'natal');
  await expect(card('rena')).toBeVisible();
  await expect(cards()).toHaveCount(3);
  await page.fill('#catalog-search', '');

  // No card: até 3 chips e "+N"; clicar liga e desliga o filtro.
  await expect(card('noel').locator('[data-tag-filter]')).toHaveCount(3);
  await expect(card('noel').locator('[data-card-tags-more]')).toHaveText('+1');
  await card('dino').locator('[data-tag-filter="infantil"]').click();
  await expect(cards()).toHaveCount(2);
  await card('dino').locator('[data-tag-filter="infantil"]').click();
  await expect(cards()).toHaveCount(5);

  // Modo Vitrine: nem chips nem faixa (são organização interna).
  await fromSettings(page, 'toggle-vitrine');
  await expect(page.locator('#catalog-tag-filters')).toBeHidden();
  await expect(card('noel').locator('[data-card-tags]')).toBeHidden();
  await exitVitrine();

  // Tirar a última ocorrência de uma etiqueta filtrada a tira do filtro.
  await stripChip('brinde corporativo').click();
  await expect(cards()).toHaveCount(1);
  await card('noel').locator('[data-product-action="edit"]').click();
  await page.locator('#prod-tags-box [data-tag-remove="3"]').click();
  await page.click('#product-form button[type="submit"]');
  await expect(cards()).toHaveCount(5);
  await expect(stripChip('brinde corporativo')).toHaveCount(0);
  await expect(page.locator('#catalog-filter-summary')).toBeHidden();
});

test('a faixa de etiquetas ocupa uma linha; "Mais (N)" guarda o resto e a marcada sobe para a faixa', async () => {
  const many = Array.from({ length: 20 }, (_, i) => `Ocasião especial ${String(i + 1).padStart(2, '0')}`);
  await seed([
    ...many.map((tag, i) => ({ id: `p${i}`, name: `Peça ${i}`, tags: [tag] })),
    { id: 'extra', name: 'Peça sem etiqueta' }
  ]);
  const strip = page.locator('#catalog-tag-filters');
  const box = await strip.boundingBox();
  expect(box!.height).toBeLessThan(40);
  /** "Mais" e "Sem etiqueta" inteiros dentro da faixa (nada cortado pela direita). */
  const insideStrip = async () => {
    const s = (await strip.boundingBox())!;
    for (const sel of ['[data-tag-more]', '[data-tag-untagged]']) {
      const b = (await strip.locator(sel).boundingBox())!;
      expect(b.x + b.width).toBeLessThanOrEqual(s.x + s.width + 1);
    }
  };
  await insideStrip();
  const more = strip.locator('[data-tag-more]');
  await expect(more).toBeVisible();
  await expect(more).toHaveText(/Mais \(\d+\)/);
  await expect(strip.locator('[data-tag-untagged]')).toBeVisible();
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'tags-strip.png') });

  await more.click();
  const panel = page.locator('#catalog-tag-more-panel');
  await expect(panel).toBeVisible();
  const last = panel.locator('[data-tag-filter]').last();
  const key = await last.getAttribute('data-tag-filter');
  await last.click();
  await expect(panel).toBeHidden();
  await expect(stripChip(key!)).toBeVisible();
  await expect(stripChip(key!)).toHaveAttribute('aria-pressed', 'true');
  await expect(cards()).toHaveCount(1);
  expect((await strip.boundingBox())!.height).toBeLessThan(40);
  // Com um filtro ligado aparece "1 produto · Limpar filtros" na mesma linha, e a faixa se ajusta.
  await expect(page.locator('#catalog-filter-summary')).toBeVisible();
  await insideStrip();
  // O painel "Mais" não sai da tela.
  await strip.locator('[data-tag-more]').click();
  const panelBox = (await panel.boundingBox())!;
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(1366);
  await page.keyboard.press('Escape');

  // Muitas marcadas (OU): as marcadas não cabem numa linha, então a faixa quebra e nada fica cortado.
  for (let i = 0; i < 7; i++) {
    await strip.locator('[data-tag-more]').click();
    await panel.locator('[data-tag-filter]').last().click();
    await expect(panel).toBeHidden();
  }
  await expect(cards()).toHaveCount(8);
  const pressed = strip.locator('[data-tag-strip][aria-pressed="true"]');
  await expect(pressed).toHaveCount(8);
  expect((await strip.boundingBox())!.height).toBeGreaterThan(40);
  const s = (await strip.boundingBox())!;
  for (const chip of [...(await pressed.all()), strip.locator('[data-tag-more]'), strip.locator('[data-tag-untagged]')]) {
    await expect(chip).toBeVisible();
    const b = (await chip.boundingBox())!;
    expect(b.x + b.width).toBeLessThanOrEqual(s.x + s.width + 1);
    expect(b.y + b.height).toBeLessThanOrEqual(s.y + s.height + 1);
  }
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'tags-strip-many.png') });
  // Limpar volta à faixa de uma linha.
  await page.locator('#catalog-filter-summary [data-action="clear-catalog-filters"]').click();
  expect((await strip.boundingBox())!.height).toBeLessThan(40);
});

test('duas etiquetas marcadas sugerem o título "Ideias de Natal e Páscoa" na seleção em PDF', async () => {
  await seed([
    { id: 'rena', name: 'Chaveiro Rena', tags: ['Natal'] },
    { id: 'coelho', name: 'Coelho', tags: ['Páscoa'] },
    { id: 'topo', name: 'Topo de Bolo' }
  ]);
  await stripChip('natal').click();
  await stripChip('pascoa').click();
  await expect(cards()).toHaveCount(2);
  await page.click('[data-action="toggle-selection"]');
  await card('rena').click();
  await card('coelho').click();
  await page.click('#catalog-selection-pdf');
  await expect(page.locator('#modal-selection')).toBeVisible();
  await expect(page.locator('#selection-title')).toHaveValue('Ideias de Natal e Páscoa');
});

test('Selecionar → Etiquetar em lote: novas, ciclo "alguns → todos → nenhum" e o limite de 8', async () => {
  const eight = Array.from({ length: 8 }, (_, i) => `T${i + 1}`);
  await seed([
    { id: 'a', name: 'Rena', tags: ['Natal'] },
    { id: 'b', name: 'Estrela', tags: ['Natal'] },
    { id: 'c', name: 'Anjo' },
    { id: 'd', name: 'Sino' },
    { id: 'cheio', name: 'Cheio de etiquetas', category: 'Kits', tags: eight }
  ]);

  await page.click('[data-action="toggle-selection"]');
  await expect(page.locator('#catalog-selection-bar')).toBeVisible();
  await expect(page.locator('#catalog-selection-tag')).toBeDisabled();
  for (const id of ['a', 'b', 'c', 'd']) await card(id).click();
  await expect(page.locator('#catalog-selection-count')).toHaveText('4 selecionados');
  await expect(page.locator('#catalog-selection-tag')).toHaveText('Etiquetar (4)');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'tags-selection.png') });

  // Etiqueta nova entra nos 4.
  await page.click('#catalog-selection-tag');
  await expect(page.locator('#bulk-tags-title')).toHaveText('Etiquetas dos 4 selecionados');
  await expect(page.locator('[data-bulk-tag="natal"]')).toContainText('2 de 4 (fica como está)');
  await page.fill('#bulk-tags-input', 'Lembrancinha');
  await page.press('#bulk-tags-input', 'Enter');
  await expect(page.locator('[data-bulk-tag="lembrancinha"]')).toContainText('nova: entra nos 4');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'tags-bulk.png') });
  await page.click('#bulk-tags-apply');
  await expect(page.locator('#toast-container')).toContainText('4 produtos atualizados');
  for (const id of ['a', 'b', 'c', 'd']) expect(await tagsOf(id)).toContain('Lembrancinha');

  // "2 de 4" → todos → nenhum (tira dos 4).
  await page.click('#catalog-selection-tag');
  const natal = page.locator('[data-bulk-tag="natal"]');
  await natal.click();
  await expect(natal).toContainText('todos os 4');
  await expect(natal).toHaveAttribute('aria-checked', 'true');
  await natal.click();
  await expect(natal).toHaveAttribute('aria-checked', 'false');
  await natal.click();
  await expect(natal).toContainText('2 de 4'); // volta ao original
  await natal.click();
  await natal.click();
  await page.click('#bulk-tags-apply');
  for (const id of ['a', 'b', 'c', 'd']) expect(await tagsOf(id)).toEqual(['Lembrancinha']);
  await expect(stripChip('natal')).toHaveCount(0);

  // Quem passaria de 8 fica de fora, com aviso antes e depois.
  await page.click('#catalog-select-visible');
  await expect(page.locator('#catalog-selection-count')).toHaveText('5 selecionados');
  await page.click('#catalog-selection-tag');
  await page.fill('#bulk-tags-input', 'Infantil');
  await page.press('#bulk-tags-input', 'Enter');
  await expect(page.locator('#bulk-tags-warning')).toHaveText('1 produto ficaria com mais de 8 etiquetas e não será alterado.');
  await page.click('#bulk-tags-apply');
  await expect(page.locator('#toast-container')).toContainText('4 produtos atualizados · 1 ficou de fora');
  expect(await tagsOf('cheio')).toEqual(eight);
  expect(await tagsOf('a')).toEqual(['Lembrancinha', 'Infantil']);

  // "Selecionar todos os visíveis" respeita o filtro de etiquetas; "Limpar" esvazia a seleção.
  await page.click('#catalog-selection-clear');
  await expect(page.locator('#catalog-selection-count')).toHaveText('0 selecionados');
  await stripChip('infantil').click();
  await expect(page.locator('#catalog-select-visible')).toHaveText('Selecionar todos os visíveis (4)');
  await page.click('#catalog-select-visible');
  await expect(page.locator('#catalog-selection-count')).toHaveText('4 selecionados');
  await expect(card('cheio')).toHaveCount(0);
  await page.locator('#catalog-filter-summary [data-action="clear-catalog-filters"]').click();
  await expect(card('cheio')).toHaveAttribute('aria-checked', 'false');

  // Com 1 selecionado, texto digitado e não confirmado entra ao aplicar.
  await page.click('#catalog-selection-clear');
  await card('c').click();
  await page.click('#catalog-selection-tag');
  await expect(page.locator('#bulk-tags-title')).toHaveText('Etiquetas do produto selecionado');
  await page.locator('[data-bulk-tag="infantil"]').click();
  await expect(page.locator('[data-bulk-tag="infantil"]')).toContainText('sai do selecionado');
  // Uma válida e uma longa demais: a válida entra, a longa avisa.
  await page.fill('#bulk-tags-input', `Anjos, ${'y'.repeat(31)}`);
  await expect(page.locator('#bulk-tags-apply')).toHaveText('Aplicar ao selecionado');
  await page.click('#bulk-tags-apply');
  await expect(page.locator('#toast-container')).toContainText('1 produto atualizado');
  await expect(page.locator('#toast-container')).toContainText('passa de 30 caracteres');
  expect(await tagsOf('c')).toEqual(['Lembrancinha', 'Anjos']);

  // "Sair do modo" volta aos cards normais.
  await page.click('#catalog-selection-exit');
  await expect(page.locator('#catalog-selection-bar')).toBeHidden();
  await expect(card('a').locator('[data-product-action="edit"]')).toBeVisible();

  // Ligar o Modo Vitrine sai do modo seleção.
  await page.click('[data-action="toggle-selection"]');
  await fromSettings(page, 'toggle-vitrine');
  await exitVitrine();
  await expect(page.locator('#catalog-selection-bar')).toBeHidden();
  await expect(card('a').locator('[data-product-action="edit"]')).toBeVisible();
});

test('organizar etiquetas: renomear só a grafia, juntar duplicadas e tirar de todos', async () => {
  await seed([
    { id: 'p1', name: 'Anjo', tags: ['Natalino'] },
    { id: 'p2', name: 'Sino', tags: ['Natalino', 'Natal'] },
    { id: 'p3', name: 'Rena', tags: ['Natal'] },
    { id: 'p4', name: 'Coelho', tags: ['pascoa'] },
    { id: 'p5', name: 'Ovo', tags: ['pascoa', 'Infantil'] }
  ]);
  await stripChip('pascoa').click(); // o filtro sobrevive a mudar só a grafia
  await fromSettings(page, 'open-product-tags');
  const row = (key: string) => page.locator(`#product-tags-list [data-tag-key="${key}"]`);
  await expect(row('pascoa')).toContainText('2 produtos');

  await row('pascoa').locator('[data-tag-rename]').click();
  await row('pascoa').locator('input').fill('Páscoa');
  await row('pascoa').locator('button[type="submit"]').click();
  await expect(row('pascoa')).toContainText('Páscoa');
  expect(await tagsOf('p4')).toEqual(['Páscoa']);
  expect(await tagsOf('p5')).toEqual(['Páscoa', 'Infantil']);

  // Juntar: renomear para um nome que já existe.
  await row('natalino').locator('[data-tag-rename]').click();
  await row('natalino').locator('input').fill('natal');
  await row('natalino').locator('button[type="submit"]').click();
  await expect(page.locator('#confirm-message')).toHaveText('Juntar os 2 produtos de “Natalino” em “Natal”? Quem já tinha as duas fica só com “Natal”.');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'tags-merge.png') });
  await page.click('#confirm-ok-btn');
  await expect(row('natalino')).toHaveCount(0);
  await expect(row('natal')).toContainText('3 produtos');
  expect(await tagsOf('p2')).toEqual(['Natal']);

  // Tirar de todos.
  await row('infantil').locator('[data-tag-remove-all]').click();
  await page.click('#confirm-ok-btn');
  await expect(row('infantil')).toHaveCount(0);
  await page.click('#modal-product-tags [data-action="close-product-tags"] >> nth=-1');
  await expect(stripChip('infantil')).toHaveCount(0);
  await expect(stripChip('pascoa')).toHaveText('✓ Páscoa · 2');
  await expect(cards()).toHaveCount(2);
});
