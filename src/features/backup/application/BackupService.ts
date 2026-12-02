export interface AppStatusDTO {
  isDemo: boolean;
}

export interface ExportResultDTO {
  /** Caminho salvo, ou null se a usuária cancelou. */
  path: string | null;
}

export interface ImportResultDTO {
  imported: boolean;
  products: number;
  orders: number;
  transactions: number;
}

/** Porta de saída: escolha e leitura/escrita do arquivo de backup. */
export interface BackupFilePort {
  save(defaultFileName: string, content: string): Promise<string | null>;
  open(): Promise<string | null>;
}

/** Porta de entrada (driving port) da feature Backup & Dados de Exemplo. */
export interface BackupService {
  status(): AppStatusDTO;
  exportToFile(): Promise<ExportResultDTO>;
  importFromFile(): Promise<ImportResultDTO>;
  clearDemoData(): AppStatusDTO;
}

export const BACKUP_FEATURE = 'backup';
export const BACKUP_METHODS = ['status', 'exportToFile', 'importFromFile', 'clearDemoData'] as const satisfies readonly (keyof BackupService)[];
