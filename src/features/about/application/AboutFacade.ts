import { AppInfo } from '../domain/AppInfo';
import type { AboutService, AppInfoDTO, AppInfoProvider } from './AboutService';

export class AboutFacade implements AboutService {
  constructor(private readonly provider: AppInfoProvider) {}

  info(): AppInfoDTO {
    const info = AppInfo.create(this.provider.current());
    return { ...info, versionLabel: AppInfo.label(info) };
  }
}
