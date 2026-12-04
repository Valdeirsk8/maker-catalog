/** Estado de uma etiqueta no "Etiquetar" em lote: em todos, em alguns ou em nenhum dos selecionados. */
export type TagState = 'all' | 'some' | 'none';

/**
 * Próximo estado ao clicar. Começou em "alguns": alguns → todos → nenhum → alguns
 * (volta ao original, sem mudar nada). Senão: todos ↔ nenhum.
 */
export function nextTagState(row: { initial: TagState; state: TagState }): TagState {
  if (row.initial === 'some') return row.state === 'some' ? 'all' : row.state === 'all' ? 'none' : 'some';
  return row.state === 'all' ? 'none' : 'all';
}
