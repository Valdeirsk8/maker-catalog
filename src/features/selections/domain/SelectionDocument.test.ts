import { describe, expect, it } from 'vitest';
import { LocalDate } from '@shared/domain/LocalDate';
import { priceRangeText, selectionDocumentHtml, type SelectionDocumentInput, type SelectionDocumentItem } from './SelectionDocument';

const PHOTO = 'data:image/jpeg;base64,/9j/AAAA';
const item = (n: number, over: Partial<SelectionDocumentItem> = {}): SelectionDocumentItem => ({
  number: n,
  name: `Produto ${n}`,
  priceCents: 1000 + n * 100,
  description: `Descrição ${n}`,
  image: PHOTO,
  category: 'Chaveiros',
  ...over
});
const input = (over: Partial<SelectionDocumentInput> = {}): SelectionDocumentInput => ({
  title: 'Ideias de Natal',
  firstName: 'Camila',
  label: 'L12',
  items: [item(1), item(2)],
  validUntil: LocalDate.parse('2026-12-11'),
  orderBy: LocalDate.parse('2026-12-15'),
  atelierPhone: '66996329017',
  brandName: 'Ateliê Exemplo 3D',
  ...over
});
const pages = (html: string) => html.match(/<section class="page/g)!.length;
const cells = (html: string) => [...html.matchAll(/grid-column: span (\d)/g)].map((m) => Number(m[1]));

describe('priceRangeText', () => {
  it('singular, mesmo preço e intervalo', () => {
    expect(priceRangeText([1500])).toBe('1 opção · R$ 15,00');
    expect(priceRangeText([1500, 1500, 1500])).toBe('3 opções · R$ 15,00');
    expect(priceRangeText([1400, 4200, 2800, 3500, 1500, 3900])).toBe('6 opções de R$ 14 a R$ 42');
    expect(priceRangeText([1450, 2000])).toBe('2 opções de R$ 14,50 a R$ 20');
  });
});

describe('selectionDocumentHtml', () => {
  it('o nome do ateliê vai escapado na tarja da capa e do encerramento; sem nome, sem tarja', () => {
    const html = selectionDocumentHtml(input({ brandName: 'Ana & Cia <3D>' }));
    expect(html.match(/<div class="brand">Ana &amp; Cia &lt;3D&gt;<\/div>/g)).toHaveLength(2);
    expect(html).not.toContain('<3D>');
    expect(selectionDocumentHtml(input({ brandName: '' }))).not.toContain('class="brand"');
  });

  it('capa com marca, título para o primeiro nome, lista, faixa de preço, datas, instrução e rodapé', () => {
    const html = selectionDocumentHtml(input());
    expect(html).toContain('Ateliê Exemplo 3D');
    expect(html).toContain('Ideias de Natal<br><span class="for">para Camila</span>');
    expect(html).toContain('Lista L12 · 2 opções de R$ 11 a R$ 12');
    expect(html).toContain('Peça até 15/12');
    expect(html).toContain('Preços válidos até 11/12');
    expect(html).toContain('Toque em <b>Quero este</b> no item que gostar, ou responda com o número.');
    expect(html).toContain('Feito sob encomenda · cores e nomes personalizáveis');
    expect(html).toContain('@page { size: 108mm 192mm; margin: 0 }');
    expect(html).toContain("default-src 'none'; img-src data:; style-src 'unsafe-inline'");
    expect(selectionDocumentHtml(input({ firstName: '', orderBy: null }))).not.toMatch(/para |Peça até/);
  });

  it('página de produto: número, nome, preço, descrição, botão e rodapé; links para o WhatsApp do ateliê', () => {
    const html = selectionDocumentHtml(input());
    expect(html).toContain('<span class="num">2</span>');
    expect(html).toContain('R$ 12,00');
    expect(html).toContain('Item 2 de 2 · L12 · Ideias de Natal');
    expect(html.match(/>Quero este no WhatsApp</g)).toHaveLength(2);
    const links = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!.replace(/&amp;/g, '&'));
    expect(links).toHaveLength(4); // 2 itens + "vários" + "me chama"
    expect(links.every((l) => l.startsWith('https://api.whatsapp.com/send?phone=5566996329017&text='))).toBe(true);
    expect(decodeURIComponent(links[1]!.split('&text=')[1]!)).toBe(
      'Oi! Gostei do item 2 da lista L12 - Ideias de Natal: Produto 2 - R$ 12,00.\nQuantidade: '
    );
    expect(html).toContain('Gostou de mais de um?');
    expect(html).toContain('Não achou o que queria? Me chama');
  });

  it('layout: até 8 itens, uma página por produto; com 9, duas por página (número ímpar inclusive)', () => {
    expect(pages(selectionDocumentHtml(input({ items: [item(1)] })))).toBe(3);
    expect(pages(selectionDocumentHtml(input({ items: Array.from({ length: 8 }, (_, i) => item(i + 1)) })))).toBe(10);
    const nine = selectionDocumentHtml(input({ items: Array.from({ length: 9 }, (_, i) => item(i + 1)) }));
    expect(pages(nine)).toBe(2 + 5);
    expect(nine.match(/class="product compact">/g)).toHaveLength(9);
    expect(nine).toContain('Item 9 de 9');
    // O 9º fica sozinho na última página: um espaço vazio ocupa a outra metade (o produto não estica).
    const last = nine.split('<section class="page two">').at(-1)!;
    expect(last).toContain('Item 9 de 9');
    expect(last).toContain('<div class="product compact" aria-hidden="true"></div>');
    const ten = selectionDocumentHtml(input({ items: Array.from({ length: 10 }, (_, i) => item(i + 1)) }));
    expect(ten).not.toContain('aria-hidden="true"></div>');
  });

  it('mosaico da capa: de 1 a 6 fotos, sem buracos (cada linha soma 6 colunas)', () => {
    for (let n = 1; n <= 7; n++) {
      const spans = cells(selectionDocumentHtml(input({ items: Array.from({ length: n }, (_, i) => item(i + 1)) })));
      expect(spans).toHaveLength(Math.min(n, 6));
      expect(spans.reduce((a, b) => a + b, 0) % 6).toBe(0);
    }
  });

  it('produto sem foto (ou com algo que não é uma imagem pronta) mostra o marcador com a categoria', () => {
    const html = selectionDocumentHtml(input({ items: [item(1, { image: null, category: 'Decoração' }), item(2, { image: 'https://site/x.jpg' })] }));
    expect(html).not.toContain('<img');
    expect(html).toContain('<span>Decoração</span>');
    expect(html).not.toContain('https://site/x.jpg');
  });

  it('só aceita foto raster em base64 inteira: SVG ou texto colado depois dos dados vira o marcador', () => {
    const bad = ['data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,AA"><a href="x', 'data:image/png;base64,AA== onerror=x'];
    for (const image of bad) {
      const html = selectionDocumentHtml(input({ items: [item(1, { image, category: 'Kits' })] }));
      expect(html, image).not.toContain('<img');
      expect(html).not.toContain('href="x');
    }
    expect(selectionDocumentHtml(input({ items: [item(1, { image: 'data:image/png;base64,iVBORw0KGgo=' })] }))).toContain(
      'src="data:image/png;base64,iVBORw0KGgo="'
    );
  });

  it('escapa o texto da usuária', () => {
    const html = selectionDocumentHtml(input({ title: 'Natal <b>"top"</b>', items: [item(1, { name: '<script>x</script>', description: 'a & b' })] }));
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(html).toContain('Natal &lt;b&gt;&quot;top&quot;&lt;/b&gt;');
    expect(html).toContain('a &amp; b');
  });
});
