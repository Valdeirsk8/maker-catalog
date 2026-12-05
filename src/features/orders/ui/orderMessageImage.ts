import { formatBRL, formatDateBR } from '@shared/ui/format';
import { drawQr, qrCellFor, qrMatrix } from '@shared/ui/qrCode';
import type { OrderMessageImageDTO } from '../application/OrdersService';

/** Acima disto, as linhas dos itens ficam compactas. */
export const COMPACT_AFTER_ITEMS = 8;
const QR_MIN_PX = 240;
const W = 720;
const PAD = 40;
const CARD_X = 24;
const CARD_W = W - CARD_X * 2;
const FONT = 'Inter, sans-serif';

export interface OrderImageInput {
  image: OrderMessageImageDTO;
  /** Valor e código do Pix deste envio (0 / vazio = sem Pix). */
  pixCents: number;
  pixCode: string;
  includeQr: boolean;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Corta o texto com "…" para caber na largura. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

const dayMonth = (iso: string) => formatDateBR(iso).slice(0, 5);

/**
 * Imagem PNG do orçamento ou da cobrança (no padrão do card do produto), com altura que cresce
 * com os itens. Leva só o que a cliente precisa ver: nunca observações, endereço ou telefone,
 * nem fotos (fotos de outros sites "sujam" o canvas).
 */
export async function generateOrderImage({ image, pixCents, pixCode, includeQr }: OrderImageInput): Promise<string> {
  await document.fonts.ready;
  const compact = image.items.length > COMPACT_AFTER_ITEMS;
  const rowH = compact ? 30 : 42;
  const itemFont = compact ? 17 : 21;
  const hasPix = pixCents > 0 && pixCode !== '';
  const matrix = hasPix && includeQr ? qrMatrix(pixCode) : null;
  const qrCell = matrix ? qrCellFor(matrix, QR_MIN_PX) : 0;
  const qrSide = matrix ? (matrix.size + 8) * qrCell : 0;
  // Já pago e falta receber, só quando houver (quitado não mostra "Falta receber R$ 0,00").
  const paidRows: [string, number, string][] = [];
  if (image.paidCents > 0) paidRows.push(['Já pago', image.paidCents, '#047857']);
  if (image.paidCents > 0 && image.pendingCents > 0) paidRows.push(['Falta receber', image.pendingCents, '#BE123C']);
  const pixBoxH = hasPix ? (matrix ? qrSide + 32 : 112) : 0;

  const headerH = 112;
  const cardTop = headerH + 20;
  const cardH = 28 + image.items.length * rowH + 18 + 52 + paidRows.length * 32 + 44 + (hasPix ? pixBoxH + 24 : 0) + 12;
  const H = cardTop + cardH + 36;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, W, H);

  // Cabeçalho: marca do ateliê, título e o primeiro nome da cliente.
  const header = ctx.createLinearGradient(0, 0, W, headerH);
  header.addColorStop(0, '#4F46E5');
  header.addColorStop(1, '#7C3AED');
  ctx.fillStyle = header;
  ctx.fillRect(0, 0, W, headerH);
  const subtitle = `${image.title} · ${image.firstName}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold 30px ${FONT}`;
  if (image.brandName) {
    ctx.fillText(fit(ctx, image.brandName, W - PAD * 2), PAD, 52);
    ctx.fillStyle = '#E0E7FF';
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText(fit(ctx, subtitle, W - PAD * 2), PAD, 86);
  } else {
    // Sem nome do ateliê: o título e a cliente sobem para a linha principal.
    ctx.fillText(fit(ctx, subtitle, W - PAD * 2), PAD, 67);
  }

  // Cartão branco com os itens, o total e o Pix.
  roundRect(ctx, CARD_X, cardTop, CARD_W, cardH, 22);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  const left = CARD_X + 28;
  const right = CARD_X + CARD_W - 28;
  let y = cardTop + 28;
  for (const item of image.items) {
    const baseline = y + rowH / 2 + itemFont / 3;
    const amount = formatBRL(item.amountCents);
    ctx.font = `600 ${itemFont}px ${FONT}`;
    const amountW = ctx.measureText(amount).width;
    ctx.fillStyle = '#334155';
    ctx.textAlign = 'right';
    ctx.fillText(amount, right, baseline);
    ctx.textAlign = 'left';
    const qty = `${item.quantity}x`;
    ctx.font = `bold ${itemFont}px ${FONT}`;
    ctx.fillStyle = '#4F46E5';
    ctx.fillText(qty, left, baseline);
    const qtyW = ctx.measureText(`${qty} `).width;
    ctx.font = `500 ${itemFont}px ${FONT}`;
    ctx.fillStyle = '#0F172A';
    ctx.fillText(fit(ctx, item.description, right - amountW - 20 - (left + qtyW)), left + qtyW, baseline);
    y += rowH;
  }

  y += 10;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(right, y);
  ctx.stroke();
  y += 8;

  ctx.fillStyle = '#0F172A';
  ctx.font = `bold 24px ${FONT}`;
  ctx.fillText('Total', left, y + 34);
  ctx.font = `800 30px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(formatBRL(image.totalCents), right, y + 36);
  ctx.textAlign = 'left';
  y += 52;

  if (paidRows.length) {
    for (const [label, cents, color] of paidRows) {
      ctx.fillStyle = color;
      ctx.font = `600 20px ${FONT}`;
      ctx.fillText(label, left, y + 24);
      ctx.textAlign = 'right';
      ctx.fillText(formatBRL(cents), right, y + 24);
      ctx.textAlign = 'left';
      y += 32;
    }
  }

  const due = image.dueDate ? formatDateBR(image.dueDate) : 'A Definir';
  ctx.fillStyle = '#475569';
  ctx.font = `500 19px ${FONT}`;
  ctx.fillText(`Entrega: ${due}${image.validUntil ? ` · válido até ${dayMonth(image.validUntil)}` : ''}`, left, y + 30);
  y += 44;

  if (hasPix) {
    y += 12;
    const boxX = left;
    const boxW = right - left;
    roundRect(ctx, boxX, y, boxW, pixBoxH, 18);
    ctx.fillStyle = '#ECFDF5';
    ctx.fill();
    ctx.strokeStyle = '#A7F3D0';
    ctx.stroke();
    const textX = matrix ? boxX + qrSide + 40 : boxX + 24;
    const textW = boxX + boxW - 20 - textX;
    const midY = y + pixBoxH / 2;
    if (matrix) drawQr(ctx, matrix, boxX + 16, y + 16, qrCell);
    ctx.fillStyle = '#065F46';
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('PIX DESTE ENVIO', textX, midY - (matrix ? 28 : 22));
    ctx.fillStyle = '#047857';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(fit(ctx, formatBRL(pixCents), textW), textX, midY + (matrix ? 10 : 14));
    ctx.fillStyle = '#059669';
    ctx.font = `600 16px ${FONT}`;
    if (matrix) {
      ctx.fillText('Pix copia e cola', textX, midY + 38);
      ctx.fillText('na próxima mensagem', textX, midY + 60);
    } else {
      // Sem o QR, a caixa é baixa e larga: a explicação vai numa linha só, dentro dela.
      ctx.fillText('Pix copia e cola na próxima mensagem', textX, midY + 40);
    }
  }

  return canvas.toDataURL('image/png');
}
