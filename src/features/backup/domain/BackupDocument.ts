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
  /** Etiquetas do produto (desde a versão 7). Ausente em backups antigos: sem etiquetas. */
  tags?: string[];
}

/** Pedido até a versão 5: um item e o status do pagamento. Ainda é lido nos backups antigos. */
export interface BackupOrderV1 {
  id: string;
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

/** Item do pedido (desde a versão 6). Valores em reais. */
export interface BackupOrderItemV6 {
  id: string;
  productId: string | null;
  desc: string;
  qty: number;
  amount: number;
  /** AAAA-MM-DD em que o item entrou no pedido; vazio nos itens antigos. */
  added: string;
}

/** Passo da linha do tempo de contato do pedido (desde a versão 9). Valor em reais. */
export interface BackupOrderEventV9 {
  id: string;
  /** AAAA-MM-DDTHH:mm:ss, hora local. */
  at: string;
  kind: 'whatsapp_opened' | 'approved' | 'status_changed';
  /** Etapa da mensagem aberta, ou o status novo. */
  stage: string;
  /** Pix enviado junto, em reais; `null` = sem Pix. */
  amount: number | null;
  /** AAAA-MM-DD prometido no orçamento; vazio fora do orçamento e da retomada. */
  validUntil: string;
}

/** Pedido desde a versão 6: cliente do cadastro, vários itens e o valor já recebido. */
export interface BackupOrderV6 {
  id: string;
  customerId: string;
  /** Nome e telefone da cliente, cópia do cadastro para leitura humana. */
  client: string;
  phone: string;
  items: BackupOrderItemV6[];
  /** Já recebido, em reais. */
  paid: number;
  due: string;
  status: string;
  notes: string;
  /** Desde a versão 9. Ausente em backups antigos: o pedido entra com a linha do tempo vazia. */
  events?: BackupOrderEventV9[];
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

/** Item de uma seleção em PDF (desde a versão 8): o número na lista e a cópia do nome e do preço (em reais). */
export interface BackupSelectionItemV8 {
  id: string;
  productId: string | null;
  name: string;
  price: number;
}

/** Seleção de produtos em PDF (desde a versão 8). O código ("L12") é preservado na restauração. */
export interface BackupSelectionV8 {
  id: string;
  code: number;
  title: string;
  customerId: string | null;
  /** Nome completo ou digitado; vazio = sem destinatário. */
  recipient: string;
  /** AAAA-MM-DD. */
  validUntil: string;
  /** AAAA-MM-DD; vazio = sem "Peça até". */
  orderBy: string;
  pinned: boolean;
  created: string;
  /** Na ordem da lista (item 1 primeiro). */
  items: BackupSelectionItemV8[];
}

/** Dados do ateliê (desde a versão 8). Os campos ausentes mantêm os atuais na importação. */
export interface BackupAtelierV8 {
  /** Só os dígitos; vazio = sem WhatsApp cadastrado. */
  whatsapp: string;
  validityDays: number;
  /** Desde a versão 9. Chave vazia = sem Pix. */
  pix?: { type: string; key: string; name: string; city: string };
  /** Desde a versão 9: sinal sugerido, em %. */
  depositPercent?: number;
  /** Desde a versão 9: assinatura das mensagens. */
  signature?: string;
  /** Desde a versão 10: nome do ateliê (vazio = sem nome). */
  brandName?: string;
}

export interface BackupDocument {
  app?: string;
  version?: number;
  exportedAt?: string;
  isDemo: boolean;
  products: BackupProductV1[];
  /** Versão 6: `BackupOrderV6`. Até a versão 5: `BackupOrderV1`. */
  orders: (BackupOrderV6 | BackupOrderV1)[];
  transactions: BackupTransactionV1[];
  /** Desde a versão 3. Ausente em backups antigos: as categorias atuais são mantidas. */
  categories?: BackupCategoryV3[];
  /** Desde a versão 4. Ausente em backups antigos: as categorias atuais são mantidas. */
  productCategories?: BackupProductCategoryV4[];
  /** Desde a versão 6. Ausente em backups antigos: as clientes são criadas a partir dos pedidos. */
  customers?: BackupCustomerV6[];
  /** Desde a versão 8. Ausente em backups antigos: importa sem seleções. */
  selections?: BackupSelectionV8[];
  /** Último código de seleção já usado (os códigos nunca são reciclados). */
  lastSelectionCode?: number;
  /** Desde a versão 8. Ausente em backups antigos: os Dados do ateliê atuais são mantidos. */
  atelier?: BackupAtelierV8;
}

/** Até a 1.10.0 o id era o do nome antigo do app; a importação não confere este campo, então os dois entram. */
export const BACKUP_APP_ID = 'maker-catalog';
export const BACKUP_VERSION = 10;
