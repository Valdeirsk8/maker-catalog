import { formatBRL } from '@shared/ui/format';
import type { ProductDTO } from '../application/CatalogService';

/** O que o card promocional pode ler do produto: sem etiquetas nem anotações internas (vai para a cliente). */
export type ProductCardData = Pick<ProductDTO, 'name' | 'category' | 'priceCents' | 'image' | 'description'>;

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines = 3): number {
  const words = String(text || '').split(' ');
  let line = '';
  let linesCount = 0;
  for (let n = 0; n < words.length; n++) {
    const testLine = `${line}${words[n]} `;
    if (ctx.measureText(testLine).width > maxWidth && n > 0) {
      linesCount++;
      if (linesCount >= maxLines) {
        ctx.fillText(`${line.trim()}...`, x, y);
        return y + lineHeight;
      }
      ctx.fillText(line.trim(), x, y);
      line = `${words[n]} `;
      y += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line.trim()) {
    ctx.fillText(line.trim(), x, y);
    y += lineHeight;
  }
  return y;
}

/** Corta o texto com "…" para caber na largura. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Gera o card promocional (800x960) com foto, nome e preço, e o nome do ateliê no topo. Devolve PNG em data URL. */
export async function generateProductCard(prod: ProductCardData, brandName = ''): Promise<string> {
  await document.fonts.ready;
  const W = 800;
  const H = 960;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, W, H);

  // Cabeçalho gradiente
  const headerGrad = ctx.createLinearGradient(0, 0, W, 130);
  headerGrad.addColorStop(0, '#4F46E5');
  headerGrad.addColorStop(1, '#7C3AED');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, W, 125);

  // Nome do ateliê até o selo da categoria; sem nome, a linha de baixo sobe e vira o título.
  const titleWidth = W - 220 - 45 - 16;
  if (brandName) {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px Inter, sans-serif';
    ctx.fillText(fit(ctx, brandName, titleWidth), 45, 62);
    ctx.fillStyle = '#E0E7FF';
    ctx.font = '500 20px Inter, sans-serif';
    ctx.fillText('Catálogo Oficial • Impressão 3D Sob Encomenda', 45, 96);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px Inter, sans-serif';
    ctx.fillText(fit(ctx, 'Impressão 3D sob encomenda', titleWidth), 45, 74);
  }

  // Selo da categoria
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  roundRect(ctx, W - 220, 38, 175, 48, 14);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(prod.category || 'Produto 3D', W - 132, 69);
  ctx.textAlign = 'left';

  // Área da foto
  const imgX = 45;
  const imgY = 155;
  const imgW = W - 90;
  const imgH = 470;
  ctx.save();
  roundRect(ctx, imgX, imgY, imgW, imgH, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();
  ctx.clip();

  let imageDrawn = false;
  if (prod.image) {
    try {
      const img = await loadImage(prod.image);
      const scale = Math.max(imgW / img.width, imgH / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      ctx.drawImage(img, imgX + (imgW - drawW) / 2, imgY + (imgH - drawH) / 2, drawW, drawH);
      imageDrawn = true;
    } catch {
      imageDrawn = false;
    }
  }

  if (!imageDrawn) {
    const artGrad = ctx.createLinearGradient(imgX, imgY, imgX + imgW, imgY + imgH);
    artGrad.addColorStop(0, '#EEF2FF');
    artGrad.addColorStop(1, '#F3E8FF');
    ctx.fillStyle = artGrad;
    ctx.fillRect(imgX, imgY, imgW, imgH);

    ctx.strokeStyle = '#4F46E5';
    ctx.lineWidth = 6;
    const cx = W / 2;
    const cy = imgY + imgH / 2 - 20;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 70);
    ctx.lineTo(cx + 65, cy - 35);
    ctx.lineTo(cx + 65, cy + 35);
    ctx.lineTo(cx, cy + 70);
    ctx.lineTo(cx - 65, cy + 35);
    ctx.lineTo(cx - 65, cy - 35);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 65, cy - 35);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + 65, cy - 35);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy + 70);
    ctx.stroke();

    ctx.fillStyle = '#4338CA';
    ctx.font = 'bold 24px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Peça Exclusiva em Impressão 3D', cx, cy + 125);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // Nome e descrição
  let curY = 675;
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 34px Inter, sans-serif';
  curY = wrapText(ctx, prod.name, 45, curY, W - 90, 42, 2);
  if (prod.description) {
    curY += 6;
    ctx.fillStyle = '#475569';
    ctx.font = '400 22px Inter, sans-serif';
    wrapText(ctx, prod.description, 45, curY, W - 90, 30, 2);
  }

  // Faixa de preço
  const footerY = 825;
  roundRect(ctx, 45, footerY, W - 90, 95, 22);
  ctx.fillStyle = '#ECFDF5';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#A7F3D0';
  ctx.stroke();

  ctx.fillStyle = '#065F46';
  ctx.font = 'bold 20px Inter, sans-serif';
  ctx.fillText('VALOR UNITÁRIO / KIT', 75, footerY + 38);
  ctx.fillStyle = '#047857';
  ctx.font = '800 42px Inter, sans-serif';
  ctx.fillText(formatBRL(prod.priceCents), 75, footerY + 80);
  ctx.fillStyle = '#059669';
  ctx.font = 'bold 20px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Encomende via WhatsApp', W - 75, footerY + 56);
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}
