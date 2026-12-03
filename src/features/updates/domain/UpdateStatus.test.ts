import { describe, expect, it } from 'vitest';
import { canCheckForUpdates, nextUpdateStatus, type UpdateStatus } from './UpdateStatus';

const idle: UpdateStatus = { state: 'idle' };

describe('Situação da atualização', () => {
  it('segue o caminho normal: verificando → baixando → pronta', () => {
    let status = nextUpdateStatus(idle, { type: 'checking' });
    expect(status).toEqual({ state: 'checking' });
    status = nextUpdateStatus(status, { type: 'available', version: '1.2.0' });
    expect(status).toEqual({ state: 'downloading', version: '1.2.0', percent: 0 });
    status = nextUpdateStatus(status, { type: 'progress', percent: 42.7 });
    expect(status).toEqual({ state: 'downloading', version: '1.2.0', percent: 42 });
    status = nextUpdateStatus(status, { type: 'downloaded', version: '1.2.0' });
    expect(status).toEqual({ state: 'ready', version: '1.2.0' });
  });

  it('sem versão nova, fica em dia', () => {
    expect(nextUpdateStatus({ state: 'checking' }, { type: 'not-available' })).toEqual({ state: 'up-to-date' });
  });

  it('uma versão pronta não se perde por falha ou verificação posterior', () => {
    const ready: UpdateStatus = { state: 'ready', version: '1.2.0' };
    expect(nextUpdateStatus(ready, { type: 'error', message: 'sem internet' })).toBe(ready);
    expect(nextUpdateStatus(ready, { type: 'checking' })).toBe(ready);
    expect(nextUpdateStatus(ready, { type: 'not-available' })).toBe(ready);
    expect(nextUpdateStatus(ready, { type: 'downloaded', version: '1.3.0' })).toEqual({ state: 'ready', version: '1.3.0' });
  });

  it('ignora progresso fora do download e limita o percentual', () => {
    expect(nextUpdateStatus(idle, { type: 'progress', percent: 50 })).toBe(idle);
    const downloading: UpdateStatus = { state: 'downloading', version: '1.2.0', percent: 10 };
    expect(nextUpdateStatus(downloading, { type: 'progress', percent: 140 })).toMatchObject({ percent: 100 });
  });

  it('desativada continua desativada', () => {
    const disabled: UpdateStatus = { state: 'disabled' };
    expect(nextUpdateStatus(disabled, { type: 'downloaded', version: '9.9.9' })).toBe(disabled);
  });

  it('só verifica quando nada está em andamento', () => {
    expect(canCheckForUpdates(idle)).toBe(true);
    expect(canCheckForUpdates({ state: 'up-to-date' })).toBe(true);
    expect(canCheckForUpdates({ state: 'error', message: 'x' })).toBe(true);
    expect(canCheckForUpdates({ state: 'checking' })).toBe(false);
    expect(canCheckForUpdates({ state: 'downloading', version: '1', percent: 1 })).toBe(false);
    expect(canCheckForUpdates({ state: 'ready', version: '1' })).toBe(false);
    expect(canCheckForUpdates({ state: 'disabled' })).toBe(false);
  });
});
