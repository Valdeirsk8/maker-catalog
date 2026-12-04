import { assertDomain } from '@shared/domain/DomainError';
import { normalizeSearchText } from '@shared/domain/SearchText';
import { buildWhatsAppUrl } from '@features/sharing/domain/WhatsAppLink';
import type { Selection } from '../domain/Selection';
import { captionMessage } from '../domain/SelectionLinks';
import { brl } from '../domain/SelectionText';
import { fileNameOf, toSelectionDTO } from './selectionMapper';
import type {
  GeneratedSelectionDTO,
  GenerateSelectionInput,
  QuoteDraftDTO,
  ReuseDraftDTO,
  SelectionDefaultsDTO,
  SelectionDTO,
  SelectionFileDTO,
  SelectionsService,
  WhatsAppOpener
} from './SelectionsService';
import { GenerateSelectionPdf, type GenerateSelectionPorts } from './use-cases/GenerateSelectionPdf';

export interface SelectionsPorts extends GenerateSelectionPorts {
  whatsapp: WhatsAppOpener;
}

export class SelectionsFacade implements SelectionsService {
  private readonly generator: GenerateSelectionPdf;

  constructor(private readonly p: SelectionsPorts) {
    this.generator = new GenerateSelectionPdf(p);
  }

  defaults(): SelectionDefaultsDTO {
    const today = this.p.clock.today();
    return { today: today.iso, validUntil: today.addDays(this.p.atelier.get().quoteValidityDays).iso, folder: this.p.files.folder() };
  }

  list(search = ''): SelectionDTO[] {
    const term = normalizeSearchText(search);
    const code = /^l?\s*(\d+)$/.exec(term)?.[1];
    const existing = this.existingProducts();
    const today = this.p.clock.today();
    return this.p.selections
      .findAll()
      .filter((s) => !term || (code !== undefined && String(s.code) === code) || [s.title, s.recipientName].some((t) => normalizeSearchText(t).includes(term)))
      .map((s) => toSelectionDTO(s, existing, today));
  }

  get(id: string): SelectionDTO | null {
    const s = this.p.selections.findById(id);
    return s ? toSelectionDTO(s, this.existingProducts(), this.p.clock.today()) : null;
  }

  generate(input: GenerateSelectionInput): Promise<GeneratedSelectionDTO> {
    return this.generator.execute(input);
  }

  async fileInfo(id: string): Promise<SelectionFileDTO | null> {
    const s = this.p.selections.findById(id);
    if (!s) return null;
    const fileName = fileNameOf(s);
    const size = await this.p.files.size(fileName);
    if (size === null) return null;
    return { fileName, folder: this.p.files.folder(), path: this.p.files.pathOf(fileName), pages: s.pageCount, sizeBytes: size };
  }

  setPinned(id: string, pinned: boolean): SelectionDTO {
    const s = this.require(id).withPinned(pinned);
    this.p.selections.save(s);
    return toSelectionDTO(s, this.existingProducts(), this.p.clock.today());
  }

  remove(id: string): void {
    this.p.selections.delete(id);
  }

  /** "Reusar": os mesmos itens, na mesma ordem, sem os que saíram do catálogo (bloqueado se nenhum sobrar). */
  reuse(id: string): ReuseDraftDTO {
    const s = this.require(id);
    const productIds = s.survivingProductIds(this.existingProducts());
    assertDomain(productIds.length > 0, `Nenhum produto da ${s.label} está mais no catálogo: não dá para reusar.`);
    const today = this.p.clock.today();
    return {
      productIds,
      title: s.title,
      orderBy: s.orderBy && !s.orderBy.isBefore(today) ? s.orderBy.iso : null,
      removedCount: s.items.length - productIds.length
    };
  }

  /**
   * "Criar orçamento" com os itens que a cliente escolheu: até a validade, o preço da lista;
   * depois, o atual. Produto excluído vira item de descrição livre com o nome e o preço da lista.
   */
  quoteDraft(id: string, positions: number[]): QuoteDraftDTO {
    const s = this.require(id);
    const chosen = s.items.filter((i) => positions.includes(i.position));
    assertDomain(chosen.length > 0, 'Marque os itens que a cliente escolheu.');
    const today = this.p.clock.today();
    const customer = s.customerId ? this.p.customers.findById(s.customerId) : null;
    return {
      customerId: customer?.id ?? null,
      customerSearch: customer ? '' : s.recipientName,
      items: chosen.map((item) => {
        const product = item.productId ? this.p.products.findById(item.productId) : null;
        const price = s.priceFor(item, today, product?.price ?? null);
        const listPrice = !product || !s.isExpired(today);
        return {
          productId: product?.id ?? null,
          description: product?.name ?? item.productName,
          quantity: 1,
          unitPriceCents: price.cents,
          hint: listPrice ? `Preço da lista ${s.label}: ${brl(item.price.cents)} cada` : null
        };
      })
    };
  }

  /** WhatsApp da cliente com a legenda; sem cliente cadastrada (ou sem WhatsApp), só com o texto. */
  async openConversation(id: string): Promise<void> {
    const s = this.require(id);
    const customer = s.customerId ? this.p.customers.findById(s.customerId) : null;
    await this.p.whatsapp.open(buildWhatsAppUrl(captionMessage(s.firstName, s.title), customer?.phone ?? ''));
  }

  showInFolder(id: string): Promise<void> {
    return this.p.files.showInFolder(fileNameOf(this.require(id)));
  }

  openPdf(id: string): Promise<void> {
    return this.p.files.open(fileNameOf(this.require(id)));
  }

  private require(id: string): Selection {
    const s = this.p.selections.findById(id);
    assertDomain(s, 'Esta seleção não existe mais.');
    return s;
  }

  private existingProducts(): Set<string> {
    return new Set(this.p.products.findAll().map((p) => p.id));
  }
}
