import type { IdGenerator } from '@shared/application/IdGenerator';
import { DomainError } from '@shared/domain/DomainError';
import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import { CatalogCategory } from '@features/catalog/domain/CatalogCategory';
import { Product } from '@features/catalog/domain/Product';
import { CashCategory } from '@features/cashflow/domain/CashCategory';
import { CashTransaction } from '@features/cashflow/domain/CashTransaction';
import { Customer } from '@features/customers/domain/Customer';
import { groupLegacyCustomers } from '@features/customers/domain/LegacyCustomers';
import type { TransactionType } from '@features/cashflow/domain/TransactionCategory';
import { Order } from '@features/orders/domain/Order';
import type { PaymentStatus, ProductionStatus } from '@features/orders/domain/OrderStatus';
import { BACKUP_APP_ID, BACKUP_VERSION, type BackupDocument } from '../domain/BackupDocument';

export interface BackupContents {
  isDemo: boolean;
  products: Product[];
  /** Clientes, na ordem de cadastro (a mais antiga primeiro). */
  customers: Customer[];
  orders: Order[];
  transactions: CashTransaction[];
  /** Categorias financeiras. `undefined` (backup antigo) mantém as atuais. */
  cashCategories?: CashCategory[];
  /** Categorias de produtos. `undefined` (backup antigo) mantém as atuais. */
  productCategories?: CatalogCategory[];
}

type Raw = Record<string, unknown>;
const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(str(v));
  return Number.isFinite(n) ? n : 0;
};
const reais = (v: unknown): Money => Money.fromReais(num(v));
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
      (doc.customers !== undefined && !Array.isArray(doc.customers))
    ) {
      throw new DomainError('Arquivo de backup inválido.');
    }

    const rawOrders = (doc.orders as unknown[]).map((o, i) => this.guard(`Pedido ${i + 1}`, () => asObject(o)));
    const { customers, customerOfOrder } = this.parseCustomers(doc.customers as Raw[] | undefined, rawOrders);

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
            internalNotes: str(p.internal)
          })
        )
      ),
      orders: rawOrders.map((o, i) =>
        this.guard(`Pedido ${i + 1}`, () =>
          Order.create({
            id: str(o.id) || this.ids.next(),
            customerId: customerOfOrder[i]!,
            item: str(o.item),
            quantity: Math.trunc(num(o.qty)) || 1,
            total: reais(o.total),
            dueDate: str(o.due).trim() ? LocalDate.parse(str(o.due).trim()) : null,
            status: str(o.status) as ProductionStatus,
            payment: str(o.payment) as PaymentStatus,
            notes: str(o.notes)
          })
        )
      ),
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
      )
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
        internal: p.internalNotes
      })),
      customers: contents.customers.map((c) => ({ id: c.id, name: c.name, phone: c.phone, address: c.address })),
      orders: contents.orders.map((o) => ({
        id: o.id,
        customerId: o.customerId,
        client: customers.get(o.customerId)?.name ?? '',
        phone: customers.get(o.customerId)?.phone ?? '',
        item: o.item,
        qty: o.quantity,
        total: o.total.reais,
        due: o.dueDate?.iso ?? '',
        status: o.status,
        payment: o.payment,
        notes: o.notes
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
      productCategories: (contents.productCategories ?? []).filter((c) => !c.isDefault).map((c) => ({ id: c.id, name: c.name }))
    };
    return JSON.stringify(doc, null, 2);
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
