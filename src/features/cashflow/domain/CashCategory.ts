import { assertDomain } from '@shared/domain/DomainError';
import type { CashTransaction } from './CashTransaction';
import { DEFAULT_CATEGORIES, isTransactionType, type TransactionType } from './TransactionCategory';

export const CATEGORY_NAME_MAX_LENGTH = 40;

export interface CashCategoryProps {
  id: string;
  type: TransactionType;
  /** Nome gravado nos lançamentos (é por ele que o histórico e os gráficos agrupam). */
  name: string;
  /** Texto exibido; nas categorias criadas pela usuária é igual ao nome. */
  label: string;
  /** Categoria padrão da instalação: não pode ser alterada nem excluída. */
  isDefault: boolean;
}

/** Junta espaços repetidos e tira os das pontas. */
export function normalizeCategoryName(name: unknown): string {
  return String(name ?? '').trim().replace(/\s+/g, ' ');
}

const comparable = (name: string) => normalizeCategoryName(name).toLocaleLowerCase('pt-BR');

/** Categoria financeira de entrada ou de saída. */
export class CashCategory {
  private constructor(private readonly props: CashCategoryProps) {}

  /** Nova categoria cadastrada pela usuária. */
  static create(props: { id: string; type: TransactionType; name: string }): CashCategory {
    const name = normalizeCategoryName(props.name);
    assertDomain(props.id, 'Categoria sem identificador.');
    assertDomain(isTransactionType(props.type), 'Escolha se a categoria é de entrada ou de saída.');
    assertCategoryName(name);
    return new CashCategory({ id: props.id, type: props.type, name, label: name, isDefault: false });
  }

  static restore(props: CashCategoryProps): CashCategory {
    return new CashCategory({ ...props });
  }

  static defaults(): CashCategory[] {
    return DEFAULT_CATEGORIES.map((c) => CashCategory.restore({ ...c, isDefault: true }));
  }

  get id(): string {
    return this.props.id;
  }
  get type(): TransactionType {
    return this.props.type;
  }
  get name(): string {
    return this.props.name;
  }
  get label(): string {
    return this.props.label;
  }
  get isDefault(): boolean {
    return this.props.isDefault;
  }

  rename(newName: string): CashCategory {
    this.assertEditable();
    const name = normalizeCategoryName(newName);
    assertCategoryName(name);
    return new CashCategory({ ...this.props, name, label: name });
  }

  assertEditable(): void {
    assertDomain(!this.props.isDefault, 'As categorias padrão não podem ser alteradas nem excluídas.');
  }

  /** Mesmo tipo e mesmo nome (ou rótulo), sem diferenciar maiúsculas de minúsculas. */
  conflictsWith(type: TransactionType, name: string): boolean {
    const wanted = comparable(name);
    return this.props.type === type && (comparable(this.props.name) === wanted || comparable(this.props.label) === wanted);
  }

  /** O lançamento está nesta categoria? */
  classifies(transaction: CashTransaction): boolean {
    return transaction.type === this.props.type && transaction.category === this.props.name;
  }

  toProps(): CashCategoryProps {
    return { ...this.props };
  }
}

function assertCategoryName(name: string): void {
  assertDomain(name.length > 0, 'Informe o nome da categoria.');
  assertDomain(name.length <= CATEGORY_NAME_MAX_LENGTH, `O nome da categoria deve ter até ${CATEGORY_NAME_MAX_LENGTH} caracteres.`);
}

/** Garante que o nome ainda não existe entre as categorias do mesmo tipo. */
export function assertUniqueCategory(registered: readonly CashCategory[], candidate: CashCategory): void {
  const clash = registered.find((c) => c.id !== candidate.id && c.conflictsWith(candidate.type, candidate.name));
  const kind = candidate.type === 'entrada' ? 'entrada' : 'saída';
  assertDomain(!clash, `Já existe a categoria de ${kind} "${clash?.label}".`);
}

/**
 * Categorias usadas pelos lançamentos que ainda não estão cadastradas
 * (por exemplo, vindas de um backup antigo). Uma por tipo e nome.
 */
export function categoriesMissingFor(
  transactions: readonly CashTransaction[],
  registered: readonly CashCategory[],
  newId: () => string
): CashCategory[] {
  const known = [...registered];
  const missing: CashCategory[] = [];
  for (const t of transactions) {
    if (known.some((c) => c.classifies(t) || c.conflictsWith(t.type, t.category))) continue;
    const category = CashCategory.restore({ id: newId(), type: t.type, name: t.category, label: t.category, isDefault: false });
    known.push(category);
    missing.push(category);
  }
  return missing;
}
