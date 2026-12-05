import { assertDomain, DomainError } from '@shared/domain/DomainError';
import { PhoneNumber } from '@shared/domain/PhoneNumber';
import { AtelierProfile } from '../domain/AtelierProfile';
import type { AtelierProfileRepository } from '../domain/AtelierProfileRepository';
import { PixKey } from '../domain/PixKey';
import { PIX_CITY_MAX, PIX_NAME_MAX, PIX_TEST_AMOUNT_CENTS, PIX_TEST_TXID, PixPayload, pixText } from '../domain/PixPayload';
import type { AtelierProfileDTO, AtelierService, PixCheckDTO, PixInput, PixTestDTO, SaveAtelierProfileInput } from './AtelierService';

export function toAtelierProfileDTO(profile: AtelierProfile): AtelierProfileDTO {
  const p = profile.toProps();
  return {
    brandName: p.brandName,
    brandPixName: pixText(p.brandName, PIX_NAME_MAX),
    whatsappPhone: p.whatsappPhone,
    whatsappFormatted: profile.hasWhatsApp ? PhoneNumber.format(p.whatsappPhone) : '',
    quoteValidityDays: p.quoteValidityDays,
    pixKeyType: p.pixKeyType,
    pixKey: p.pixKey,
    pixName: p.pixName,
    pixCity: p.pixCity,
    hasPix: profile.hasPix,
    depositPercent: p.depositPercent,
    signature: p.signature
  };
}

export class AtelierFacade implements AtelierService {
  constructor(private readonly profiles: AtelierProfileRepository) {}

  profile(): AtelierProfileDTO {
    return toAtelierProfileDTO(this.profiles.get());
  }

  saveProfile(input: SaveAtelierProfileInput): AtelierProfileDTO {
    const changes = Object.fromEntries(Object.entries(input ?? {}).filter(([, value]) => value !== undefined));
    const profile = AtelierProfile.create({ ...this.profiles.get().toProps(), ...changes } as SaveAtelierProfileInput);
    this.profiles.save(profile);
    return toAtelierProfileDTO(profile);
  }

  saveWhatsApp(phone: string): AtelierProfileDTO {
    assertDomain(AtelierProfile.isCompletePhone(phone), 'Informe o WhatsApp do ateliê completo, com DDD.');
    const current = this.profiles.get();
    return this.saveProfile({ whatsappPhone: phone, quoteValidityDays: current.quoteValidityDays });
  }

  checkPix(input: PixInput): PixCheckDTO {
    const name = pixText(input?.pixName, PIX_NAME_MAX);
    const city = pixText(input?.pixCity, PIX_CITY_MAX);
    let error: string | null = null;
    if (String(input?.pixKey ?? '').trim()) {
      try {
        AtelierProfile.pixFields(input.pixKeyType, input.pixKey, input.pixName, input.pixCity);
      } catch (e) {
        error = e instanceof DomainError ? e.message : 'Chave Pix inválida.';
      }
    }
    return { name, city, error, warning: PixKey.isType(input?.pixKeyType) ? PixKey.warning(input.pixKeyType) : null };
  }

  testPix(input: PixInput): PixTestDTO {
    assertDomain(String(input?.pixKey ?? '').trim() !== '', 'Informe a chave Pix para testar.');
    const pix = AtelierProfile.pixFields(input.pixKeyType, input.pixKey, input.pixName, input.pixCity);
    const code = PixPayload.build({ key: pix.pixKey, name: pix.pixName, city: pix.pixCity, amountCents: PIX_TEST_AMOUNT_CENTS, txid: PIX_TEST_TXID });
    return { code, amountCents: PIX_TEST_AMOUNT_CENTS, txid: PIX_TEST_TXID };
  }
}
