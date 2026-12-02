import type { Clock } from '@shared/application/Clock';
import type { BackupFilePort, ExportResultDTO } from '../BackupService';
import type { BackupTranslator } from '../BackupTranslator';
import type { DataStore } from '../DataStore';

export class ExportBackup {
  constructor(
    private readonly store: DataStore,
    private readonly translator: BackupTranslator,
    private readonly files: BackupFilePort,
    private readonly clock: Clock
  ) {}

  async execute(): Promise<ExportResultDTO> {
    const json = this.translator.serialize(this.store.read(), new Date().toISOString());
    const path = await this.files.save(`nessadaia-maker3d-backup-${this.clock.today().iso}.json`, json);
    return { path };
  }
}
