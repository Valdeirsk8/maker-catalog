import type { AppInfo } from '../domain/AppInfo';

export interface AppInfoDTO {
  name: string;
  version: string;
  /** Versão como aparece para a usuária: "v1.2.0". */
  versionLabel: string;
  electron: string;
  chrome: string;
  node: string;
}

/** Porta de entrada (driving port) da tela "Sobre". */
export interface AboutService {
  info(): AppInfoDTO;
}

export const ABOUT_FEATURE = 'about';
export const ABOUT_METHODS = ['info'] as const satisfies readonly (keyof AboutService)[];

/** Porta de saída: de onde vêm o nome e a versão do app instalado. */
export interface AppInfoProvider {
  current(): AppInfo;
}
