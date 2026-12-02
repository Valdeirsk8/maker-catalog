import type { BackupFilePort, ImportResultDTO } from '../BackupService';
import type { BackupTranslator } from '../BackupTranslator';
import type { DataStore } from '../DataStore';

/** Restaura um backup .json, substituindo todos os dados atuais (tudo ou nada). */
export class ImportBackup {
  constructor(
    private readonly store: DataStore,
    private readonly translator: BackupTranslator,
    private readonly files: BackupFilePort
  ) {}

  async execute(): Promise<ImportResultDTO> {
    const json = await this.files.open();
    if (json === null) return { imported: false, products: 0, orders: 0, transactions: 0 };
    return this.fromJson(json);
  }

  fromJson(json: string): ImportResultDTO {
    const contents = this.translator.parse(json);
    this.store.replaceAll(contents);
    return {
      imported: true,
      products: contents.products.length,
      orders: contents.orders.length,
      transactions: contents.transactions.length
    };
  }
}
