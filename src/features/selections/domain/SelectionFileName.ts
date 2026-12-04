const MAX_LENGTH = 80;

/** Tira o que o Windows não aceita num nome de arquivo e os pontos ou espaços do fim. */
function clean(text: string): string {
  return String(text ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[<>:"/\\|?*]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '');
}

/**
 * Nome legível do PDF, que aparece na conversa: "Ideias de Natal - Camila - L12.pdf"
 * ("Ideias de Natal - L12.pdf" sem destinatário). Até 80 caracteres, sempre
 * terminando em " - L{n}.pdf".
 */
export function selectionFileName(title: string, firstName: string, code: number): string {
  const suffix = ` - L${code}.pdf`;
  const name = clean(firstName);
  let base = [clean(title) || 'Seleção', name].filter(Boolean).join(' - ');
  const room = MAX_LENGTH - suffix.length;
  if (base.length > room) base = base.slice(0, room).replace(/[\s.-]+$/, '') || 'Seleção';
  return `${base}${suffix}`;
}
