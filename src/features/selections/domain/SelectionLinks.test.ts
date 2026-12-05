import { describe, expect, it } from 'vitest';
import { atelierLink, captionMessage, listReference, otherOptionsMessage, severalItemsMessage, wantItemMessage } from './SelectionLinks';
import { brl, brlShort } from './SelectionText';

const list = listReference('L12', 'Ideias de Natal');
const EMOJI = /\p{Extended_Pictographic}/u;

describe('Mensagens da seleção', () => {
  it('"Quero este": texto exato, terminando em "Quantidade: " na linha de baixo', () => {
    const text = wantItemMessage(list, 5, 'Chaveiro Rena Personalizado', 1400);
    expect(text).toBe('Oi! Gostei do item 5 da lista L12 - Ideias de Natal: Chaveiro Rena Personalizado - R$ 14,00.\nQuantidade: ');
    expect(text).not.toMatch(EMOJI);
  });

  it('"Gostou de mais de um?" e "Me chama"', () => {
    expect(severalItemsMessage(list)).toBe('Oi! Vi a lista L12 - Ideias de Natal e gostei dos itens: ');
    expect(otherOptionsMessage(list)).toBe('Oi! Vi a lista L12 - Ideias de Natal e queria ver outras opções.');
  });

  it('legenda da conversa com a cliente', () => {
    expect(captionMessage('Camila', 'Ideias de Natal')).toBe(
      'Oi Camila! Separei algumas ideias de Natal para você. É só tocar em "Quero este" no que gostar (ou me mandar o número do item).'
    );
    expect(captionMessage('', 'Ideias de Natal')).toMatch(/^Oi! Separei algumas ideias de Natal/);
    expect(captionMessage('Juliana', 'Lembrancinhas até R$ 20')).toMatch(/^Oi Juliana! Separei a lista “Lembrancinhas até R\$ 20” para você\./);
    expect(captionMessage('Camila', 'Ideias de Natal')).not.toMatch(EMOJI);
  });

  it('link para o WhatsApp do ateliê com a mensagem codificada (acentos, R$ e a quebra de linha)', () => {
    const url = atelierLink('11912345678', wantItemMessage(list, 2, 'Porta-Joias Ímã', 4500));
    expect(url.startsWith('https://api.whatsapp.com/send?phone=5511912345678&text=')).toBe(true);
    const text = decodeURIComponent(url.split('&text=')[1]!);
    expect(text).toBe('Oi! Gostei do item 2 da lista L12 - Ideias de Natal: Porta-Joias Ímã - R$ 45,00.\nQuantidade: ');
    expect(url).toContain('%0AQuantidade%3A%20');
    expect(url).not.toMatch(/\s/);
  });

  it('valores com espaço comum depois do R$ (o WhatsApp mostra igual)', () => {
    expect(brl(1400)).toBe('R$ 14,00');
    expect(brl(123456)).toBe('R$ 1.234,56');
    expect(brl(5)).toBe('R$ 0,05');
    expect(brlShort(1400)).toBe('R$ 14');
    expect(brlShort(1450)).toBe('R$ 14,50');
  });
});
