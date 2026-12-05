import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { assertDomain } from '@shared/domain/DomainError';
import { LocalDate } from '@shared/domain/LocalDate';
import type { AtelierProfileRepository } from '@features/atelier/domain/AtelierProfileRepository';
import type { Product } from '@features/catalog/domain/Product';
import type { ProductRepository } from '@features/catalog/domain/ProductRepository';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import { MAX_SELECTION_ITEMS, Selection } from '../../domain/Selection';
import { selectionDocumentHtml, type SelectionDocumentItem } from '../../domain/SelectionDocument';
import type { SelectionRepository } from '../../domain/SelectionRepository';
import { fileNameOf, toSelectionDTO } from '../selectionMapper';
import type { GeneratedSelectionDTO, GenerateSelectionInput, ImageResolver, PdfRenderer, SelectionFiles } from '../SelectionsService';

export interface GenerateSelectionPorts {
  selections: SelectionRepository;
  products: ProductRepository;
  customers: CustomerRepository;
  atelier: AtelierProfileRepository;
  renderer: PdfRenderer;
  images: ImageResolver;
  files: SelectionFiles;
  ids: IdGenerator;
  clock: Clock;
  uow: UnitOfWork;
}

/**
 * Gera (ou regera, no "Ajustar") a seleção: monta o HTML só com os dados públicos
 * dos produtos e o primeiro nome da cliente, grava o PDF na pasta fixa sem
 * perguntar nada e salva a seleção. Se a gravação falhar, nada é salvo.
 */
export class GenerateSelectionPdf {
  constructor(private readonly p: GenerateSelectionPorts) {}

  async execute(input: GenerateSelectionInput): Promise<GeneratedSelectionDTO> {
    const { p } = this;
    const atelier = p.atelier.get();
    assertDomain(atelier.hasWhatsApp, 'Cadastre o WhatsApp do ateliê (com DDD) para gerar o PDF: é para ele que vão as respostas.');

    const ids = [...new Set(input.productIds)];
    assertDomain(ids.length <= MAX_SELECTION_ITEMS, `O PDF pode ter até ${MAX_SELECTION_ITEMS} produtos.`);
    const products = ids.map((id) => p.products.findById(id)).filter((x): x is Product => x !== null);
    assertDomain(products.length > 0, 'Os produtos escolhidos não estão mais no catálogo.');

    const today = p.clock.today();
    assertDomain(String(input.validUntil ?? '').trim() !== '', 'Informe até quando os preços valem.');
    const validUntil = LocalDate.parse(input.validUntil);
    assertDomain(!validUntil.isBefore(today), 'A validade dos preços não pode ser antes de hoje.');
    const orderBy = input.orderBy ? LocalDate.parse(input.orderBy) : null;
    assertDomain(!orderBy || !orderBy.isBefore(today), 'O "Peça até" não pode ser antes de hoje.');

    const customer = input.customerId ? p.customers.findById(input.customerId) : null;
    const revision = {
      title: input.title,
      customerId: customer?.id ?? null,
      recipientName: customer ? customer.name : String(input.recipientName ?? ''),
      validUntil,
      orderBy,
      items: products.map((product) => ({ id: p.ids.next(), productId: product.id, productName: product.name, price: product.price }))
    };

    const previous = input.selectionId ? p.selections.findById(input.selectionId) : null;
    assertDomain(!input.selectionId || previous, 'Esta seleção não existe mais. Gere uma nova.');
    const selection = previous
      ? previous.revise(revision)
      : Selection.create({ id: p.ids.next(), code: p.selections.lastCode() + 1, pinned: false, createdAt: today, ...revision });

    const pictures = await Promise.all(products.map((product) => this.picture(product)));
    const items: SelectionDocumentItem[] = products.map((product, i) => ({
      number: i + 1,
      name: product.name,
      priceCents: product.price.cents,
      description: product.description,
      image: pictures[i]!,
      category: product.category
    }));
    const pdf = await p.renderer.render(
      selectionDocumentHtml({
        title: selection.title,
        firstName: selection.firstName,
        label: selection.label,
        items,
        validUntil: selection.validUntil,
        orderBy: selection.orderBy,
        atelierPhone: atelier.whatsappPhone,
        brandName: atelier.brandName
      })
    );

    const fileName = fileNameOf(selection);
    await p.files.write(fileName, pdf);
    // "Ajustar" com outro título ou outro nome: o arquivo antigo da mesma lista sai da pasta.
    const oldName = previous ? fileNameOf(previous) : null;
    if (oldName && oldName.toLowerCase() !== fileName.toLowerCase()) await p.files.remove(oldName);
    p.uow.run(() => p.selections.save(selection));

    const existing = new Set(products.map((x) => x.id));
    return {
      selection: toSelectionDTO(selection, existing, today),
      file: { fileName, folder: p.files.folder(), path: p.files.pathOf(fileName), pages: selection.pageCount, sizeBytes: pdf.byteLength }
    };
  }

  /** Foto pronta para o PDF; qualquer falha vira o marcador neutro (a geração não trava). */
  private async picture(product: Product): Promise<string | null> {
    if (!product.image) return null;
    try {
      return await this.p.images.resolve(product.image);
    } catch {
      return null;
    }
  }
}
