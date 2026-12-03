import { assertDomain } from '@shared/domain/DomainError';

/** Identificação da versão instalada do app, mostrada na tela "Sobre". */
export interface AppInfo {
  readonly name: string;
  /** Versão do app no formato SemVer (ex.: 1.2.0). */
  readonly version: string;
  readonly electron: string;
  readonly chrome: string;
  readonly node: string;
}

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

export const AppInfo = {
  create(info: AppInfo): AppInfo {
    assertDomain(info.name.trim().length > 0, 'O nome do app é obrigatório.');
    assertDomain(SEMVER.test(info.version), `Versão inválida: "${info.version}".`);
    return Object.freeze({ ...info, name: info.name.trim() });
  },

  /** "v1.2.0" — como a versão aparece para a usuária (igual às tags do GitHub). */
  label(info: Pick<AppInfo, 'version'>): string {
    return `v${info.version}`;
  }
};
