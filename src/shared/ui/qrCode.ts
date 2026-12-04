import qrcode from 'qrcode-generator';

/** Margem branca obrigatória ao redor do QR Code, em módulos. */
export const QR_QUIET_ZONE = 4;

export interface QrMatrix {
  /** Módulos por lado (sem a margem). */
  size: number;
  isDark(row: number, col: number): boolean;
}

/** QR Code com correção de erro M (o padrão do Pix), na menor versão que couber. */
export function qrMatrix(text: string): QrMatrix {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  return { size: qr.getModuleCount(), isDark: (r, c) => qr.isDark(r, c) };
}

/** Desenha o QR preto sobre branco, com a margem de 4 módulos, em (x, y). Devolve o lado total em px. */
export function drawQr(ctx: CanvasRenderingContext2D, matrix: QrMatrix, x: number, y: number, cell: number): number {
  const side = (matrix.size + QR_QUIET_ZONE * 2) * cell;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, y, side, side);
  ctx.fillStyle = '#000000';
  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (matrix.isDark(r, c)) ctx.fillRect(x + (c + QR_QUIET_ZONE) * cell, y + (r + QR_QUIET_ZONE) * cell, cell, cell);
    }
  }
  return side;
}

/** Tamanho do módulo para o código (sem a margem) ter pelo menos `minPx`. */
export function qrCellFor(matrix: QrMatrix, minPx: number): number {
  return Math.max(1, Math.ceil(minPx / matrix.size));
}

/** QR Code como PNG (data URL), para mostrar numa tela. */
export function qrDataUrl(text: string, minPx = 240): string {
  const matrix = qrMatrix(text);
  const cell = qrCellFor(matrix, minPx);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = (matrix.size + QR_QUIET_ZONE * 2) * cell;
  drawQr(canvas.getContext('2d')!, matrix, 0, 0, cell);
  return canvas.toDataURL('image/png');
}
