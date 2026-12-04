import { Menu, type BrowserWindow, type ContextMenuParams, type MenuItemConstructorOptions } from 'electron';

/** Idioma do corretor ortográfico, independente do idioma do Windows. */
export const SPELLCHECK_LANGUAGE = 'pt-BR';
const MAX_SUGGESTIONS = 5;

/** Parte de `ContextMenuParams` que o menu usa (facilita os testes). */
export type MenuParams = Pick<
  ContextMenuParams,
  'isEditable' | 'selectionText' | 'misspelledWord' | 'dictionarySuggestions' | 'editFlags'
>;

/** No Windows, "&" num rótulo vira atalho de teclado; "&&" mostra o caractere. */
const menuLabel = (text: string) => text.replace(/&/g, '&&');

export interface SpellcheckActions {
  replaceMisspelling(word: string): void;
  addToDictionary(word: string): void;
}

/**
 * Itens do menu do botão direito, em português: sugestões do corretor e
 * "Adicionar ao dicionário" quando há palavra errada, e as ações de edição.
 * Fora de um campo editável, só "Copiar" (se houver texto selecionado).
 */
export function contextMenuTemplate(params: MenuParams, actions: SpellcheckActions): MenuItemConstructorOptions[] {
  const flags = params.editFlags;
  if (!params.isEditable) {
    return params.selectionText.trim() && flags.canCopy ? [{ role: 'copy', label: 'Copiar' }] : [];
  }

  const items: MenuItemConstructorOptions[] = [];
  // O Chromium só preenche misspelledWord onde o corretor atua: número, data e campos
  // com spellcheck="false" ficam só com as ações de edição. Não use `spellcheckEnabled`:
  // no Windows (Electron 45) ele vem `false` mesmo com a palavra sublinhada e as sugestões.
  const word = params.misspelledWord;
  if (word) {
    const suggestions = params.dictionarySuggestions.slice(0, MAX_SUGGESTIONS);
    if (suggestions.length === 0) items.push({ label: 'Sem sugestões', enabled: false });
    for (const suggestion of suggestions) {
      items.push({ label: menuLabel(suggestion), click: () => actions.replaceMisspelling(suggestion) });
    }
    items.push({ type: 'separator' }, { label: menuLabel(`Adicionar “${word}” ao dicionário`), click: () => actions.addToDictionary(word) }, { type: 'separator' });
  }

  items.push(
    { role: 'undo', label: 'Desfazer', enabled: flags.canUndo },
    { role: 'redo', label: 'Refazer', enabled: flags.canRedo },
    { type: 'separator' },
    { role: 'cut', label: 'Recortar', enabled: flags.canCut },
    { role: 'copy', label: 'Copiar', enabled: flags.canCopy },
    { role: 'paste', label: 'Colar', enabled: flags.canPaste },
    { type: 'separator' },
    { role: 'selectAll', label: 'Selecionar tudo', enabled: flags.canSelectAll }
  );
  return items;
}

/** Corretor em pt-BR e menu do botão direito (o app não tem menu de aplicação). */
export function setupContextMenu(window: BrowserWindow): void {
  const contents = window.webContents;
  const session = contents.session;

  // No macOS o corretor do sistema escolhe o idioma sozinho e a API não existe.
  if (process.platform !== 'darwin' && session.availableSpellCheckerLanguages.includes(SPELLCHECK_LANGUAGE)) {
    session.setSpellCheckerLanguages([SPELLCHECK_LANGUAGE]);
  }

  contents.on('context-menu', (_event, params) => {
    const template = contextMenuTemplate(params, {
      replaceMisspelling: (word) => contents.replaceMisspelling(word),
      addToDictionary: (word) => session.addWordToSpellCheckerDictionary(word)
    });
    // x/y do evento: aberto pelo teclado (Shift+F10, tecla Menu), o menu aparece no cursor de texto.
    if (template.length > 0) Menu.buildFromTemplate(template).popup({ window, x: params.x, y: params.y });
  });
}
