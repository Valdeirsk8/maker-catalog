export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Elemento #${id} não encontrado.`);
  return el as T;
}

export function inputValue(id: string): string {
  return byId<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(id).value;
}

export function setInputValue(id: string, value: string | number): void {
  byId<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(id).value = String(value);
}

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapa texto digitado pela usuária antes de inserir em innerHTML. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]!);
}

/** Delegação de eventos: um único listener para elementos renderizados dinamicamente. */
export function delegate<K extends keyof HTMLElementEventMap>(
  root: HTMLElement | Document,
  type: K,
  selector: string,
  handler: (target: HTMLElement, event: HTMLElementEventMap[K]) => void
): void {
  root.addEventListener(type, (event) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(selector);
    if (target) handler(target, event as HTMLElementEventMap[K]);
  });
}

export function showModal(id: string): void {
  const modal = byId(id);
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

export function hideModal(id: string): void {
  const modal = byId(id);
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}
