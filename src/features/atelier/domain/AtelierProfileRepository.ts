import type { AtelierProfile } from './AtelierProfile';

/** Porta de saída (driven port) para os Dados do ateliê. */
export interface AtelierProfileRepository {
  /** Os dados gravados, ou o padrão (sem WhatsApp, validade de 7 dias). */
  get(): AtelierProfile;
  save(profile: AtelierProfile): void;
}
