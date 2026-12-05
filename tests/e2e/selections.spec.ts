import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { brl, fromSettings, launch } from './support';

/** Pasta das capturas de tela para conferir o visual (opcional). */
const SHOTS = process.env.MAKER_CATALOG_SHOTS;

let dataDir: string;
let folder: string;
let app: ElectronApplication;
let page: Page;

test.beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'maker-catalog-e2e-'));
  folder = join(dataDir, 'Seleções');
  ({ app, page } = await launch(dataDir, { MAKER_CATALOG_SELECTIONS_DIR: folder }));
  // Captura o que o app abriria fora dele: links do WhatsApp, a pasta e o PDF.
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { opened: { kind: string; target: string }[] };
    g.opened = [];
    shell.openExternal = async (url: string) => void g.opened.push({ kind: 'link', target: url });
    shell.showItemInFolder = (path: string) => void g.opened.push({ kind: 'folder', target: path });
    shell.openPath = async (path: string) => (g.opened.push({ kind: 'pdf', target: path }), '');
  });
});

test.afterEach(async () => {
  await app?.close();
  rmSync(dataDir, { recursive: true, force: true });
});

const opened = () => app.evaluate(() => (globalThis as unknown as { opened: { kind: string; target: string }[] }).opened);
const card = (id: string) => page.locator(`#catalog-grid [data-product-id="${id}"]`);
const drawerCard = (label: string) => page.locator('#selections-list [data-selection]', { hasText: label });

interface SeedProduct {
  id: string;
  name: string;
  price: number;
  image?: string;
  category?: string;
  tags?: string[];
  internal?: string;
}

/** Substitui os dados por estes produtos, importando um backup pela tela. */
async function seed(products: SeedProduct[]): Promise<void> {
  const doc = {
    version: 8,
    isDemo: false,
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category ?? 'Decoração',
      price: p.price,
      image: p.image ?? '',
      desc: `Descrição de ${p.name}`,
      internal: p.internal ?? '',
      tags: p.tags ?? []
    })),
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
  await expect(page.locator('#catalog-grid [data-product-id]')).toHaveCount(products.length);
}

/** Fotos grandes de verdade (JPEG de câmera, ~1 MB cada), feitas num canvas com ruído. */
async function bigPhotos(n: number): Promise<string[]> {
  return page.evaluate((count) => {
    const photos: string[] = [];
    for (let k = 0; k < count; k++) {
      const canvas = document.createElement('canvas');
      canvas.width = 1600;
      canvas.height = 1200;
      const ctx = canvas.getContext('2d')!;
      const img = ctx.createImageData(1600, 1200);
      for (let i = 0; i < img.data.length; i += 4) {
        img.data[i] = (i * 7 + k * 40) % 256 ^ (Math.random() * 90);
        img.data[i + 1] = (Math.random() * 255) | 0;
        img.data[i + 2] = (k * 30 + (i % 1600)) % 256;
        img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      photos.push(canvas.toDataURL('image/jpeg', 0.92));
    }
    return photos;
  }, n);
}

/** Lê o PDF gravado: páginas, tamanho de cada uma e os links (/URI). */
function readPdf(path: string) {
  const raw = readFileSync(path).toString('latin1');
  const pages = raw.match(/\/Type\s*\/Page\b/g)?.length ?? 0;
  const boxes = [...raw.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const uris = [...raw.matchAll(/\/URI\s*\(([^)]*)\)/g)].map((m) => m[1]!);
  return { pages, boxes, uris, size: statSync(path).size, text: raw };
}

async function selectInOrder(ids: string[]): Promise<void> {
  await page.click('[data-action="toggle-selection"]');
  for (const id of ids) await card(id).click();
}

test('gera o PDF da seleção: formato do celular, links do ateliê, até 1,5 MB com 8 fotos; depois abre conversa, pasta e PDF', async () => {
  const photos = await bigPhotos(8);
  const names = ['Rena', 'Estrela', 'Anjo', 'Sino', 'Guirlanda', 'Bola', 'Presépio', 'Árvore'];
  await seed(
    names.map((name, i) => ({ id: `p${i + 1}`, name, price: 14 + i * 4, image: photos[i], tags: ['Natal'], internal: 'SEGREDO-INTERNO 35min' }))
  );
  expect(photos[0]!.length).toBeGreaterThan(500_000);

  // Filtro de preço (vale fora do modo seleção) e etiqueta única → título sugerido "Ideias de Natal".
  await page.click('#catalog-price-filters [data-price="2000"]');
  await expect(page.locator('#catalog-grid [data-product-id]')).toHaveCount(2);
  await page.click('#catalog-price-filters [data-price=""]');
  await page.click('#catalog-tag-filters [data-tag-strip][data-tag-filter="natal"]');

  // A ordem em que são marcados é a numeração do PDF.
  await selectInOrder(['p3', 'p1', 'p2', 'p4', 'p5', 'p6', 'p7', 'p8']);
  await expect(page.locator('#catalog-selection-count')).toHaveText('8 selecionados');
  expect(brl(await page.locator('#catalog-selection-range').textContent())).toBe('na ordem em que foram marcados · R$ 14 a R$ 42');
  await expect(page.locator('#catalog-selection-pdf')).toHaveText('Gerar PDF (8)');
  await expect(card('p3').locator('[data-select-order]')).toHaveText('1');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'selection-bar.png') });
  // Abrir "Etiquetar" no meio não muda a ordem marcada.
  await page.click('#catalog-selection-tag');
  await page.click('[data-action="close-bulk-tags"] >> nth=0');
  await expect(card('p3').locator('[data-select-order]')).toHaveText('1');
  await expect(card('p1').locator('[data-select-order]')).toHaveText('2');
  await page.click('#catalog-selection-pdf');

  // Modal: título sugerido já selecionado, itens numerados, e o WhatsApp do ateliê pedido uma vez.
  await expect(page.locator('#modal-selection')).toBeVisible();
  await expect(page.locator('#selection-title')).toHaveValue('Ideias de Natal');
  await expect(page.locator('#selection-subtitle')).toHaveText('8 produtos · 1 por página');
  await expect(page.locator('#selection-items li')).toHaveCount(8);
  await expect(page.locator('#selection-items li').first()).toContainText('1Anjo');
  await expect(page.locator('#selection-atelier-phone')).toBeVisible();
  await page.fill('#selection-recipient', 'Camila Souza');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'selection-modal.png') });

  // Sem número completo, não gera.
  await page.fill('#selection-atelier-phone', '9123');
  await page.click('#selection-generate');
  await expect(page.locator('#toast-container')).toContainText('Informe o WhatsApp do ateliê completo, com DDD.');
  await expect(page.locator('#selection-form')).toBeVisible();
  await page.fill('#selection-atelier-phone', '(11) 91234-5678');
  await page.click('#selection-generate');

  // Tela pronta: nome legível, páginas, e o modo seleção desligado.
  await expect(page.locator('#selection-title-heading')).toHaveText('Seleção L1 pronta', { timeout: 30_000 });
  await expect(page.locator('#selection-file-name')).toHaveText('Ideias de Natal - Camila - L1.pdf');
  await expect(page.locator('#selection-file-info')).toContainText('10 páginas');
  await expect(page.locator('#catalog-selection-bar')).toBeHidden();
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'selection-ready.png') });

  const pdfPath = join(folder, 'Ideias de Natal - Camila - L1.pdf');
  if (SHOTS) copyFileSync(pdfPath, join(SHOTS, 'selection-8.pdf'));
  const pdf = readPdf(pdfPath);
  expect(pdf.pages).toBe(10); // capa + 8 produtos + página final, sem página em branco
  expect(pdf.boxes).toHaveLength(10);
  for (const [w, h] of pdf.boxes) {
    expect(Math.abs(w! - 306)).toBeLessThanOrEqual(2); // 108 mm
    expect(Math.abs(h! - 544)).toBeLessThanOrEqual(2); // 192 mm
  }
  expect(pdf.size).toBeLessThanOrEqual(1.5 * 1024 * 1024);
  // 8 "Quero este" + "Escolher vários" + "Falar com o ateliê", todos para o WhatsApp do ateliê.
  expect(pdf.uris).toHaveLength(10);
  for (const uri of pdf.uris) expect(uri.startsWith('https://api.whatsapp.com/send?phone=5511912345678&text=')).toBe(true);
  const first = decodeURIComponent(pdf.uris.find((u) => u.includes('item%201%20'))!.split('&text=')[1]!);
  expect(first).toBe('Oi! Gostei do item 1 da lista L1 - Ideias de Natal: Anjo - R$ 22,00.\nQuantidade: ');
  expect(pdf.text).not.toContain('SEGREDO');
  expect(pdf.text).not.toContain('Souza');

  // O WhatsApp do ateliê ficou salvo nos Dados do ateliê.
  expect(await page.evaluate(() => window.makerCatalog.atelier.profile())).toMatchObject({ whatsappPhone: '11912345678', quoteValidityDays: 7 });

  // Abrir conversa (sem cliente cadastrada: só o texto), Mostrar na pasta e Abrir PDF.
  await expect(page.locator('#selection-open-chat')).toHaveText('Abrir conversa com Camila');
  await page.click('#selection-open-chat');
  await page.click('#selection-show-folder');
  await page.click('#selection-open-pdf');
  const actions = await opened();
  expect(actions.map((a) => a.kind)).toEqual(['link', 'folder', 'pdf']);
  expect(decodeURIComponent(actions[0]!.target)).toBe(
    'https://api.whatsapp.com/send?text=Oi Camila! Separei algumas ideias de Natal para você. É só tocar em "Quero este" no que gostar (ou me mandar o número do item).'
  );
  expect(actions[1]!.target).toBe(pdfPath);
  expect(actions[2]!.target).toBe(pdfPath);
});

/** Quantas fotos diferentes o PDF tem (a mesma foto na capa e na página do produto conta uma vez). */
const photosIn = (path: string) => readPdf(path).text.match(/\/Subtype\s*\/Image\b/g)?.length ?? 0;

/** A cor do canto de cima, à esquerda, de cada foto JPEG do PDF (decodificada pelo Chromium do app). */
async function photoCorners(path: string): Promise<number[][]> {
  const raw = readFileSync(path).toString('latin1');
  const jpegs = [...raw.matchAll(/\/DCTDecode[^>]*>>\s*stream\r?\n/g)].map((m) => {
    const start = m.index! + m[0].length;
    return Buffer.from(raw.slice(start, raw.indexOf('endstream', start)), 'latin1').toString('base64');
  });
  return page.evaluate(async (list) => {
    const corners: number[][] = [];
    for (const base64 of list) {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))]));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(bitmap, 0, 0);
      corners.push([...ctx.getImageData(2, 2, 1, 1).data.slice(0, 3)]);
    }
    return corners;
  }, jpegs);
}

interface TestPhoto {
  /** Formato pedido ao canvas: o "computador" grava JPEG; a internet manda de tudo. */
  type: 'image/jpeg' | 'image/webp' | 'image/png';
  /** Cor da foto (cada produto tem a sua, para o PDF não juntar duas iguais). */
  hue: number;
  /** PNG com fundo transparente, como os recortes de produto das lojas. */
  transparent?: boolean;
}

/** Fotos de 900 × 700 em data URL, de cores diferentes. */
async function photosOf(list: TestPhoto[]): Promise<string[]> {
  return page.evaluate((items) => {
    return items.map(({ type, hue, transparent }) => {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 700;
      const ctx = canvas.getContext('2d')!;
      if (!transparent) {
        ctx.fillStyle = `hsl(${hue}, 60%, 85%)`;
        ctx.fillRect(0, 0, 900, 700);
      }
      ctx.fillStyle = `hsl(${hue}, 70%, 40%)`;
      ctx.beginPath();
      ctx.arc(450, 350, 250, 0, Math.PI * 2);
      ctx.fill();
      return canvas.toDataURL(type, 0.8);
    });
  }, list);
}

/**
 * Fotos "da internet" sem depender da internet: o app pede a um IP de documentação
 * (203.0.113.x, público e que nunca existe de verdade) e o teste responde no lugar
 * do servidor, pela mesma rede do Chromium que o app usa.
 */
async function serveOnline(files: Record<string, string>): Promise<void> {
  await app.evaluate(({ protocol }, served) => {
    protocol.handle('https', (request) => {
      const url = new URL(request.url);
      if (url.hostname !== '203.0.113.10') return new Response('fora do teste', { status: 502 });
      const path = url.pathname;
      const target = served[path];
      if (!target) return new Response('não existe', { status: 404, headers: { 'content-type': 'text/html' } });
      if (!target.startsWith('data:')) return new Response(null, { status: 302, headers: { location: target } });
      const [head, base64] = target.split(',');
      return new Response(Buffer.from(base64!, 'base64'), { headers: { 'content-type': head!.slice(5, head!.indexOf(';')) } });
    });
  }, files);
}

const ONLINE = 'https://203.0.113.10';

async function generateWithAllPhotos(ids: string[]): Promise<string> {
  await selectInOrder(ids);
  await page.click('#catalog-selection-pdf');
  await page.fill('#selection-atelier-phone', '(11) 91234-5678');
  await page.click('#selection-generate');
  await expect(page.locator('#selection-title-heading')).toHaveText('Seleção L1 pronta', { timeout: 30_000 });
  return join(folder, 'Seleção de produtos - L1.pdf');
}

test('fotos só do computador vão para o PDF (pequenas passam direto, grandes são reduzidas)', async () => {
  const [a, b] = await photosOf([
    { type: 'image/jpeg', hue: 0 },
    { type: 'image/jpeg', hue: 120 }
  ]);
  const [big] = await bigPhotos(1);
  await seed([
    { id: 'a', name: 'Chaveiro', price: 12, image: a },
    { id: 'b', name: 'Vaso', price: 30, image: b },
    { id: 'c', name: 'Luminária', price: 80, image: big }
  ]);
  expect(a!.length).toBeLessThan(150 * 1024);
  expect(big!.length).toBeGreaterThan(150 * 1024);
  expect(photosIn(await generateWithAllPhotos(['a', 'b', 'c']))).toBe(3);
});

test('fotos só por link vão para o PDF: JPEG, WebP, PNG transparente e link que redireciona', async () => {
  const [jpeg, webp, png, moved] = await photosOf([
    { type: 'image/jpeg', hue: 30 },
    { type: 'image/webp', hue: 200 },
    { type: 'image/png', hue: 280, transparent: true },
    { type: 'image/jpeg', hue: 90 }
  ]);
  expect(webp!.startsWith('data:image/webp;')).toBe(true);
  await serveOnline({ '/a.jpg': jpeg!, '/b.webp': webp!, '/c.png': png!, '/d': `${ONLINE}/d.jpg`, '/d.jpg': moved! });
  await seed([
    { id: 'a', name: 'Chaveiro', price: 12, image: `${ONLINE}/a.jpg` },
    { id: 'b', name: 'Vaso', price: 30, image: `${ONLINE}/b.webp` },
    { id: 'c', name: 'Luminária', price: 80, image: `${ONLINE}/c.png` },
    { id: 'd', name: 'Topo de bolo', price: 45, image: `${ONLINE}/d` }
  ]);
  const pdf = await generateWithAllPhotos(['a', 'b', 'c', 'd']);
  expect(photosIn(pdf)).toBe(4);
  // Todas viram JPEG: o PNG transparente vai sem máscara e com fundo branco (antes, preto).
  expect(readPdf(pdf).text).not.toMatch(/\/SMask\b/);
  const corners = await photoCorners(pdf);
  expect(corners).toHaveLength(4);
  expect(corners.filter((rgb) => rgb.every((c) => c >= 245))).toHaveLength(1);
  expect(corners.filter((rgb) => rgb.some((c) => c < 100))).toHaveLength(0);
});

test('fotos do computador e por link juntas vão para o PDF; só o link quebrado vira marcador', async () => {
  const [a, b, c, d] = await photosOf([
    { type: 'image/jpeg', hue: 10 },
    { type: 'image/jpeg', hue: 160 },
    { type: 'image/webp', hue: 220 },
    { type: 'image/jpeg', hue: 320 }
  ]);
  await serveOnline({ '/c.webp': c!, '/d.jpg': d! });
  await seed([
    { id: 'a', name: 'Chaveiro', price: 12, image: a },
    { id: 'b', name: 'Vaso', price: 30, image: b },
    { id: 'c', name: 'Luminária', price: 80, image: `${ONLINE}/c.webp` },
    { id: 'd', name: 'Topo de bolo', price: 45, image: `${ONLINE}/d.jpg` },
    { id: 'e', name: 'Porta-retrato', price: 25, image: `${ONLINE}/sumiu.jpg` }
  ]);
  expect(photosIn(await generateWithAllPhotos(['a', 'b', 'c', 'd', 'e']))).toBe(4);
});

test('produto sem foto e link de foto quebrado não travam; Ajustar refaz a mesma L, Reusar cria a próxima', async () => {
  await seed([
    { id: 'a', name: 'Chaveiro', price: 12, category: 'Chaveiros' },
    { id: 'b', name: 'Vaso', price: 30, image: 'https://foto-que-nao-existe.invalid/vaso.jpg' },
    { id: 'c', name: 'Topo de bolo', price: 45, category: 'Festas' }
  ]);
  // Dados do ateliê pelo menu de Configurações.
  await fromSettings(page, 'open-atelier');
  await page.fill('#atelier-whatsapp', '11912345678');
  await page.fill('#atelier-validity', '10');
  await page.click('#atelier-form button[type="submit"]');
  await expect(page.locator('#modal-atelier')).toBeHidden();

  await selectInOrder(['a', 'b']);
  await page.click('#catalog-selection-pdf');
  await expect(page.locator('#selection-title')).toHaveValue('Seleção de produtos');
  await expect(page.locator('#selection-atelier')).toContainText('(11) 91234-5678');
  // "alterar" troca o número ali mesmo e salva nos Dados do ateliê.
  await page.click('#selection-atelier [data-action="change-atelier-phone"]');
  await page.fill('#selection-atelier-phone', '(11) 91234-5679');
  await page.click('#selection-generate');
  await expect(page.locator('#selection-title-heading')).toHaveText('Seleção L1 pronta', { timeout: 30_000 });
  await expect(page.locator('#selection-file-info')).toContainText('4 páginas');
  expect(await page.evaluate(() => window.makerCatalog.atelier.profile())).toMatchObject({ whatsappPhone: '11912345679', quoteValidityDays: 10 });
  expect(readPdf(join(folder, 'Seleção de produtos - L1.pdf')).uris[0]!.startsWith('https://api.whatsapp.com/send?phone=5511912345679&text=')).toBe(true);
  // Sem destinatário, a conversa abre só com o texto, e a saudação é "Oi!".
  await expect(page.locator('#selection-open-chat')).toHaveText('Abrir conversa (escolher no WhatsApp)');
  await page.click('#selection-open-chat');
  expect(decodeURIComponent((await opened())[0]!.target)).toMatch(/^https:\/\/api\.whatsapp\.com\/send\?text=Oi! Separei a lista “Seleção de produtos” para você\./);

  // Ajustar: volta ao catálogo com os 2 marcados e o aviso; marca mais um e troca o título.
  await page.click('#selection-adjust');
  await expect(page.locator('#catalog-adjusting')).toHaveText('Ajustando L1: ao gerar, a mesma lista é refeita');
  await expect(page.locator('#catalog-selection-count')).toHaveText('2 selecionados');
  await card('c').click();
  await page.click('#catalog-selection-pdf');
  await expect(page.locator('#selection-title-heading')).toHaveText('Ajustar L1');
  await expect(page.locator('#selection-title')).toHaveValue('Seleção de produtos');
  await page.fill('#selection-title', 'Aniversário');
  await page.click('#selection-generate');
  await expect(page.locator('#selection-title-heading')).toHaveText('Seleção L1 pronta', { timeout: 30_000 });
  await expect(page.locator('#selection-file-name')).toHaveText('Aniversário - L1.pdf');
  // O arquivo antigo da L1 saiu: só um PDF na pasta.
  expect(readdirSync(folder)).toEqual(['Aniversário - L1.pdf']);
  if (SHOTS) copyFileSync(join(folder, 'Aniversário - L1.pdf'), join(SHOTS, 'selection-placeholders.pdf'));
  await page.click('#modal-selection [data-action="close-selection"] >> nth=0');

  // Sair do modo descarta o "Ajustando".
  await page.click('[data-action="toggle-selection"]');
  await expect(page.locator('#catalog-adjusting')).toBeHidden();
  await page.click('#catalog-selection-exit');

  // Depois do envio, o Chaveiro sai do catálogo e o Topo de bolo muda de preço.
  await page.evaluate(async () => {
    await window.makerCatalog.catalog.remove('a');
    const topo = (await window.makerCatalog.catalog.get('c'))!;
    await window.makerCatalog.catalog.save({ ...topo, priceCents: 5200 });
    await window.makerCatalog.customers.save({ name: 'Ana Lima', phone: '11955554444', address: 'Rua das Flores, 10' });
  });

  // Gaveta: avisa o item que saiu; Reusar gera a L2 com o título herdado, "Para" vazio, sem o excluído e com o preço atual.
  await page.click('[data-action="open-selections"]');
  await expect(drawerCard('L1')).toContainText('Aniversário');
  await expect(drawerCard('L1')).toContainText('3 itens');
  await expect(drawerCard('L1')).toContainText('1 item não existe mais no catálogo');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'selection-drawer.png') });
  await drawerCard('L1').locator('[data-selection-action="reuse"]').click();
  await expect(page.locator('#selection-title-heading')).toHaveText('Gerar seleção em PDF');
  await expect(page.locator('#selection-title')).toHaveValue('Aniversário');
  await expect(page.locator('#selection-recipient')).toHaveValue('');
  await expect(page.locator('#selection-notice')).toHaveText('1 item da L1 não existe mais no catálogo e saiu desta lista.');
  await expect(page.locator('#selection-items li')).toHaveText([/1Vaso/, /2Topo de bolo/]);
  expect(brl(await page.locator('#selection-items li').nth(1).textContent())).toContain('R$ 52,00');

  // "Para" com a cliente do cadastro: o PDF e o arquivo levam só o primeiro nome.
  await page.fill('#selection-recipient', 'Ana');
  await page.locator('#selection-recipient-options [role="option"]', { hasText: 'Ana Lima' }).click();
  await expect(page.locator('#selection-recipient-hint')).toHaveText('Cliente cadastrada · WhatsApp (11) 95555-4444');
  await page.click('#selection-generate');
  await expect(page.locator('#selection-title-heading')).toHaveText('Seleção L2 pronta', { timeout: 30_000 });
  expect(readdirSync(folder).sort()).toEqual(['Aniversário - Ana - L2.pdf', 'Aniversário - L1.pdf']);
  const l2 = readPdf(join(folder, 'Aniversário - Ana - L2.pdf'));
  expect(l2.pages).toBe(4);
  expect(l2.uris.map((u) => decodeURIComponent(u.split('&text=')[1]!)).filter((t) => t.includes('Gostei do item'))).toEqual([
    'Oi! Gostei do item 1 da lista L2 - Aniversário: Vaso - R$ 30,00.\nQuantidade: ',
    'Oi! Gostei do item 2 da lista L2 - Aniversário: Topo de bolo - R$ 52,00.\nQuantidade: '
  ]);

  // Abrir conversa vai para o WhatsApp da cliente, com a legenda.
  await page.click('#selection-open-chat');
  const chat = (await opened()).at(-1)!;
  expect(decodeURIComponent(chat.target)).toBe(
    'https://api.whatsapp.com/send?phone=5511955554444&text=Oi Ana! Separei a lista “Aniversário” para você. É só tocar em "Quero este" no que gostar (ou me mandar o número do item).'
  );
  await page.keyboard.press('Escape');

  // Fixar e Excluir (com confirmação; o PDF fica na pasta).
  await page.click('[data-action="open-selections"]');
  await drawerCard('L1').locator('[data-selection-action="pin"]').click();
  await expect(page.locator('#selections-list h4')).toHaveText(['Fixadas', 'Recentes']);
  await expect(page.locator('#selections-list [data-selection]').first()).toContainText('L1');
  await page.fill('#selections-search', 'l2');
  await expect(page.locator('#selections-list [data-selection]')).toHaveCount(1);
  await drawerCard('L2').locator('[data-selection-action="remove"]').click();
  await page.click('#confirm-ok-btn');
  await page.fill('#selections-search', '');
  await expect(page.locator('#selections-list [data-selection]')).toHaveCount(1);
  expect(readdirSync(folder)).toHaveLength(2);

  // Nenhum item da L1 sobrou no catálogo: Reusar fica bloqueado, com a explicação à vista.
  await page.evaluate(async () => {
    await window.makerCatalog.catalog.remove('b');
    await window.makerCatalog.catalog.remove('c');
  });
  await page.keyboard.press('Escape');
  await page.click('[data-action="open-selections"]');
  await expect(drawerCard('L1').locator('[data-selection-action="reuse"]')).toBeDisabled();
  await expect(drawerCard('L1').locator('[data-reuse-blocked]')).toHaveText('Todos os itens saíram do catálogo: não dá para reusar esta lista.');
});

test('Até R$ 50 + Selecionar visíveis → Gerar PDF; Criar orçamento com os itens 2 e 5 pelo preço da lista, que recalcula, e nada é salvo antes de Salvar', async () => {
  await seed([1, 2, 3, 4, 5, 6].map((n) => ({ id: `p${n}`, name: `Produto ${n}`, price: n * 10 })));
  await page.evaluate(() => window.makerCatalog.atelier.saveWhatsApp('11912345678'));

  // "Até R$ 50" deixa o de R$ 60 de fora; "Selecionar todos os visíveis" marca na ordem da tela, e essa é a numeração.
  await page.click('#catalog-price-filters [data-price="5000"]');
  await page.click('[data-action="toggle-selection"]');
  await expect(page.locator('#catalog-select-visible')).toHaveText('Selecionar todos os visíveis (5)');
  await page.click('#catalog-select-visible');
  const visible = await page.locator('#catalog-grid [data-product-id]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.productId!));
  expect(visible).toHaveLength(5);
  expect(visible).not.toContain('p6');
  // O selo do card mostra a posição na lista.
  await expect(page.locator('#catalog-grid [data-select-order]')).toHaveText(['1', '2', '3', '4', '5']);
  const priceOf = (id: string) => Number(id.slice(1)) * 10;
  await page.click('#catalog-selection-pdf');
  await expect(page.locator('#selection-items li')).toHaveCount(5);
  await page.fill('#selection-recipient', 'Juliana');
  await page.click('#selection-generate');
  await expect(page.locator('#selection-title-heading')).toHaveText('Seleção L1 pronta', { timeout: 30_000 });
  await expect(page.locator('#selection-file-name')).toHaveText('Seleção de produtos - Juliana - L1.pdf');
  const links = readPdf(join(folder, 'Seleção de produtos - Juliana - L1.pdf')).uris.map((u) => decodeURIComponent(u.split('&text=')[1]!));
  expect(links.filter((t) => t.includes('Gostei do item'))).toEqual(
    visible.map((id, i) => `Oi! Gostei do item ${i + 1} da lista L1 - Seleção de produtos: Produto ${id.slice(1)} - R$ ${priceOf(id)},00.\nQuantidade: `)
  );
  await page.keyboard.press('Escape');

  // O preço do item 2 sobe depois do envio: o orçamento usa o da lista (ainda válida).
  const second = visible[1]!;
  const fifth = visible[4]!;
  await page.evaluate(async (id) => {
    const p = (await window.makerCatalog.catalog.get(id))!;
    await window.makerCatalog.catalog.save({ ...p, priceCents: 9900 });
  }, second);

  await page.click('[data-action="open-selections"]');
  await drawerCard('L1').locator('[data-selection-action="quote"]').click();
  await expect(drawerCard('L1')).toContainText('Quais itens Juliana escolheu?');
  await expect(drawerCard('L1').locator('[data-selection-action="open-quote"]')).toBeDisabled();
  await drawerCard('L1').locator('[data-quote-position="2"]').check();
  await drawerCard('L1').locator('[data-quote-position="5"]').check();
  await expect(drawerCard('L1').locator('[data-selection-action="open-quote"]')).toHaveText('Abrir orçamento (2 itens)');
  // Fixar redesenha a gaveta sem perder o que foi marcado.
  await drawerCard('L1').locator('[data-selection-action="pin"]').click();
  await expect(drawerCard('L1').locator('[data-selection-action="open-quote"]')).toHaveText('Abrir orçamento (2 itens)');
  await expect(drawerCard('L1').locator('[data-quote-position="2"]')).toBeChecked();
  const before = await page.evaluate(() => window.makerCatalog.orders.list().then((o) => o.length));
  await drawerCard('L1').locator('[data-selection-action="open-quote"]').click();

  await expect(page.locator('#modal-order')).toBeVisible();
  await expect(page.locator('#view-pedidos')).toBeVisible();
  await expect(page.locator('#order-status')).toHaveValue('Orçamento');
  await expect(page.locator('#order-due-tbd')).toBeChecked();
  await expect(page.locator('#order-customer-search')).toHaveValue('Juliana');
  const rows = page.locator('#order-items [data-item-key]');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('[data-item-field="description"]')).toHaveValue(`Produto ${second.slice(1)}`);
  const listPrice = priceOf(second);
  await expect(rows.nth(0).locator('[data-item-field="amount"]')).toHaveValue(`${listPrice}.00`);
  expect(brl(await rows.nth(0).locator('[data-item-hint]').textContent())).toContain(`Preço da lista L1: R$ ${listPrice},00 cada`);
  await expect(rows.nth(1).locator('[data-item-field="description"]')).toHaveValue(`Produto ${fifth.slice(1)}`);
  await expect(rows.nth(1).locator('[data-item-field="amount"]')).toHaveValue(`${priceOf(fifth)}.00`);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'selection-quote.png') });

  // Quantidade recalcula pelo preço da lista (e não pelo do catálogo).
  await rows.nth(0).locator('[data-item-field="quantity"]').fill('3');
  await expect(rows.nth(0).locator('[data-item-field="amount"]')).toHaveValue(`${listPrice * 3}.00`);

  // Fechar sem salvar não cria pedido.
  await page.locator('#modal-order [data-action="close-order-modal"]').first().click();
  await expect(page.locator('#modal-order')).toBeHidden();
  expect(await page.evaluate(() => window.makerCatalog.orders.list().then((o) => o.length))).toBe(before);
});

test('o PDF aceita até 30 produtos (o modo seleção não tem limite); com 9 ou mais, 2 por página, inclusive com número ímpar', async () => {
  await seed(Array.from({ length: 31 }, (_, i) => ({ id: `p${i + 1}`, name: `Peça ${i + 1}`, price: 10 })));
  await page.click('[data-action="toggle-selection"]');
  await page.click('#catalog-select-visible');
  await expect(page.locator('#catalog-selection-pdf')).toHaveText('Gerar PDF (31)');
  await page.click('#catalog-selection-pdf');
  await expect(page.locator('#toast-container')).toContainText('O PDF pode ter até 30 produtos. Desmarque 1 produto para gerar.');
  await expect(page.locator('#modal-selection')).toBeHidden();

  await page.evaluate(() => window.makerCatalog.atelier.saveWhatsApp('11912345678'));
  await card('p31').click();
  await card('p30').click();
  await page.click('#catalog-selection-pdf');
  await expect(page.locator('#selection-subtitle')).toHaveText('29 produtos · 2 por página (compacto)');
  await page.click('#selection-generate');
  await expect(page.locator('#selection-file-info')).toContainText('17 páginas', { timeout: 30_000 });
  const path = join(folder, 'Seleção de produtos - L1.pdf');
  if (SHOTS) copyFileSync(path, join(SHOTS, 'selection-30.pdf'));
  expect(readPdf(path).pages).toBe(17); // capa + 15 páginas (a última com 1 produto) + página final

  // Excluir pela gaveta a lista que está em ajuste tira o aviso "Ajustando".
  await page.click('#selection-adjust');
  await expect(page.locator('#catalog-adjusting')).toHaveText('Ajustando L1: ao gerar, a mesma lista é refeita');
  await page.click('[data-action="open-selections"]');
  await drawerCard('L1').locator('[data-selection-action="remove"]').click();
  await page.click('#confirm-ok-btn');
  await expect(page.locator('#selections-list')).toContainText('Nenhuma seleção ainda.');
  await expect(page.locator('#catalog-adjusting')).toBeHidden();
});
