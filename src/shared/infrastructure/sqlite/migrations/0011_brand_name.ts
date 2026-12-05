import type { Migration } from './Migration';

/**
 * Exceção documentada à remoção da marca antiga: até a 1.10.0 o app se chamava
 * "nessadaia Maker 3D" e esse nome ia fixo nas mensagens, imagens e PDF. Agora o nome
 * do ateliê é configurável (`brandName` nos Dados do ateliê). Para quem já usava o app,
 * nada muda: o nome antigo vira o nome configurado. Um banco novo começa sem nome.
 */
export const LEGACY_BRAND_NAME = 'nessadaia Maker 3D';

const PROFILE_KEY = 'atelier_profile';

/**
 * Só dados, sem mudar o esquema. O banco "já em uso" tem o app iniciado alguma vez
 * (`initialized`), Dados do ateliê salvos ou qualquer registro. Esta migração roda antes
 * do exemplo da primeira execução, então um banco novo ainda está vazio aqui.
 * O JSON dos Dados do ateliê é completado sem apagar nada; um nome já salvo fica.
 */
export const brandName: Migration = {
  version: 11,
  name: 'brand_name',
  up(db) {
    const count = (sql: string) => Number((db.prepare(sql).get() as { n: number }).n);
    const inUse =
      count(`SELECT COUNT(*) AS n FROM app_settings WHERE key IN ('initialized', '${PROFILE_KEY}')`) > 0 ||
      ['products', 'orders', 'customers', 'cash_transactions'].some((table) => count(`SELECT COUNT(*) AS n FROM ${table}`) > 0);
    if (!inUse) return;

    const raw = (db.prepare('SELECT value FROM app_settings WHERE key = ?').get(PROFILE_KEY) as { value: string } | undefined)?.value;
    let profile: Record<string, unknown> = {};
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw);
        // Um JSON fora do formato fica como está: o app já o trata como os Dados do ateliê padrão.
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        profile = parsed as Record<string, unknown>;
      } catch {
        return;
      }
    }
    if (profile.brandName !== undefined) return;
    db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').run(
      PROFILE_KEY,
      JSON.stringify({ ...profile, brandName: LEGACY_BRAND_NAME })
    );
  }
};
