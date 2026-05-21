import { normalizeLangCode } from "./languages";

/** Partner speaks what starter learns; partner learns what starter speaks. */
export function inferPartnerLanguages(
  starter: { speaks: string; learning: string },
  partner?: { speaks?: string; learning?: string },
): { speaks: string; learning: string } {
  const partnerSpeaks = partner?.speaks?.trim()
    ? normalizeLangCode(partner.speaks)
    : normalizeLangCode(starter.learning);
  const partnerLearning = partner?.learning?.trim()
    ? normalizeLangCode(partner.learning)
    : normalizeLangCode(starter.speaks);
  return { speaks: partnerSpeaks, learning: partnerLearning };
}
