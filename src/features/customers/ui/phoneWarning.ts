import { api } from '@shared/ui/api';
import { escapeHtml } from '@shared/ui/dom';

const DELAY_MS = 250;

/**
 * Aviso não bloqueante de telefone já cadastrado ("mãe e filha podem dividir o
 * número"). Não leva para outra tela, para nada digitado se perder.
 */
export function watchPhoneOwner(input: HTMLInputElement, warning: HTMLElement, exceptId: () => string | null = () => null): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let request = 0;
  const check = async () => {
    const current = ++request;
    const phone = input.value;
    const owner = phone.replace(/\D/g, '').length >= 10 ? await api.customers.phoneOwner(phone, exceptId()).catch(() => null) : null;
    if (current !== request) return;
    warning.classList.toggle('hidden', !owner);
    warning.innerHTML = owner
      ? `⚠️ O telefone ${escapeHtml(phone.trim())} já está cadastrado para <strong>${escapeHtml(owner.name)}</strong>. Confira se não é a mesma pessoa. Dá para salvar assim mesmo.`
      : '';
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => void check(), DELAY_MS);
  });
  /** Esconde o aviso (ao abrir o formulário de novo). */
  return () => {
    request++;
    clearTimeout(timer);
    warning.classList.add('hidden');
    warning.innerHTML = '';
  };
}
