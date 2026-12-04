import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ Menu: { buildFromTemplate: vi.fn() } }));

const { contextMenuTemplate } = await import('../../src/main/contextMenu');
type Params = Parameters<typeof contextMenuTemplate>[0];

const flags = { canUndo: true, canRedo: false, canCut: true, canCopy: true, canPaste: true, canSelectAll: true, canDelete: true, canEditRichly: false };
const params = (over: Partial<Params> = {}): Params => ({
  isEditable: true,
  selectionText: '',
  misspelledWord: '',
  dictionarySuggestions: [],
  editFlags: flags,
  ...over
});
const actions = () => ({ replaceMisspelling: vi.fn(), addToDictionary: vi.fn() });
const labels = (items: ReturnType<typeof contextMenuTemplate>) => items.map((i) => (i.type === 'separator' ? '---' : i.label));

describe('Menu do botão direito', () => {
  it('em campo editável sem erro mostra as ações de edição em português', () => {
    const items = contextMenuTemplate(params(), actions());
    expect(labels(items)).toEqual(['Desfazer', 'Refazer', '---', 'Recortar', 'Copiar', 'Colar', '---', 'Selecionar tudo']);
    expect(items.find((i) => i.label === 'Refazer')?.enabled).toBe(false);
  });

  it('com palavra errada põe até 5 sugestões no topo e corrige ao clicar', () => {
    const a = actions();
    const suggestions = ['Chaveiro', 'Chaveiros', 'Chaveira', 'Chaves', 'Chavear', 'Chavão'];
    const items = contextMenuTemplate(params({ misspelledWord: 'Chavero', dictionarySuggestions: suggestions }), a);
    expect(labels(items).slice(0, 8)).toEqual(['Chaveiro', 'Chaveiros', 'Chaveira', 'Chaves', 'Chavear', '---', 'Adicionar “Chavero” ao dicionário', '---']);

    items[0]!.click!({} as never, undefined, {} as never);
    expect(a.replaceMisspelling).toHaveBeenCalledWith('Chaveiro');
    items[6]!.click!({} as never, undefined, {} as never);
    expect(a.addToDictionary).toHaveBeenCalledWith('Chavero');
  });

  it('palavra errada sem sugestões mostra "Sem sugestões" desativado', () => {
    const items = contextMenuTemplate(params({ misspelledWord: 'xptoz' }), actions());
    expect(items[0]).toMatchObject({ label: 'Sem sugestões', enabled: false });
    expect(labels(items)).toContain('Adicionar “xptoz” ao dicionário');
  });

  it('fora de campo editável só copia o texto selecionado, e sem seleção não abre menu', () => {
    expect(labels(contextMenuTemplate(params({ isEditable: false, selectionText: 'Kit Dino' }), actions()))).toEqual(['Copiar']);
    expect(contextMenuTemplate(params({ isEditable: false, selectionText: '  ' }), actions())).toEqual([]);
    const cannotCopy = { ...flags, canCopy: false };
    expect(contextMenuTemplate(params({ isEditable: false, selectionText: 'x', editFlags: cannotCopy }), actions())).toEqual([]);
  });

  it('escapa "&" para o Windows não transformar em atalho', () => {
    const items = contextMenuTemplate(params({ misspelledWord: 'P&B', dictionarySuggestions: ['P&B'] }), actions());
    expect(labels(items).slice(0, 3)).toEqual(['P&&B', '---', 'Adicionar “P&&B” ao dicionário']);
  });
});
