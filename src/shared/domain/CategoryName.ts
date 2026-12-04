/** Junta espaços repetidos e tira os das pontas. */
export function normalizeCategoryName(name: unknown): string {
  return String(name ?? '').trim().replace(/\s+/g, ' ');
}

/** Dois nomes de categoria são o mesmo, sem diferenciar maiúsculas de minúsculas? */
export function sameCategoryName(a: string, b: string): boolean {
  return normalizeCategoryName(a).toLocaleLowerCase('pt-BR') === normalizeCategoryName(b).toLocaleLowerCase('pt-BR');
}
