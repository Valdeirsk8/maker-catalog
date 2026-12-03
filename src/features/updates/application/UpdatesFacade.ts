import type { Logger } from '@shared/application/Logger';
import type { Scheduler } from '@shared/application/Scheduler';
import { DomainError } from '@shared/domain/DomainError';
import { DEFAULT_UPDATE_POLICY, type UpdatePolicy } from '../domain/UpdatePolicy';
import {
  canCheckForUpdates,
  DISABLED_UPDATE_STATUS,
  INITIAL_UPDATE_STATUS,
  nextUpdateStatus,
  sameUpdateStatus,
  type UpdateStatus,
  type UpdaterEvent
} from '../domain/UpdateStatus';
import type { UpdaterPort, UpdatesService, UpdateStatusPublisher } from './UpdatesService';

/**
 * Mantém o app atualizado sem interromper o uso: verifica pouco depois de abrir
 * e depois periodicamente, baixa em segundo plano e só então avisa a interface.
 * Sem internet, a falha é registrada no log e tentada de novo no próximo ciclo.
 */
export class UpdatesFacade implements UpdatesService {
  private current: UpdateStatus;
  private inFlight = false;
  private started = false;

  constructor(
    private readonly updater: UpdaterPort,
    private readonly publisher: UpdateStatusPublisher,
    private readonly scheduler: Scheduler,
    private readonly logger: Logger,
    private readonly policy: UpdatePolicy = DEFAULT_UPDATE_POLICY
  ) {
    this.current = updater.enabled ? INITIAL_UPDATE_STATUS : DISABLED_UPDATE_STATUS;
  }

  /** Chamado uma vez pela raiz de composição, quando o app abre. */
  start(): void {
    if (this.started) return;
    this.started = true;
    if (!this.updater.enabled) {
      this.logger.info('Atualização automática desativada (app fora do instalador).');
      return;
    }
    this.updater.onEvent((event) => this.apply(event));
    this.scheduler.after(this.policy.firstCheckDelayMs, () => void this.checkNow());
    this.scheduler.every(this.policy.checkIntervalMs, () => void this.checkNow());
  }

  async checkNow(): Promise<void> {
    if (!this.updater.enabled || this.inFlight || !canCheckForUpdates(this.current)) return;
    this.inFlight = true;
    try {
      await this.updater.check();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Não foi possível verificar atualizações: ${message}`);
      this.apply({ type: 'error', message });
    } finally {
      this.inFlight = false;
    }
  }

  status(): UpdateStatus {
    return this.current;
  }

  installNow(): void {
    if (this.current.state !== 'ready') throw new DomainError('Nenhuma atualização pronta para instalar.');
    this.logger.info(`Instalando a versão ${this.current.version} a pedido da usuária.`);
    this.updater.installAndRestart();
  }

  private apply(event: UpdaterEvent): void {
    const next = nextUpdateStatus(this.current, event);
    if (sameUpdateStatus(next, this.current)) return;
    if (next.state !== this.current.state) this.logger.info(`Atualização: ${this.current.state} → ${describe(next)}`);
    this.current = next;
    this.publisher.publish(next);
  }
}

function describe(status: UpdateStatus): string {
  if (status.state === 'downloading' || status.state === 'ready') return `${status.state} (${status.version})`;
  if (status.state === 'error') return `error (${status.message})`;
  return status.state;
}
