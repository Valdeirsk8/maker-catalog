import { afterEach, describe, expect, it } from 'vitest';
import { LocalDateTime } from '@shared/domain/LocalDateTime';
import { SystemClock } from './SystemClock';

describe('SystemClock', () => {
  afterEach(() => {
    delete process.env.NESSADAIA_NOW;
  });

  it('usa a data e a hora local do computador', () => {
    const before = LocalDateTime.fromDate(new Date());
    const now = new SystemClock().now();
    expect(LocalDateTime.isValid(now)).toBe(true);
    expect(now >= before).toBe(true);
    expect(new SystemClock().today().iso).toBe(now.slice(0, 10));
  });

  it('NESSADAIA_NOW fixa a data e a hora nos testes (e um valor inválido é ignorado)', () => {
    process.env.NESSADAIA_NOW = '2026-12-07T09:30';
    const clock = new SystemClock();
    expect(clock.now()).toBe('2026-12-07T09:30:00');
    expect(clock.today().iso).toBe('2026-12-07');
    process.env.NESSADAIA_NOW = 'amanhã';
    expect(clock.now()).not.toBe('amanhã');
    expect(LocalDateTime.isValid(clock.now())).toBe(true);
  });
});
