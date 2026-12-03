import type { UpdateStatus, UpdaterEvent } from '../domain/UpdateStatus';

/** Porta de entrada (driving port) da atualização automática, usada pela interface. */
export interface UpdatesService {
  status(): UpdateStatus;
  /** Fecha o app, instala a versão baixada em silêncio e abre de novo. */
  installNow(): void;
}

export const UPDATES_FEATURE = 'updates';
export const UPDATES_METHODS = ['status', 'installNow'] as const satisfies readonly (keyof UpdatesService)[];
/** Evento enviado do processo principal para a interface quando a situação muda. */
export const UPDATES_STATUS_EVENT = 'status-changed';

/** Porta de saída: o mecanismo que procura, baixa e instala versões (GitHub Releases). */
export interface UpdaterPort {
  /** Falso em desenvolvimento ou quando o app não foi instalado pelo instalador. */
  readonly enabled: boolean;
  /** Procura uma versão nova; se houver, o download começa sozinho. */
  check(): Promise<void>;
  /** Fecha o app, instala em modo silencioso e reabre. */
  installAndRestart(): void;
  onEvent(listener: (event: UpdaterEvent) => void): void;
}

/** Porta de saída: avisa a interface que a situação mudou. */
export interface UpdateStatusPublisher {
  publish(status: UpdateStatus): void;
}
