import type { Migration } from './Migration';
import { initialSchema } from './0001_initial_schema';
import { migrationHistory } from './0002_migration_history';
import { cashCategories } from './0003_cash_categories';
import { productCategories } from './0004_product_categories';
import { optionalDueDate } from './0005_optional_due_date';
import { customers } from './0006_customers';
import { orderItems } from './0007_order_items';
import { productTags } from './0008_product_tags';
import { selections } from './0009_selections';
import { orderEvents } from './0010_order_events';
import { brandName } from './0011_brand_name';

/**
 * Todas as migrações, em ordem. Para mudar o esquema: crie
 * `000N_descricao.ts` com a próxima versão e acrescente-a no FIM da lista.
 */
export const MIGRATIONS: readonly Migration[] = [
  initialSchema,
  migrationHistory,
  cashCategories,
  productCategories,
  optionalDueDate,
  customers,
  orderItems,
  productTags,
  selections,
  orderEvents,
  brandName
];

export type { Migration } from './Migration';
