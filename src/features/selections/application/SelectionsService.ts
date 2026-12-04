export interface SelectionItemDTO {
  /** Número do item na lista (1..N). */
  position: number;
  productId: string | null;
  /** Nome e preço como foram enviados. */
  productName: string;
  priceCents: number;
  /** O produto ainda está no catálogo. */
  exists: boolean;
}

export interface SelectionDTO {
  id: string;
  code: number;
  /** "L12". */
  label: string;
  title: string;
  customerId: string | null;
  /** Nome completo ou digitado (vazio = sem destinatário). */
  recipientName: string;
  firstName: string;
  /** AAAA-MM-DD. */
  validUntil: string;
  orderBy: string | null;
  pinned: boolean;
  createdAt: string;
  /** Passou da validade. */
  expired: boolean;
  /** Itens cujo produto saiu do catálogo. */
  missingCount: number;
  items: SelectionItemDTO[];
  /** Nome do PDF na pasta de seleções. */
  fileName: string;
}

export interface GenerateSelectionInput {
  /** "Ajustar seleção": regera a mesma seleção (mesmo código). Vazio = seleção nova. */
  selectionId?: string | null;
  /** Na ordem em que foram marcados (é a numeração do PDF). */
  productIds: string[];
  title: string;
  /** Cliente do cadastro; sem ela, vale o nome digitado (ou nenhum). */
  customerId?: string | null;
  recipientName: string;
  /** AAAA-MM-DD. */
  validUntil: string;
  orderBy: string | null;
}

export interface SelectionFileDTO {
  fileName: string;
  folder: string;
  path: string;
  pages: number;
  sizeBytes: number;
}

export interface GeneratedSelectionDTO {
  selection: SelectionDTO;
  file: SelectionFileDTO;
}

export interface SelectionDefaultsDTO {
  today: string;
  /** Hoje + a validade dos Dados do ateliê. */
  validUntil: string;
  folder: string;
}

/** "Reusar": os itens que sobraram, na mesma ordem, e o título anterior. */
export interface ReuseDraftDTO {
  productIds: string[];
  title: string;
  orderBy: string | null;
  removedCount: number;
}

/** Rascunho de pedido para "Criar orçamento" (o formulário abre; nada é salvo). */
export interface QuoteDraftItemDTO {
  productId: string | null;
  description: string;
  quantity: number;
  unitPriceCents: number;
  /** "Preço da lista L12: R$ 14,00 cada" quando vale o preço da lista. */
  hint: string | null;
}

export interface QuoteDraftDTO {
  /** A cliente da seleção, se ainda estiver cadastrada. */
  customerId: string | null;
  /** Sem cliente cadastrada: o nome da seleção vem na busca, para escolher ou cadastrar. */
  customerSearch: string;
  items: QuoteDraftItemDTO[];
}

/** Porta de entrada (driving port) das seleções de produtos em PDF. */
export interface SelectionsService {
  defaults(): SelectionDefaultsDTO;
  /** Busca por título, cliente ou código ("L12"). Fixadas primeiro. */
  list(search?: string): SelectionDTO[];
  get(id: string): SelectionDTO | null;
  generate(input: GenerateSelectionInput): Promise<GeneratedSelectionDTO>;
  fileInfo(id: string): Promise<SelectionFileDTO | null>;
  setPinned(id: string, pinned: boolean): SelectionDTO;
  /** Exclui a seleção (o PDF fica na pasta). */
  remove(id: string): void;
  reuse(id: string): ReuseDraftDTO;
  quoteDraft(id: string, positions: number[]): QuoteDraftDTO;
  /** Abre o WhatsApp da cliente (ou só com o texto) com a legenda. */
  openConversation(id: string): Promise<void>;
  showInFolder(id: string): Promise<void>;
  openPdf(id: string): Promise<void>;
}

export const SELECTIONS_FEATURE = 'selections';
export const SELECTIONS_METHODS = [
  'defaults',
  'list',
  'get',
  'generate',
  'fileInfo',
  'setPinned',
  'remove',
  'reuse',
  'quoteDraft',
  'openConversation',
  'showInFolder',
  'openPdf'
] as const satisfies readonly (keyof SelectionsService)[];

/** Porta de saída: transforma o HTML do domínio em PDF. */
export interface PdfRenderer {
  render(html: string): Promise<Uint8Array>;
}

/** Porta de saída: prepara a foto do produto para o PDF (`data:` reduzida), ou null para o marcador neutro. */
export interface ImageResolver {
  resolve(source: string): Promise<string | null>;
}

/** Porta de saída: a pasta fixa das seleções (Documentos\nessadaia Maker 3D\Seleções). */
export interface SelectionFiles {
  folder(): string;
  pathOf(fileName: string): string;
  /** Grava (substitui) o PDF. Se ele estiver aberto, falha com uma mensagem para fechar e tentar de novo. */
  write(fileName: string, content: Uint8Array): Promise<void>;
  /** Apaga, se existir. */
  remove(fileName: string): Promise<void>;
  /** Tamanho em bytes, ou null se o arquivo não existe. */
  size(fileName: string): Promise<number | null>;
  showInFolder(fileName: string): Promise<void>;
  /** Abre no visualizador do Windows; falha com a mensagem do sistema. */
  open(fileName: string): Promise<void>;
}

/** Porta de saída: abre um link do WhatsApp. */
export interface WhatsAppOpener {
  open(url: string): Promise<void>;
}
