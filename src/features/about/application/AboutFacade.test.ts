import { describe, expect, it } from 'vitest';
import { DomainError } from '@shared/domain/DomainError';
import type { AppInfo } from '../domain/AppInfo';
import { AboutFacade } from './AboutFacade';

const runtime = { electron: '45.6.0', chrome: '142.0.0.0', node: '24.23.0' };
const facadeFor = (info: Partial<AppInfo>) => new AboutFacade({ current: () => ({ name: 'nessadaia Maker 3D', version: '1.2.0', ...runtime, ...info }) });

describe('Sobre', () => {
  it('mostra o nome e a versão instalada como na tag do GitHub', () => {
    expect(facadeFor({}).info()).toEqual({ name: 'nessadaia Maker 3D', version: '1.2.0', versionLabel: 'v1.2.0', ...runtime });
  });

  it('aceita versões de pré-lançamento', () => {
    expect(facadeFor({ version: '2.0.0-beta.1' }).info().versionLabel).toBe('v2.0.0-beta.1');
  });

  it('recusa versão fora do padrão SemVer', () => {
    expect(() => facadeFor({ version: '1.2' }).info()).toThrow(DomainError);
    expect(() => facadeFor({ name: ' ' }).info()).toThrow('nome do app');
  });
});
