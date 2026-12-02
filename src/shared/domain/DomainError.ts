/**
 * Erro de regra de negócio. A mensagem é exibida diretamente para a usuária,
 * portanto deve estar em português e ser amigável.
 */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainError';
  }
}

export function assertDomain(condition: unknown, message: string): asserts condition {
  if (!condition) throw new DomainError(message);
}
