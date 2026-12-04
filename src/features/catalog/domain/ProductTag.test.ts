import { describe, expect, it } from 'vitest';
import {
  applyTagChanges,
  fitTags,
  normalizeTagName,
  parseTagList,
  resolveTagSpelling,
  SUGGESTED_PRODUCT_TAGS,
  tagKey,
  tagSpellings,
  uniqueTags
} from './ProductTag';

describe('ProductTag', () => {
  it('normaliza: apara, junta espaços e tira só os # do começo', () => {
    expect(normalizeTagName('  Dia   das  Mães ')).toBe('Dia das Mães');
    expect(normalizeTagName('#Natal')).toBe('Natal');
    expect(normalizeTagName('##Natal')).toBe('Natal');
    expect(normalizeTagName('# Natal')).toBe('Natal');
    expect(normalizeTagName('Kit #1')).toBe('Kit #1');
    expect(normalizeTagName('###')).toBe('');
    expect(normalizeTagName(undefined)).toBe('');
  });

  it('a chave ignora acentos, maiúsculas, # e espaços extras', () => {
    expect(tagKey('Páscoa')).toBe('pascoa');
    expect(tagKey('#PASCOA ')).toBe('pascoa');
    expect(tagKey('Chá  de Bebê')).toBe('cha de bebe');
  });

  it('separa o texto colado por vírgula, ponto e vírgula ou linha', () => {
    expect(parseTagList('Natal, Lembrancinha; Infantil')).toEqual(['Natal', 'Lembrancinha', 'Infantil']);
    expect(parseTagList('Natal\nLembrancinha\r\n\r\n#Infantil')).toEqual(['Natal', 'Lembrancinha', 'Infantil']);
    expect(parseTagList(' , ;')).toEqual([]);
  });

  it('tira repetidas pela chave, mantendo a primeira grafia', () => {
    expect(uniqueTags(['natal', 'Natal', 'Páscoa', 'pascoa', ''])).toEqual(['natal', 'Páscoa']);
  });

  it('grafia que vale: a de outros produtos, depois a sugestão, depois a digitada', () => {
    const known = tagSpellings([['Natal', 'Aniversário'], ['natal']]);
    expect(resolveTagSpelling('#natal', known)).toBe('Natal');
    expect(resolveTagSpelling('ANIVERSARIO', known)).toBe('Aniversário');
    expect(resolveTagSpelling('Pascoa', known)).toBe('Páscoa');
    expect(resolveTagSpelling('ani', known)).toBe('ani');
    // Sem outros produtos com a etiqueta (o editado não conta), vale o que foi digitado.
    expect(resolveTagSpelling('Natal', new Map())).toBe('Natal');
    expect(resolveTagSpelling('natal', new Map())).toBe('Natal'); // a sugestão pronta
  });

  it('tem as sugestões prontas pedidas', () => {
    expect(SUGGESTED_PRODUCT_TAGS).toEqual(
      expect.arrayContaining(['Natal', 'Páscoa', 'Dia das Mães', 'Lembrancinha', 'Brinde corporativo', 'Infantil'])
    );
    expect(SUGGESTED_PRODUCT_TAGS).toHaveLength(12);
  });

  it('em lote, primeiro tira e depois põe, sem repetir', () => {
    expect(applyTagChanges(['Natal', 'Infantil'], { add: ['Lembrancinha', 'natal'], remove: ['infantil'] })).toEqual([
      'Natal',
      'Lembrancinha'
    ]);
    const eight = Array.from({ length: 8 }, (_, i) => `T${i}`);
    expect(applyTagChanges(eight, { add: ['Nova'], remove: ['t0'] })).toHaveLength(8);
    expect(applyTagChanges(eight, { add: ['Nova'], remove: [] })).toHaveLength(9);
  });

  it('encaixa as novas sem passar dos limites e devolve as que ficaram de fora', () => {
    const ten = Array.from({ length: 10 }, (_, i) => `Etiqueta ${i + 1}`);
    const fitted = fitTags([], ten);
    expect(fitted.tags).toHaveLength(8);
    expect(fitted.overLimit).toEqual(['Etiqueta 9', 'Etiqueta 10']);
    expect(fitTags(['Natal'], ['natal', 'x'.repeat(31), 'Infantil'])).toEqual({ tags: ['Natal', 'Infantil'], overLimit: [], tooLong: ['x'.repeat(31)] });
  });
});
