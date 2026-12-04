import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { assertDomain, DomainError } from '@shared/domain/DomainError';
import type { Product } from '../../domain/Product';
import {
  applyTagChanges,
  MAX_TAGS_PER_PRODUCT,
  normalizeTagName,
  PRODUCT_TAG_MAX_LENGTH,
  resolveTagSpelling,
  tagKey,
  tagSpellings
} from '../../domain/ProductTag';
import type { ProductRepository } from '../../domain/ProductRepository';
import type { BulkTagInput, BulkTagResultDTO, ProductTagDTO, ProductTagsDTO } from '../CatalogService';

/** Etiquetas em uso, com a contagem do catálogo inteiro. */
export function listProductTags(products: readonly Product[]): ProductTagsDTO {
  const byKey = new Map<string, ProductTagDTO>();
  for (const p of products) {
    for (const name of p.tags) {
      const key = tagKey(name);
      const tag = byKey.get(key) ?? { name, key, productCount: 0 };
      tag.productCount += 1;
      byKey.set(key, tag);
    }
  }
  const tags = [...byKey.values()].sort((a, b) => b.productCount - a.productCount || a.name.localeCompare(b.name, 'pt-BR'));
  return { tags, untaggedCount: products.filter((p) => p.tags.length === 0).length };
}

/** Organizar etiquetas (renomear, juntar, tirar de todos) e etiquetar em lote. */
export class ManageProductTags {
  constructor(
    private readonly products: ProductRepository,
    private readonly uow: UnitOfWork
  ) {}

  list(): ProductTagsDTO {
    return listProductTags(this.products.findAll());
  }

  /**
   * Renomeia em todos os produtos. Se o novo nome já é outra etiqueta, junta as
   * duas com a grafia que já existe; se muda só acento ou maiúscula, troca a grafia.
   */
  rename(key: string, newName: string): ProductTagDTO {
    const name = normalizeTagName(newName);
    assertDomain(name.length > 0, 'Informe o nome da etiqueta.');
    assertDomain(name.length <= PRODUCT_TAG_MAX_LENGTH, `A etiqueta deve ter até ${PRODUCT_TAG_MAX_LENGTH} caracteres.`);
    const { tags } = this.list();
    if (!tags.some((t) => t.key === key)) throw new DomainError('Etiqueta não encontrada. Ela pode ter saído de todos os produtos.');
    const newKey = tagKey(name);
    const target = newKey === key ? name : (tags.find((t) => t.key === newKey)?.name ?? name);
    this.uow.run(() => this.products.renameTag(key, target));
    return this.list().tags.find((t) => t.key === newKey)!;
  }

  remove(key: string): number {
    const count = this.products.findAll().filter((p) => p.hasTag(key)).length;
    if (count > 0) this.uow.run(() => this.products.removeTag(key));
    return count;
  }

  /**
   * Em cada produto escolhido, primeiro tira e depois põe. Um produto que
   * ficaria com mais de 8 etiquetas não é alterado (conta como `skipped`).
   */
  bulkTag(input: BulkTagInput): BulkTagResultDTO {
    const all = this.products.findAll();
    const known = tagSpellings(all.map((p) => p.tags));
    const add = (input.add ?? []).map((t) => normalizeTagName(t)).filter(Boolean).map((t) => resolveTagSpelling(t, known));
    const long = add.find((t) => t.length > PRODUCT_TAG_MAX_LENGTH);
    assertDomain(!long, `A etiqueta "${long}" passa de ${PRODUCT_TAG_MAX_LENGTH} caracteres.`);
    const changes = { add, remove: input.remove ?? [] };
    const ids = new Set(input.productIds ?? []);

    let updated = 0;
    let skipped = 0;
    this.uow.run(() => {
      for (const product of all.filter((p) => ids.has(p.id))) {
        const next = applyTagChanges(product.tags, changes);
        if (next.length > MAX_TAGS_PER_PRODUCT) {
          skipped += 1;
          continue;
        }
        updated += 1;
        if (next.join('\n') === product.tags.join('\n')) continue;
        product.retag(next);
        this.products.save(product);
      }
    });
    return { updated, skipped };
  }
}
