import { assertDomain } from '@shared/domain/DomainError';
import { PhoneNumber } from '@shared/domain/PhoneNumber';
import { AtelierProfile } from '../domain/AtelierProfile';
import type { AtelierProfileRepository } from '../domain/AtelierProfileRepository';
import type { AtelierProfileDTO, AtelierService, SaveAtelierProfileInput } from './AtelierService';

export function toAtelierProfileDTO(profile: AtelierProfile): AtelierProfileDTO {
  return {
    whatsappPhone: profile.whatsappPhone,
    whatsappFormatted: profile.hasWhatsApp ? PhoneNumber.format(profile.whatsappPhone) : '',
    quoteValidityDays: profile.quoteValidityDays
  };
}

export class AtelierFacade implements AtelierService {
  constructor(private readonly profiles: AtelierProfileRepository) {}

  profile(): AtelierProfileDTO {
    return toAtelierProfileDTO(this.profiles.get());
  }

  saveProfile(input: SaveAtelierProfileInput): AtelierProfileDTO {
    const profile = AtelierProfile.create({ whatsappPhone: input.whatsappPhone, quoteValidityDays: input.quoteValidityDays });
    this.profiles.save(profile);
    return toAtelierProfileDTO(profile);
  }

  saveWhatsApp(phone: string): AtelierProfileDTO {
    assertDomain(AtelierProfile.isCompletePhone(phone), 'Informe o WhatsApp do ateliê completo, com DDD.');
    return this.saveProfile({ whatsappPhone: phone, quoteValidityDays: this.profiles.get().quoteValidityDays });
  }
}
