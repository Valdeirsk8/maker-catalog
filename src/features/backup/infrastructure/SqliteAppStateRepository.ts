import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import type { AppStateRepository } from '../domain/AppStateRepository';

export class SqliteAppStateRepository implements AppStateRepository {
  constructor(private readonly db: SqliteDatabase) {}

  isInitialized(): boolean {
    return this.read('initialized') === 'true';
  }

  markInitialized(): void {
    this.write('initialized', 'true');
  }

  isDemo(): boolean {
    return this.read('is_demo') === 'true';
  }

  setDemo(isDemo: boolean): void {
    this.write('is_demo', String(isDemo));
  }

  private read(key: string): string | undefined {
    return this.db.get<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', key)?.value;
  }

  private write(key: string, value: string): void {
    this.db.execute(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      key,
      value
    );
  }
}
