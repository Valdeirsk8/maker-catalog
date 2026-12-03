import { app } from 'electron';
import type { AppInfo } from '../domain/AppInfo';
import type { AppInfoProvider } from '../application/AboutService';

/** Lê a versão do app instalado (a mesma do package.json / da tag do GitHub). */
export class ElectronAppInfo implements AppInfoProvider {
  current(): AppInfo {
    return {
      name: app.getName(),
      version: app.getVersion(),
      electron: process.versions.electron ?? '',
      chrome: process.versions.chrome ?? '',
      node: process.versions.node
    };
  }
}
