import type { Clock } from '@shared/application/Clock';
import type { AppStateRepository } from '../domain/AppStateRepository';
import { buildDemoDocument } from '../domain/DemoData';
import type { AppStatusDTO, BackupFilePort, BackupService, ExportResultDTO, ImportResultDTO } from './BackupService';
import type { BackupTranslator } from './BackupTranslator';
import type { DataStore } from './DataStore';
import { ExportBackup } from './use-cases/ExportBackup';
import { ImportBackup } from './use-cases/ImportBackup';

export class BackupFacade implements BackupService {
  private readonly exportBackup: ExportBackup;
  private readonly importBackup: ImportBackup;

  constructor(
    private readonly store: DataStore,
    private readonly translator: BackupTranslator,
    files: BackupFilePort,
    private readonly appState: AppStateRepository,
    private readonly clock: Clock
  ) {
    this.exportBackup = new ExportBackup(store, translator, files, clock);
    this.importBackup = new ImportBackup(store, translator, files);
  }

  /** Na primeira execução, carrega os exemplos para a usuária conhecer o app. */
  seedDemoOnFirstRun(): boolean {
    if (this.appState.isInitialized()) return false;
    this.store.replaceAll(this.translator.parse(JSON.stringify(buildDemoDocument(this.clock.today()))));
    return true;
  }

  status(): AppStatusDTO {
    return { isDemo: this.appState.isDemo() };
  }

  exportToFile(): Promise<ExportResultDTO> {
    return this.exportBackup.execute();
  }

  importFromFile(): Promise<ImportResultDTO> {
    return this.importBackup.execute();
  }

  importFromJson(json: string): ImportResultDTO {
    return this.importBackup.fromJson(json);
  }

  /** "Limpar Exemplos": apaga tudo para começar o cadastro real do zero. */
  clearDemoData(): AppStatusDTO {
    // As categorias financeiras são cadastro da usuária, não exemplo: ficam.
    this.store.replaceAll({ isDemo: false, products: [], customers: [], orders: [], transactions: [] });
    return this.status();
  }
}
