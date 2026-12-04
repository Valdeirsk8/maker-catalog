import { AtelierProfile } from '../domain/AtelierProfile';
import type { AtelierProfileRepository } from '../domain/AtelierProfileRepository';

export class InMemoryAtelierProfileRepository implements AtelierProfileRepository {
  private profile = AtelierProfile.DEFAULT;

  get(): AtelierProfile {
    return this.profile;
  }

  save(profile: AtelierProfile): void {
    this.profile = profile;
  }
}
