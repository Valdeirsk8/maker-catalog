/**
 * Formato do arquivo de backup (.json). É o MESMO formato do protótipo web
 * validado, para que backups antigos possam ser importados e os novos
 * continuem abrindo na versão web. Valores monetários em reais.
 */
export interface BackupProductV1 {
  id: string;
  name: string;
  category: string;
  price: number;
  image: string;
  desc: string;
  internal: string;
}

export interface BackupOrderV1 {
  id: string;
  /** Desde a versão 6: a cliente do cadastro (`customers`). */
  customerId?: string;
  /** Nome e telefone da cliente. Desde a versão 6 são cópia do cadastro, para leitura humana e versões antigas. */
  client: string;
  phone: string;
  item: string;
  qty: number;
  total: number;
  /** AAAA-MM-DD; vazio = prazo "A Definir" (desde a versão 5). */
  due: string;
  status: string;
  payment: string;
  notes: string;
}

export interface BackupTransactionV1 {
  id: string;
  type: string;
  category: string;
  desc: string;
  amount: number;
  date: string;
}

/** Categoria financeira criada pela usuária (as padrão não vão no arquivo). */
export interface BackupCategoryV3 {
  id: string;
  type: string;
  name: string;
}

/** Categoria de produtos criada pela usuária (as padrão não vão no arquivo). */
export interface BackupProductCategoryV4 {
  id: string;
  name: string;
}

/** Cliente do cadastro (desde a versão 6). */
export interface BackupCustomerV6 {
  id: string;
  name: string;
  /** Só os dígitos; vazio = sem WhatsApp. */
  phone: string;
  address: string;
}

export interface BackupDocument {
  app?: string;
  version?: number;
  exportedAt?: string;
  isDemo: boolean;
  products: BackupProductV1[];
  orders: BackupOrderV1[];
  transactions: BackupTransactionV1[];
  /** Desde a versão 3. Ausente em backups antigos: as categorias atuais são mantidas. */
  categories?: BackupCategoryV3[];
  /** Desde a versão 4. Ausente em backups antigos: as categorias atuais são mantidas. */
  productCategories?: BackupProductCategoryV4[];
  /** Desde a versão 6. Ausente em backups antigos: as clientes são criadas a partir dos pedidos. */
  customers?: BackupCustomerV6[];
}

export const BACKUP_APP_ID = 'nessadaia-maker-3d';
export const BACKUP_VERSION = 6;
