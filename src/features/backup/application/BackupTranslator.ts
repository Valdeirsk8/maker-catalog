import type { IdGenerator } from '@shared/application/IdGenerator';
import { DomainError } from '@shared/domain/DomainError';
import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import { CatalogCategory } from '@features/catalog/domain/CatalogCategory';
import { Product } from '@features/catalog/domain/Product';
import { MAX_TAGS_PER_PRODUCT, normalizeTagName, PRODUCT_TAG_MAX_LENGTH, tagKey, uniqueTags } from '@features/catalog/domain/ProductTag';
import { CashCategory } from '@features/cashflow/domain/CashCategory';
import { CashTransaction } from '@features/cashflow/domain/CashTransaction';
import { Customer } from '@features/customers/domain/Customer';
import { groupLegacyCustomers } from '@features/customers/domain/LegacyCustomers';
import type { TransactionType } from '@features/cashflow/domain/TransactionCategory';
import { Order } from '@features/orders/domain/Order';
import { OrderEvent, type OrderEventKind } from '@features/orders/domain/OrderEvent';
import type { AtelierProfileProps } from '@features/atelier/domain/AtelierProfile';
import { Selection } from '@features/selections/domain/Selection';
import type { OrderItemProps } from '@features/orders/domain/OrderItem';
import type { ProductionStatus } from '@features/orders/domain/OrderStatus';
import { BACKUP_APP_ID, BACKUP_VERSION, type BackupDocument } from '../domain/BackupDocument';

export interface BackupContents {
  isDemo: boolean;
  products: Product[];
  /** Clientes, na ordem de cadastro (a mais antiga primeiro). */
  customers: Customer[];
  orders: Order[];
  /** Linha do tempo dos pedidos. `undefined` (backup antigo ou "Limpar Exemplos") = vazia. */
  orderEvents?: OrderEvent[];
  transactions: CashTransaction[];
  /** Categorias financeiras. `undefined` (backup antigo) mantém as atuais. */
  cashCategories?: CashCategory[];
  /** Categorias de produtos. `undefined` (backup antigo) mantém as atuais. */
  productCategories?: CatalogCategory[];
  /** Seleções em PDF. `undefined` (backup antigo ou "Limpar Exemplos") = nenhuma. */
  selections?: Selection[];
  /** Último código de seleção usado no arquivo (o contador nunca desce). */
  lastSelectionCode?: number;
  /**
   * Dados do ateliê, só os campos que o arquivo traz (os ausentes mantêm os atuais).
   * `undefined` (backup antigo ou "Limpar Exemplos") mantém todos.
   */
  atelier?: AtelierFields;
}

/** Campos dos Dados do ateliê como vieram (o domínio corrige o que estiver fora do formato). */
export type AtelierFields = Partial<Record<keyof AtelierProfileProps, unknown>>;

type Raw = Record<string, unknown>;
const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(str(v));
  return Number.isFinite(n) ? n : 0;
};
const reais = (v: unknown): Money => Money.fromReais(num(v));
/** Backups até a versão 5 guardavam o status do pagamento; o recebido sai do percentual de cada status. */
const LEGACY_PAID_PERCENT: Record<string, number> = { Pendente: 0, 'Sinal 50% Pago': 50, 'Pago Total': 100 };

/**
 * Etiquetas de um produto do backup, limpas antes de chegar ao domínio (que recusaria
 * o arquivo inteiro): o que não é lista vira nenhuma; itens que não são texto, vazios
 * ou longos demais saem; depois de tirar as repetidas, ficam as 8 primeiras. A grafia
 * de cada etiqueta é a da primeira vez que ela aparece no arquivo.
 */
function sanitizeTags(raw: unknown, spelling: Map<string, string>): string[] {
  if (!Array.isArray(raw)) return [];
  const kept = uniqueTags(
    raw
      .filter((t): t is string => typeof t === 'string')
      .map(normalizeTagName)
      .filter((t) => t.length > 0 && t.length <= PRODUCT_TAG_MAX_LENGTH)
  ).slice(0, MAX_TAGS_PER_PRODUCT);
  // Só as que entraram definem a grafia (uma descartada não pode mudar a de outro produto).
  return kept.map((t) => {
    if (!spelling.has(tagKey(t))) spelling.set(tagKey(t), t);
    return spelling.get(tagKey(t))!;
  });
}

const asObject = (v: unknown): Raw => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new DomainError('registro vazio ou fora do formato.');
  return v as Raw;
};

/**
 * Camada anticorrupção: traduz o JSON de backup (formato do protótipo web)
 * para as entidades de cada feature e vice-versa.
 */
export class BackupTranslator {
  constructor(private readonly ids: IdGenerator) {}

  parse(json: string): BackupContents {
    let doc: Raw;
    try {
      doc = JSON.parse(String(json ?? '').replace(/^\uFEFF/, '')) as Raw;
    } catch {
      throw new DomainError('Erro ao ler o arquivo JSON.');
    }
    if (!doc || !Array.isArray(doc.products) || !Array.isArray(doc.orders) || !Array.isArray(doc.transactions)) {
      throw new DomainError('Arquivo de backup inválido.');
    }
    if (typeof doc.version === 'number' && doc.version > BACKUP_VERSION) {
      throw new DomainError('Este backup foi feito numa versão mais nova do app. Atualize o app para importá-lo.');
    }
    if (
      (doc.categories !== undefined && !Array.isArray(doc.categories)) ||
      (doc.productCategories !== undefined && !Array.isArray(doc.productCategories)) ||
      (doc.customers !== undefined && !Array.isArray(doc.customers)) ||
      (doc.selections !== undefined && !Array.isArray(doc.selections))
    ) {
      throw new DomainError('Arquivo de backup inválido.');
    }

    const rawOrders = (doc.orders as unknown[]).map((o, i) => this.guard(`Pedido ${i + 1}`, () => asObject(o)));
    const { customers, customerOfOrder } = this.parseCustomers(doc.customers as Raw[] | undefined, rawOrders);
    const usedItemIds = new Set<string>();
    const tagSpelling = new Map<string, string>();
    const orders = rawOrders.map((o, i) =>
      this.guard(`Pedido ${i + 1}`, () =>
        Order.create({
          id: str(o.id) || this.ids.next(),
          customerId: customerOfOrder[i]!,
          ...this.parseItemsAndPayment(o, usedItemIds),
          dueDate: str(o.due).trim() ? LocalDate.parse(str(o.due).trim()) : null,
          status: str(o.status) as ProductionStatus,
          notes: str(o.notes)
        })
      )
    );

    return {
      isDemo: doc.isDemo === true,
      customers,
      products: (doc.products as Raw[]).map((p, i) =>
        this.guard(`Produto ${i + 1}`, () =>
          Product.create({
            id: str(p.id) || this.ids.next(),
            name: str(p.name),
            category: str(p.category),
            price: reais(p.price),
            image: str(p.image),
            description: str(p.desc),
            internalNotes: str(p.internal),
            tags: sanitizeTags(p.tags, tagSpelling)
          })
        )
      ),
      orders,
      orderEvents: this.parseOrderEvents(rawOrders, orders),
      transactions: (doc.transactions as Raw[]).map((t, i) =>
        this.guard(`Lançamento ${i + 1}`, () =>
          CashTransaction.create({
            id: str(t.id) || this.ids.next(),
            type: str(t.type) as TransactionType,
            category: str(t.category),
            description: str(t.desc),
            amount: reais(t.amount),
            date: LocalDate.parse(str(t.date))
          })
        )
      ),
      cashCategories: (doc.categories as Raw[] | undefined)?.map((c, i) =>
        this.guard(`Categoria ${i + 1}`, () =>
          CashCategory.create({
            id: str(c.id) || this.ids.next(),
            type: str(c.type) as TransactionType,
            name: str(c.name)
          })
        )
      ),
      productCategories: (doc.productCategories as Raw[] | undefined)?.map((c, i) =>
        this.guard(`Categoria de produto ${i + 1}`, () => CatalogCategory.create({ id: str(c.id) || this.ids.next(), name: str(c.name) }))
      ),
      ...this.parseSelections(doc.selections as unknown[] | undefined, doc.lastSelectionCode),
      ...(doc.atelier !== undefined ? { atelier: this.guard('Dados do ateliê', () => this.parseAtelier(doc.atelier)) } : {})
    };
  }

  /**
   * Seleções com o código preservado (o PDF já enviado cita "L12"). Ids de item
   * repetidos ganham um id novo, como nos itens de pedido; código repetido recusa o arquivo.
   */
  private parseSelections(raw: unknown[] | undefined, lastCode: unknown): Pick<BackupContents, 'selections' | 'lastSelectionCode'> {
    if (raw === undefined) return {};
    const usedItemIds = new Set<string>();
    const usedCodes = new Set<number>();
    const selections = raw.map((value, i) =>
      this.guard(`Seleção ${i + 1}`, () => {
        const s = asObject(value);
        const code = num(s.code);
        if (usedCodes.has(code)) throw new DomainError(`código L${code} repetido.`);
        usedCodes.add(code);
        if (!Array.isArray(s.items)) throw new DomainError('sem itens.');
        return Selection.create({
          id: str(s.id).trim() || this.ids.next(),
          code,
          title: str(s.title),
          customerId: str(s.customerId).trim() || null,
          recipientName: str(s.recipient),
          validUntil: LocalDate.parse(str(s.validUntil).trim()),
          orderBy: str(s.orderBy).trim() ? LocalDate.parse(str(s.orderBy).trim()) : null,
          pinned: s.pinned === true,
          createdAt: LocalDate.parse(str(s.created).trim()),
          items: (s.items as unknown[]).map((v) => {
            const item = asObject(v);
            let id = str(item.id).trim();
            while (!id || usedItemIds.has(id)) id = this.ids.next();
            usedItemIds.add(id);
            return { id, productId: str(item.productId).trim() || null, productName: str(item.name), price: reais(item.price) };
          })
        });
      })
    );
    const counter = Math.trunc(num(lastCode));
    return { selections, lastSelectionCode: Math.max(counter > 0 ? counter : 0, ...selections.map((s) => s.code)) };
  }

  /** Linha do tempo de cada pedido (desde a versão 9). Ids repetidos ganham um id novo. */
  private parseOrderEvents(rawOrders: Raw[], orders: Order[]): OrderEvent[] {
    const usedIds = new Set<string>();
    return rawOrders.flatMap((o, i) => {
      if (o.events === undefined) return [];
      if (!Array.isArray(o.events)) throw new DomainError(`Arquivo de backup inválido — Pedido ${i + 1}: linha do tempo inválida.`);
      return (o.events as unknown[]).map((value, j) =>
        this.guard(`Pedido ${i + 1}, contato ${j + 1}`, () => {
          const e = asObject(value);
          let id = str(e.id).trim();
          while (!id || usedIds.has(id)) id = this.ids.next();
          usedIds.add(id);
          const validUntil = str(e.validUntil).trim();
          return OrderEvent.create({
            id,
            orderId: orders[i]!.id,
            at: str(e.at),
            kind: str(e.kind) as OrderEventKind,
            stage: str(e.stage),
            amount: e.amount === null || e.amount === undefined ? null : reais(e.amount),
            validUntil: validUntil ? LocalDate.parse(validUntil) : null
          });
        })
      );
    });
  }

  /**
   * Dados do ateliê: só os campos presentes (um backup da versão 8, sem Pix, mantém o Pix atual).
   * O que estiver fora do formato volta ao padrão na gravação, sem recusar o arquivo.
   */
  private parseAtelier(raw: unknown): AtelierFields {
    const a = asObject(raw);
    const fields: AtelierFields = { whatsappPhone: a.whatsapp, quoteValidityDays: a.validityDays };
    if (a.pix !== undefined) {
      const pix = asObject(a.pix);
      Object.assign(fields, { pixKeyType: pix.type, pixKey: pix.key, pixName: pix.name, pixCity: pix.city });
    }
    if (a.depositPercent !== undefined) fields.depositPercent = a.depositPercent;
    if (a.signature !== undefined) fields.signature = a.signature;
    if (a.brandName !== undefined) fields.brandName = a.brandName;
    return fields;
  }

  /**
   * Itens e valor recebido. Desde a versão 6: `items` e `paid` (em reais). Antes: um item
   * (`item`, `qty`, `total`) e o status do pagamento, convertido como na migração 7.
   * Ids de item repetidos no arquivo ganham um id novo (o id do item é único no banco).
   */
  private parseItemsAndPayment(o: Raw, usedIds: Set<string>): { items: OrderItemProps[]; paid: Money } {
    const uniqueId = (raw: unknown) => {
      let result = str(raw).trim();
      while (!result || usedIds.has(result)) result = this.ids.next();
      usedIds.add(result);
      return result;
    };
    if (Array.isArray(o.items)) {
      const items = (o.items as unknown[]).map((value) => {
        const i = asObject(value);
        return {
          id: uniqueId(i.id),
          productId: str(i.productId).trim() || null,
          description: str(i.desc),
          quantity: num(i.qty),
          amount: reais(i.amount),
          addedOn: str(i.added).trim() ? LocalDate.parse(str(i.added).trim()) : null
        };
      });
      return { items, paid: reais(o.paid) };
    }
    const payment = str(o.payment);
    if (!Object.hasOwn(LEGACY_PAID_PERCENT, payment)) throw new DomainError('Status de pagamento inválido.');
    const total = reais(o.total);
    return {
      items: [{ id: uniqueId(''), productId: null, description: str(o.item), quantity: Math.trunc(num(o.qty)) || 1, amount: total, addedOn: null }],
      paid: total.percentage(LEGACY_PAID_PERCENT[payment]!)
    };
  }

  /**
   * Clientes do backup, lidas com `restore` (tolerante como a migração 6: dado antigo
   * fora do padrão não impede a importação). Pedidos sem cliente válida (backup
   * anterior à versão 6) ganham clientes pela mesma regra da migração.
   */
  private parseCustomers(raw: Raw[] | undefined, orders: Raw[]): { customers: Customer[]; customerOfOrder: string[] } {
    const customers = (raw ?? []).map((value, i) =>
      this.guard(`Cliente ${i + 1}`, () => {
        const c = asObject(value);
        return Customer.restore({
          id: str(c.id).trim() || this.ids.next(),
          name: str(c.name).trim() || 'Cliente sem nome',
          phone: str(c.phone),
          address: str(c.address)
        });
      })
    );
    const known = new Set(customers.map((c) => c.id));
    const customerOfOrder: string[] = orders.map((o) => (known.has(str(o.customerId).trim()) ? str(o.customerId).trim() : ''));

    const orphans = orders.map((o, i) => ({ o, i })).filter(({ i }) => !customerOfOrder[i]);
    if (orphans.length > 0) {
      const grouping = groupLegacyCustomers(orphans.map(({ o }) => ({ client: str(o.client), phone: str(o.phone) })));
      const created = grouping.customers.map((c) => Customer.restore({ id: this.ids.next(), name: c.name, phone: c.phone, address: '' }));
      orphans.forEach(({ i }, k) => (customerOfOrder[i] = created[grouping.customerOf[k]!]!.id));
      // A regra percorre do pedido mais recente ao mais antigo; o cadastro guarda a mais antiga primeiro.
      customers.push(...created.reverse());
    }
    return { customers, customerOfOrder };
  }

  serialize(contents: BackupContents, exportedAt: string): string {
    const customers = new Map(contents.customers.map((c) => [c.id, c]));
    const eventsOf = new Map<string, OrderEvent[]>();
    for (const e of contents.orderEvents ?? []) eventsOf.set(e.orderId, [...(eventsOf.get(e.orderId) ?? []), e]);
    const doc: BackupDocument = {
      app: BACKUP_APP_ID,
      version: BACKUP_VERSION,
      exportedAt,
      isDemo: contents.isDemo,
      products: contents.products.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        price: p.price.reais,
        image: p.image,
        desc: p.description,
        internal: p.internalNotes,
        tags: [...p.tags]
      })),
      customers: contents.customers.map((c) => ({ id: c.id, name: c.name, phone: c.phone, address: c.address })),
      orders: contents.orders.map((o) => ({
        id: o.id,
        customerId: o.customerId,
        client: customers.get(o.customerId)?.name ?? '',
        phone: customers.get(o.customerId)?.phone ?? '',
        items: o.items.map((i) => ({
          id: i.id,
          productId: i.productId,
          desc: i.description,
          qty: i.quantity,
          amount: i.amount.reais,
          added: i.addedOn?.iso ?? ''
        })),
        paid: o.paid.reais,
        due: o.dueDate?.iso ?? '',
        status: o.status,
        notes: o.notes,
        events: (eventsOf.get(o.id) ?? []).map((e) => ({
          id: e.id,
          at: e.at,
          kind: e.kind,
          stage: e.stage ?? '',
          amount: e.amount ? e.amount.reais : null,
          validUntil: e.validUntil?.iso ?? ''
        }))
      })),
      transactions: contents.transactions.map((t) => ({
        id: t.id,
        type: t.type,
        category: t.category,
        desc: t.description,
        amount: t.amount.reais,
        date: t.date.iso
      })),
      categories: (contents.cashCategories ?? []).filter((c) => !c.isDefault).map((c) => ({ id: c.id, type: c.type, name: c.name })),
      productCategories: (contents.productCategories ?? []).filter((c) => !c.isDefault).map((c) => ({ id: c.id, name: c.name })),
      selections: (contents.selections ?? []).map((s) => ({
        id: s.id,
        code: s.code,
        title: s.title,
        customerId: s.customerId,
        recipient: s.recipientName,
        validUntil: s.validUntil.iso,
        orderBy: s.orderBy?.iso ?? '',
        pinned: s.pinned,
        created: s.createdAt.iso,
        items: s.items.map((i) => ({ id: i.id, productId: i.productId, name: i.productName, price: i.price.reais }))
      })),
      lastSelectionCode: contents.lastSelectionCode ?? 0,
      ...(contents.atelier ? { atelier: this.atelierToBackup(contents.atelier) } : {})
    };
    return JSON.stringify(doc, null, 2);
  }

  private atelierToBackup(a: AtelierFields): NonNullable<BackupDocument['atelier']> {
    return {
      whatsapp: str(a.whatsappPhone),
      validityDays: num(a.quoteValidityDays),
      pix: { type: str(a.pixKeyType), key: str(a.pixKey), name: str(a.pixName), city: str(a.pixCity) },
      depositPercent: num(a.depositPercent),
      signature: str(a.signature),
      brandName: str(a.brandName)
    };
  }

  private guard<T>(label: string, build: () => T): T {
    try {
      return build();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new DomainError(`Arquivo de backup inválido — ${label}: ${reason}`);
    }
  }
}
