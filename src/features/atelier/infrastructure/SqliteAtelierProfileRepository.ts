import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { AtelierProfile } from '../domain/AtelierProfile';
import type { AtelierProfileRepository } from '../domain/AtelierProfileRepository';

const KEY = 'atelier_profile';

/** Dados do ateliê em `app_settings` (chave/valor), como um JSON: sem migração. */
export class SqliteAtelierProfileRepository implements AtelierProfileRepository {
  constructor(private readonly db: SqliteDatabase) {}

  get(): AtelierProfile {
    const raw = this.db.get<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', KEY)?.value;
    if (!raw) return AtelierProfile.DEFAULT;
    try {
      return AtelierProfile.restore(JSON.parse(raw) as Record<string, unknown>);
    } catch {
      return AtelierProfile.DEFAULT;
    }
  }

  save(profile: AtelierProfile): void {
    this.db.execute(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      KEY,
      JSON.stringify(profile.toProps())
    );
  }
}
