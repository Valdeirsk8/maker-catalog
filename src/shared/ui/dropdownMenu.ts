import { byId } from './dom';

/**
 * Menu suspenso acessível: abre/fecha no botão, fecha ao escolher um item,
 * ao clicar fora ou com Esc, e navega com as setas.
 * Os itens continuam com seus `data-action`, tratados por cada feature.
 */
export function initDropdownMenu(rootId: string, buttonId: string, panelId: string): void {
  const root = byId(rootId);
  const button = byId<HTMLButtonElement>(buttonId);
  const panel = byId(panelId);
  const items = () => [...panel.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const isOpen = () => !panel.classList.contains('hidden');

  const open = () => {
    panel.classList.remove('hidden');
    button.setAttribute('aria-expanded', 'true');
    items()[0]?.focus();
  };
  const close = (returnFocus = false) => {
    if (!isOpen()) return;
    panel.classList.add('hidden');
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus) button.focus();
  };

  button.addEventListener('click', () => (isOpen() ? close() : open()));
  // Fecha depois que o item já tratou o clique (os handlers das features rodam antes, na fase de bolha do item).
  panel.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('[role="menuitem"]')) close();
  });
  document.addEventListener('mousedown', (event) => {
    if (isOpen() && !root.contains(event.target as Node)) close();
  });
  root.addEventListener('keydown', (event) => {
    if (!isOpen()) {
      if (event.key === 'ArrowDown' && event.target === button) {
        event.preventDefault();
        open();
      }
      return;
    }
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      list[(index + step + list.length) % list.length]?.focus();
    } else if (event.key === 'Tab') {
      close();
    }
  });
}
