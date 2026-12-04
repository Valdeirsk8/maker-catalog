import { escapeHtml } from './dom';

/** Uma categoria como aparece nos cadastros de categorias (financeiras e de produtos). */
export interface CategoryRowView {
  id: string;
  /** Texto exibido. */
  label: string;
  /** Valor editável (nas categorias da usuária é igual ao rótulo). */
  name: string;
  isDefault: boolean;
  /** Ex.: "3 produtos", "Sem lançamentos". */
  usage: string;
  /** Classe da bolinha de cor à esquerda. */
  dotClass: string;
}

const ICON_EDIT =
  '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>';
const ICON_DELETE =
  '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>';
const ICON_LOCK =
  '<svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>';

/** "Sem produtos", "1 produto", "3 produtos". */
export function countText(count: number, singular: string, plural: string): string {
  return count === 0 ? `Sem ${plural}` : `${count} ${count === 1 ? singular : plural}`;
}

/** Linha da lista: selo "Padrão" ou os botões de renomear e excluir. */
export function categoryRow(c: CategoryRowView): string {
  const id = escapeHtml(c.id);
  const label = escapeHtml(c.label);
  const actions = c.isDefault
    ? `<span title="Categoria padrão do app: não pode ser alterada nem excluída" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px] font-bold">${ICON_LOCK} Padrão</span>`
    : `<button type="button" data-category-edit="${id}" title="Renomear" aria-label="Renomear ${label}" class="p-1.5 rounded-lg text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition">${ICON_EDIT}</button>
       <button type="button" data-category-delete="${id}" title="Excluir" aria-label="Excluir ${label}" class="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition">${ICON_DELETE}</button>`;
  return `
    <li data-category-id="${id}" class="flex items-center gap-3 px-3 py-2 rounded-xl border border-slate-200 bg-white">
      <span class="w-2 h-2 shrink-0 rounded-full ${c.dotClass}"></span>
      <span class="flex-1 min-w-0">
        <span class="block text-sm font-semibold text-slate-800 truncate">${label}</span>
        <span class="block text-[11px] text-slate-400">${escapeHtml(c.usage)}</span>
      </span>
      <span class="flex items-center gap-1 shrink-0">${actions}</span>
    </li>`;
}

/** Linha em edição (renomear), com um aviso opcional embaixo. */
export function categoryEditRow(c: CategoryRowView, maxLength: number, hint = ''): string {
  const id = escapeHtml(c.id);
  return `
    <li data-category-id="${id}" class="px-3 py-2 rounded-xl border border-indigo-300 bg-indigo-50/40">
      <form data-category-rename="${id}" class="flex gap-2">
        <input type="text" maxlength="${maxLength}" value="${escapeHtml(c.name)}" aria-label="Novo nome da categoria" class="flex-1 min-w-0 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        <button type="submit" class="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700">Salvar</button>
        <button type="button" data-category-cancel class="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200">Cancelar</button>
      </form>
      ${hint ? `<p class="mt-1.5 text-[11px] text-slate-500">${escapeHtml(hint)}</p>` : ''}
    </li>`;
}
