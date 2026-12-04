import { normalizeSearchText } from '@shared/domain/SearchText';

/**
 * Etiqueta do produto: diz para quem ou quando a peça serve (Natal, Lembrancinha...).
 * Não tem cadastro próprio: existe enquanto algum produto a usa.
 */

export const MAX_TAGS_PER_PRODUCT = 8;
export const PRODUCT_TAG_MAX_LENGTH = 30;

/** Sugestões prontas: só passam a existir quando aplicadas a um produto. */
export const SUGGESTED_PRODUCT_TAGS: readonly string[] = [
  'Natal',
  'Páscoa',
  'Dia das Mães',
  'Dia dos Pais',
  'Dia dos Professores',
  'Halloween',
  'Aniversário',
  'Chá de bebê',
  'Casamento',
  'Lembrancinha',
  'Brinde corporativo',
  'Infantil'
];

/** Apara, junta espaços e tira os `#` do começo ("##Natal" vira "Natal"; "Kit #1" fica igual). Vazio = sem etiqueta. */
export function normalizeTagName(name: unknown): string {
  return String(name ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^#+/, '')
    .trim();
}

/** Chave da etiqueta: sem acento e sem maiúscula ("Páscoa" e "pascoa" são a mesma). */
export function tagKey(name: unknown): string {
  return normalizeSearchText(normalizeTagName(name));
}

/** Separa um texto colado em várias etiquetas (vírgula, ponto e vírgula ou uma por linha). Sem vazias. */
export function parseTagList(text: unknown): string[] {
  return String(text ?? '')
    .split(/[,;\r\n]+/)
    .map(normalizeTagName)
    .filter((t) => t.length > 0);
}

/** Tira as repetidas (pela chave), mantendo a primeira grafia e a ordem. */
export function uniqueTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  return tags.filter((t) => {
    const key = tagKey(t);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Grafia de cada chave usada numa lista de produtos (a primeira encontrada vale). */
export function tagSpellings(tagLists: Iterable<readonly string[]>): Map<string, string> {
  const spellings = new Map<string, string>();
  for (const tags of tagLists) for (const t of tags) if (!spellings.has(tagKey(t))) spellings.set(tagKey(t), t);
  return spellings;
}

const SUGGESTION_BY_KEY = new Map(SUGGESTED_PRODUCT_TAGS.map((t) => [tagKey(t), t]));

/**
 * Grafia que vale para uma etiqueta digitada, nesta ordem:
 *  1. a usada em outros produtos (`known`, que não deve incluir o produto editado);
 *  2. a da sugestão pronta;
 *  3. o que foi digitado.
 */
export function resolveTagSpelling(name: string, known: ReadonlyMap<string, string>): string {
  const normalized = normalizeTagName(name);
  const key = tagKey(normalized);
  return known.get(key) ?? SUGGESTION_BY_KEY.get(key) ?? normalized;
}

export interface TagChanges {
  /** Etiquetas a pôr (grafia já resolvida). */
  add: readonly string[];
  /** Chaves das etiquetas a tirar. */
  remove: readonly string[];
}

/** Etiquetas depois de uma mudança em lote: primeiro tira, depois põe (sem repetir). Pode passar do limite. */
export function applyTagChanges(tags: readonly string[], changes: TagChanges): string[] {
  const removing = new Set(changes.remove.map(tagKey));
  return uniqueTags([...tags.filter((t) => !removing.has(tagKey(t))), ...changes.add]);
}

export interface FittedTags {
  /** As que cabem, na ordem. */
  tags: string[];
  /** Ficaram de fora porque o produto já teria 8. */
  overLimit: string[];
  /** Ficaram de fora por passar de 30 caracteres. */
  tooLong: string[];
}

/**
 * Junta etiquetas novas às atuais sem estourar os limites: o que cabe entra,
 * o resto volta separado para a tela (ou o backup) avisar. Nada é cortado no meio.
 */
export function fitTags(current: readonly string[], incoming: readonly string[]): FittedTags {
  const tags = uniqueTags(current.map(normalizeTagName));
  const keys = new Set(tags.map(tagKey));
  const overLimit: string[] = [];
  const tooLong: string[] = [];
  for (const raw of incoming) {
    const tag = normalizeTagName(raw);
    const key = tagKey(tag);
    if (!key || keys.has(key)) continue;
    if (tag.length > PRODUCT_TAG_MAX_LENGTH) tooLong.push(tag);
    else if (tags.length >= MAX_TAGS_PER_PRODUCT) overLimit.push(tag);
    else {
      tags.push(tag);
      keys.add(key);
    }
  }
  return { tags, overLimit, tooLong };
}
