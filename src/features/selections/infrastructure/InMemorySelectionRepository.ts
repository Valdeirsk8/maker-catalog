import { Selection } from '../domain/Selection';
import type { SelectionRepository } from '../domain/SelectionRepository';

/** Repositório em memória (testes), com o mesmo comportamento do SQLite. */
export class InMemorySelectionRepository implements SelectionRepository {
  private readonly selections = new Map<string, Selection>();
  private counter = 0;

  findAll(): Selection[] {
    return [...this.selections.values()].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.code - a.code);
  }

  findById(id: string): Selection | null {
    return this.selections.get(id) ?? null;
  }

  save(selection: Selection): void {
    const clash = [...this.selections.values()].find((s) => s.code === selection.code && s.id !== selection.id);
    if (clash) throw new Error(`UNIQUE constraint failed: selections.code (${selection.code})`);
    this.selections.set(selection.id, Selection.restore(selection.toProps()));
    if (selection.code > this.counter) this.counter = selection.code;
  }

  delete(id: string): void {
    this.selections.delete(id);
  }

  deleteAll(): void {
    this.selections.clear();
  }

  lastCode(): number {
    return this.counter;
  }

  setLastCode(code: number): void {
    this.counter = code;
  }
}
