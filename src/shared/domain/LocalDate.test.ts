import { describe, expect, it } from 'vitest';
import { LocalDate } from './LocalDate';

describe('LocalDate', () => {
  it('usa o calendário local (não UTC) para o dia de hoje', () => {
    // 23h30 de 01/12 em qualquer fuso local continua sendo 01/12.
    expect(LocalDate.fromDate(new Date(2026, 11, 1, 23, 30)).iso).toBe('2026-12-01');
  });

  it('soma dias atravessando meses e anos', () => {
    expect(LocalDate.parse('2026-12-30').addDays(3).iso).toBe('2027-01-02');
    expect(LocalDate.parse('2026-03-01').addDays(-1).iso).toBe('2026-02-28');
  });

  it('compara e formata datas', () => {
    const a = LocalDate.parse('2026-12-01');
    const b = LocalDate.parse('2026-12-02');
    expect(a.isBefore(b)).toBe(true);
    expect(b.formatBR()).toBe('02/12/2026');
    expect(b.month).toBe('2026-12');
  });

  it('rejeita datas inválidas', () => {
    expect(() => LocalDate.parse('2026-02-30')).toThrow();
    expect(() => LocalDate.parse('02/12/2026')).toThrow();
    expect(LocalDate.isValid('2026-12-02')).toBe(true);
  });
});
