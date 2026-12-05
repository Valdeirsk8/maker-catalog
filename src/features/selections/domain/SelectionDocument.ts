import type { LocalDate } from '@shared/domain/LocalDate';
import { COMPACT_LAYOUT_FROM } from './Selection';
import { atelierLink, listReference, otherOptionsMessage, severalItemsMessage, wantItemMessage } from './SelectionLinks';
import { brl, brlShort, dayMonth, escapeHtmlText as esc } from './SelectionText';

/**
 * Um produto como ele vai para o PDF. São SÓ estes campos: as anotações internas
 * do produto e os dados da cliente nunca chegam aqui.
 */
export interface SelectionDocumentItem {
  number: number;
  name: string;
  priceCents: number;
  description: string;
  /** Foto já preparada (`data:image/...`), ou null para o marcador neutro. */
  image: string | null;
  category: string;
}

export interface SelectionDocumentInput {
  title: string;
  /** Só o primeiro nome da cliente (ou vazio). */
  firstName: string;
  /** "L12". */
  label: string;
  items: SelectionDocumentItem[];
  validUntil: LocalDate;
  orderBy: LocalDate | null;
  /** WhatsApp do ateliê, que recebe as respostas. */
  atelierPhone: string;
  /** Nome do ateliê na tarja da capa e do encerramento; vazio = sem tarja. */
  brandName: string;
}

const FOOTER = 'Feito sob encomenda · cores e nomes personalizáveis';
const MOSAIC_MAX = 6;

/** "6 opções de R$ 14 a R$ 42"; "1 opção · R$ 15,00"; "3 opções · R$ 15,00" (todos do mesmo preço). */
export function priceRangeText(prices: readonly number[]): string {
  const n = prices.length;
  const options = n === 1 ? '1 opção' : `${n} opções`;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? `${options} · ${brl(min)}` : `${options} de ${brlShort(min)} a ${brlShort(max)}`;
}

/** Só fotos raster em base64, inteiras (nada de SVG nem texto depois dos dados). */
const RASTER_DATA_IMAGE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/]+={0,2}$/i;
const isDataImage = (src: string | null): src is string => !!src && RASTER_DATA_IMAGE.test(src);

function picture(item: SelectionDocumentItem, cls: string): string {
  return isDataImage(item.image)
    ? `<img class="${cls}" src="${esc(item.image)}" alt="">`
    : `<div class="${cls} ph"><span>${esc(item.category || 'Produto')}</span></div>`;
}

/** Mosaico da capa: de 1 a 6 fotos, numa grade de 6 colunas que nunca deixa buraco. */
function mosaic(items: SelectionDocumentItem[]): string {
  const shown = items.slice(0, MOSAIC_MAX);
  const n = shown.length;
  // Colunas (de 6) e altura em mm de cada célula, por quantidade de fotos.
  const cell = (i: number): { span: number; height: number } => {
    if (n === 1) return { span: 6, height: 70 };
    if (n === 2) return { span: 3, height: 47 };
    if (n === 3) return { span: 2, height: 31 };
    if (n === 4) return { span: 3, height: 40 };
    if (n === 5) return i < 2 ? { span: 3, height: 40 } : { span: 2, height: 31 };
    return { span: 2, height: 31 };
  };
  return `<div class="mosaic">${shown
    .map((item, i) => {
      const { span, height } = cell(i);
      return `<div class="cell" style="grid-column: span ${span}; height: ${height}mm">${picture(item, 'fill')}</div>`;
    })
    .join('')}</div>`;
}

/** Tarja com o nome do ateliê (digitado por quem usa o app: sempre escapado). */
const brandBar = (input: SelectionDocumentInput) => (input.brandName ? `<div class="brand">${esc(input.brandName)}</div>` : '');

function cover(input: SelectionDocumentInput): string {
  const forWhom = input.firstName ? `<span class="for">para ${esc(input.firstName)}</span>` : '';
  const dates = [
    input.orderBy ? `<b>Peça até ${dayMonth(input.orderBy.iso)}</b>` : '',
    `Preços válidos até ${dayMonth(input.validUntil.iso)}`
  ]
    .filter(Boolean)
    .join('<br>');
  return `<section class="page">
    ${brandBar(input)}
    <h1>${esc(input.title)}${forWhom ? `<br>${forWhom}` : ''}</h1>
    <p class="meta">Lista ${esc(input.label)} · ${priceRangeText(input.items.map((i) => i.priceCents))}</p>
    ${mosaic(input.items)}
    <div class="dates">${dates}</div>
    <p class="hint">Toque em <b>Quero este</b> no item que gostar, ou responda com o número.</p>
    <p class="foot">${FOOTER}</p>
  </section>`;
}

function productBlock(input: SelectionDocumentInput, item: SelectionDocumentItem, compact: boolean): string {
  const list = listReference(input.label, input.title);
  const url = atelierLink(input.atelierPhone, wantItemMessage(list, item.number, item.name, item.priceCents));
  const caption = `Item ${item.number} de ${input.items.length} · ${esc(input.label)} · ${esc(input.title)}`;
  return `<div class="product${compact ? ' compact' : ''}">
      <div class="photo">${picture(item, 'fill')}<span class="num">${item.number}</span></div>
      <h2>${esc(item.name)}</h2>
      <p class="price">${brl(item.priceCents)}</p>
      ${item.description ? `<p class="desc">${esc(item.description)}</p>` : ''}
      <a class="btn" href="${esc(url)}">Quero este no WhatsApp</a>
      <p class="caption">${caption}</p>
    </div>`;
}

function productPages(input: SelectionDocumentInput): string {
  const compact = input.items.length >= COMPACT_LAYOUT_FROM;
  if (!compact) return input.items.map((item) => `<section class="page">${productBlock(input, item, false)}</section>`).join('');
  const pages: string[] = [];
  for (let i = 0; i < input.items.length; i += 2) {
    const pair = input.items.slice(i, i + 2);
    // Sobrou um no fim (9, 11...): um espaço vazio ocupa a outra metade, para o produto não esticar.
    const filler = pair.length === 1 ? '<div class="product compact" aria-hidden="true"></div>' : '';
    pages.push(`<section class="page two">${pair.map((item) => productBlock(input, item, true)).join('<hr>')}${filler}</section>`);
  }
  return pages.join('');
}

function closing(input: SelectionDocumentInput): string {
  const list = listReference(input.label, input.title);
  return `<section class="page">
    ${brandBar(input)}
    <h2 class="q">Gostou de mais de um?</h2>
    <p class="hint">Mande os números dos itens que quiser.</p>
    <a class="btn" href="${esc(atelierLink(input.atelierPhone, severalItemsMessage(list)))}">Escolher vários itens</a>
    <h2 class="q">Não achou o que queria? Me chama</h2>
    <p class="hint">Faço outras cores, nomes e modelos sob encomenda.</p>
    <a class="btn alt" href="${esc(atelierLink(input.atelierPhone, otherOptionsMessage(list)))}">Falar com o ateliê</a>
    <p class="foot">Lista ${esc(input.label)} · ${esc(input.title)}<br>${FOOTER}</p>
  </section>`;
}

/*
 * Página no formato da tela do celular (108 × 192 mm). Nada de box-shadow, filter,
 * opacity ou transform perto de fotos e links: incham o arquivo e deslocam a área
 * em que o toque funciona. Fonte do sistema, sem nada externo (o CSP só deixa
 * imagens `data:` e estilo embutido).
 */
const STYLE = `
@page { size: 108mm 192mm; margin: 0 }
* { box-sizing: border-box; margin: 0; padding: 0 }
html, body { font-family: 'Segoe UI', system-ui, sans-serif; color: #1e293b; -webkit-print-color-adjust: exact; print-color-adjust: exact }
.page { width: 108mm; height: 192mm; padding: 7mm 6mm 12mm; position: relative; overflow: hidden; break-after: page; display: flex; flex-direction: column; gap: 3mm }
.page:last-child { break-after: auto }
.brand { background: #0f5132; color: #fff; font-weight: 700; font-size: 10pt; padding: 2.5mm 4mm; border-radius: 2mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
h1 { font-size: 19pt; line-height: 1.12; margin-top: 1mm; overflow-wrap: anywhere }
h1 .for { color: #be123c }
.meta { font-size: 9pt; color: #64748b }
.mosaic { display: grid; grid-template-columns: repeat(6, 1fr); gap: 1.5mm }
.cell { border-radius: 2mm; overflow: hidden }
.fill { width: 100%; height: 100%; object-fit: cover; display: block }
.ph { background: #f1f5f9; display: flex; align-items: center; justify-content: center; text-align: center; padding: 2mm }
.ph span { color: #64748b; font-size: 9pt; font-weight: 600 }
.dates { background: #fffbeb; border: 0.3mm solid #fcd34d; border-radius: 2mm; padding: 2.5mm 3mm; font-size: 9pt; line-height: 1.4 }
.hint { font-size: 9.5pt; color: #334155 }
.foot { position: absolute; left: 6mm; right: 6mm; bottom: 4.5mm; font-size: 7.5pt; color: #94a3b8; text-align: center; line-height: 1.4 }
.product { display: flex; flex-direction: column; gap: 2.5mm; min-height: 0 }
.photo { position: relative; height: 92mm; border-radius: 2mm; overflow: hidden; flex: none }
.num { position: absolute; top: 3mm; left: 3mm; background: #fff; color: #be123c; font-weight: 800; font-size: 22pt; min-width: 14mm; height: 14mm; padding: 0 2mm; border-radius: 7mm; display: flex; align-items: center; justify-content: center }
h2 { font-size: 15pt; line-height: 1.15; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden }
.price { font-size: 16pt; font-weight: 800; color: #be123c }
.desc { font-size: 9.5pt; color: #475569; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 6; -webkit-box-orient: vertical; overflow: hidden }
.btn { display: block; flex: none; background: #16a34a; color: #fff; text-decoration: none; text-align: center; font-weight: 700; font-size: 12pt; height: 14mm; line-height: 14mm; border-radius: 3mm }
.btn.alt { background: #0f766e }
.caption { font-size: 7.5pt; color: #94a3b8; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
.q { font-size: 13pt; margin-top: 4mm }
.page.two { gap: 2mm; padding-bottom: 6mm }
.page.two hr { border: none; border-top: 0.3mm dashed #cbd5e1; flex: none }
.product.compact { flex: 1; gap: 1.5mm }
.product.compact .photo { height: 40mm }
.product.compact .num { font-size: 15pt; min-width: 10mm; height: 10mm; top: 2mm; left: 2mm }
.product.compact h2 { font-size: 12pt; -webkit-line-clamp: 1 }
.product.compact .price { font-size: 13pt }
.product.compact .desc { font-size: 8.5pt; -webkit-line-clamp: 2 }
.product.compact .btn { height: 13mm; line-height: 13mm; font-size: 11pt; margin-top: auto }
`;

/** HTML do PDF: capa, os produtos (1 ou 2 por página) e a página final. */
export function selectionDocumentHtml(input: SelectionDocumentInput): string {
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>${esc(input.title)} - ${esc(input.label)}</title>
<style>${STYLE}</style></head>
<body>${cover(input)}${productPages(input)}${closing(input)}</body></html>`;
}
