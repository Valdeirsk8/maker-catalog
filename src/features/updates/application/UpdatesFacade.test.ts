import { beforeEach, describe, expect, it } from 'vitest';
import { DomainError } from '@shared/domain/DomainError';
import { ManualScheduler, MemoryLogger } from '@shared/testing/doubles';
import type { UpdateStatus, UpdaterEvent } from '../domain/UpdateStatus';
import { UpdatesFacade } from './UpdatesFacade';
import type { UpdaterPort } from './UpdatesService';

/** Mecanismo de atualização falso: o teste decide o que ele "encontra". */
class FakeUpdater implements UpdaterPort {
  checks = 0;
  installs = 0;
  failNextCheck: Error | null = null;
  /** Eventos emitidos a cada verificação (simula o electron-updater). */
  onCheck: UpdaterEvent[] = [{ type: 'checking' }, { type: 'not-available' }];
  private listener: (event: UpdaterEvent) => void = () => undefined;

  constructor(readonly enabled = true) {}

  async check(): Promise<void> {
    this.checks += 1;
    if (this.failNextCheck) {
      const error = this.failNextCheck;
      this.failNextCheck = null;
      this.emit({ type: 'error', message: error.message });
      throw error;
    }
    this.onCheck.forEach((event) => this.emit(event));
  }
  installAndRestart(): void {
    this.installs += 1;
  }
  onEvent(listener: (event: UpdaterEvent) => void): void {
    this.listener = listener;
  }
  emit(event: UpdaterEvent): void {
    this.listener(event);
  }
}

const POLICY = { firstCheckDelayMs: 15_000, checkIntervalMs: 4 * 3_600_000 };

describe('Atualização automática', () => {
  let updater: FakeUpdater;
  let scheduler: ManualScheduler;
  let logger: MemoryLogger;
  let published: UpdateStatus[];
  let updates: UpdatesFacade;

  const setup = (enabled = true) => {
    updater = new FakeUpdater(enabled);
    scheduler = new ManualScheduler();
    logger = new MemoryLogger();
    published = [];
    updates = new UpdatesFacade(updater, { publish: (s) => published.push(s) }, scheduler, logger, POLICY);
  };
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  beforeEach(() => setup());

  it('agenda a primeira verificação pouco depois de abrir e depois periodicamente', async () => {
    updates.start();
    expect(updater.checks).toBe(0);
    expect(scheduler.once.map((t) => t.delayMs)).toEqual([15_000]);
    expect(scheduler.repeating.map((t) => t.intervalMs)).toEqual([4 * 3_600_000]);

    scheduler.runOnce();
    await flush();
    expect(updater.checks).toBe(1);
    expect(updates.status()).toEqual({ state: 'up-to-date' });

    scheduler.tick();
    await flush();
    expect(updater.checks).toBe(2);
  });

  it('baixa em segundo plano e avisa a interface só com mudanças reais', async () => {
    updater.onCheck = [
      { type: 'checking' },
      { type: 'available', version: '1.2.0' },
      { type: 'progress', percent: 10.2 },
      { type: 'progress', percent: 10.9 },
      { type: 'progress', percent: 55 },
      { type: 'downloaded', version: '1.2.0' }
    ];
    updates.start();
    await updates.checkNow();

    expect(published).toEqual([
      { state: 'checking' },
      { state: 'downloading', version: '1.2.0', percent: 0 },
      { state: 'downloading', version: '1.2.0', percent: 10 },
      { state: 'downloading', version: '1.2.0', percent: 55 },
      { state: 'ready', version: '1.2.0' }
    ]);
    expect(updates.status()).toEqual({ state: 'ready', version: '1.2.0' });
  });

  it('com a versão pronta, não verifica de novo e instala quando pedido', async () => {
    updater.onCheck = [{ type: 'downloaded', version: '1.2.0' }];
    updates.start();
    await updates.checkNow();
    scheduler.tick();
    await flush();
    expect(updater.checks).toBe(1);

    updates.installNow();
    expect(updater.installs).toBe(1);
    expect(logger.lines).toContain('info: Instalando a versão 1.2.0 a pedido da usuária.');
  });

  it('não instala quando não há versão pronta', () => {
    updates.start();
    expect(() => updates.installNow()).toThrow(DomainError);
    expect(updater.installs).toBe(0);
  });

  it('sem internet, registra no log, não quebra e tenta de novo no próximo ciclo', async () => {
    updates.start();
    updater.failNextCheck = new Error('net::ERR_INTERNET_DISCONNECTED');
    await expect(updates.checkNow()).resolves.toBeUndefined();
    expect(updates.status()).toEqual({ state: 'error', message: 'net::ERR_INTERNET_DISCONNECTED' });
    expect(logger.lines.some((l) => l.startsWith('warn: Não foi possível verificar atualizações'))).toBe(true);

    await updates.checkNow();
    expect(updater.checks).toBe(2);
    expect(updates.status()).toEqual({ state: 'up-to-date' });
  });

  it('não dispara duas verificações ao mesmo tempo', async () => {
    updates.start();
    await Promise.all([updates.checkNow(), updates.checkNow()]);
    expect(updater.checks).toBe(1);
  });

  it('fora do instalador (desenvolvimento), fica desativada e não agenda nada', async () => {
    setup(false);
    updates.start();
    await updates.checkNow();
    expect(updates.status()).toEqual({ state: 'disabled' });
    expect(scheduler.once).toEqual([]);
    expect(scheduler.repeating).toEqual([]);
    expect(updater.checks).toBe(0);
  });

  it('iniciar duas vezes não duplica os agendamentos', () => {
    updates.start();
    updates.start();
    expect(scheduler.once).toHaveLength(1);
    expect(scheduler.repeating).toHaveLength(1);
  });
});
