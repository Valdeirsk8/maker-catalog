import { DomainError } from './DomainError';

/**
 * Value Object monetário em Reais. Internamente usa centavos inteiros
 * para evitar erros de ponto flutuante na soma de valores.
 */
export class Money {
  private constructor(readonly cents: number) {}

  static readonly ZERO = new Money(0);

  static fromCents(cents: number): Money {
    if (!Number.isFinite(cents)) throw new DomainError('Valor monetário inválido.');
    return new Money(Math.round(cents));
  }

  static fromReais(reais: number): Money {
    if (!Number.isFinite(reais)) throw new DomainError('Valor monetário inválido.');
    return new Money(Math.round(reais * 100));
  }

  get reais(): number {
    return this.cents / 100;
  }

  add(other: Money): Money {
    return new Money(this.cents + other.cents);
  }

  subtract(other: Money): Money {
    return new Money(this.cents - other.cents);
  }

  multiply(factor: number): Money {
    return Money.fromCents(this.cents * factor);
  }

  percentage(percent: number): Money {
    return Money.fromCents((this.cents * percent) / 100);
  }

  isNegative(): boolean {
    return this.cents < 0;
  }

  isZero(): boolean {
    return this.cents === 0;
  }

  isPositive(): boolean {
    return this.cents > 0;
  }

  equals(other: Money): boolean {
    return this.cents === other.cents;
  }

  /** Formata em BRL, ex.: "R$ 1.234,56". */
  format(): string {
    return formatBRL(this.cents);
  }
}

export function formatBRL(cents: number): string {
  return (Number(cents || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
