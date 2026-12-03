/**
 * Situação da atualização automática, do ponto de vista de quem usa o app.
 * O download acontece em segundo plano; a interface só aparece em `ready`.
 */
export type UpdateStatus =
  /** Rodando em desenvolvimento ou fora do instalador: não há o que atualizar. */
  | { readonly state: 'disabled' }
  | { readonly state: 'idle' }
  | { readonly state: 'checking' }
  | { readonly state: 'up-to-date' }
  | { readonly state: 'downloading'; readonly version: string; readonly percent: number }
  /** Baixada e verificada: instala ao clicar em "Atualizar agora" ou ao fechar o app. */
  | { readonly state: 'ready'; readonly version: string }
  | { readonly state: 'error'; readonly message: string };

/** O que o mecanismo de atualização relata. */
export type UpdaterEvent =
  | { readonly type: 'checking' }
  | { readonly type: 'available'; readonly version: string }
  | { readonly type: 'not-available' }
  | { readonly type: 'progress'; readonly percent: number }
  | { readonly type: 'downloaded'; readonly version: string }
  | { readonly type: 'error'; readonly message: string };

export const INITIAL_UPDATE_STATUS: UpdateStatus = { state: 'idle' };
export const DISABLED_UPDATE_STATUS: UpdateStatus = { state: 'disabled' };

/**
 * Regras de transição. Uma versão já baixada (`ready`) não se perde por causa
 * de uma verificação posterior que falhou (ex.: notebook ficou sem internet).
 */
export function nextUpdateStatus(current: UpdateStatus, event: UpdaterEvent): UpdateStatus {
  if (current.state === 'disabled') return current;
  if (current.state === 'ready' && event.type !== 'downloaded') return current;

  switch (event.type) {
    case 'checking':
      return { state: 'checking' };
    case 'available':
      return { state: 'downloading', version: event.version, percent: 0 };
    case 'not-available':
      return { state: 'up-to-date' };
    case 'progress':
      if (current.state !== 'downloading') return current;
      return { ...current, percent: Math.min(100, Math.max(0, Math.floor(event.percent))) };
    case 'downloaded':
      return { state: 'ready', version: event.version };
    case 'error':
      return { state: 'error', message: event.message };
  }
}

/** Só verifica de novo quando não há nada em andamento nem pronto para instalar. */
export function canCheckForUpdates(status: UpdateStatus): boolean {
  return status.state === 'idle' || status.state === 'up-to-date' || status.state === 'error';
}

export function sameUpdateStatus(a: UpdateStatus, b: UpdateStatus): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
