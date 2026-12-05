import { AppLocale } from "@/app/core/i18n/locale"

/**
 * Bilingual presentation of the web-visible **service types**.
 *
 * The frontend's service-type contract carries only the supplied label: it observes no translation
 * field, no localized projection and no second catalogue, and the catalogue's own administration is
 * not part of this slice. So the label is what both audiences share, and this module pairs the seven
 * labels the public catalogue returned with the English copy the public landing shows. Keying is by
 * label rather than by id because some private projections (a lead captured from the web form, an
 * agenda entry) carry no type id at all — not because an id is a worse identity.
 *
 * This is presentation only: it changes no request, payload, id, order or authorization.
 * `serviceTypeLabel` prints a nonblank label it does not know **exactly as supplied**, so every
 * existing consumer keeps showing stored text; `confirmedServiceTypeLabel` reports an unknown label
 * as absent, which is what the English-only public selector needs so an untranslated option cannot
 * appear — or be submitted — on the landing.
 *
 * Both the Spanish and the English form of a pair are keys, so a stored value written in either
 * language resolves to the requested one.
 */
interface ServiceTypeLabels {
  readonly es: string
  readonly en: string
}

const NAMED_SERVICE_TYPES: readonly ServiceTypeLabels[] = [
  { es: "Limpieza de alfombras y tapicería", en: "Carpet and Upholstery Cleaning" },
  { es: "Limpieza de local comercial", en: "Commercial Premises Cleaning" },
  { es: "Limpieza de mudanza", en: "Move-In / Move-Out Cleaning" },
  { es: "Limpieza de oficina", en: "Office Cleaning" },
  { es: "Limpieza estándar", en: "Standard Cleaning" },
  { es: "Limpieza post construcción", en: "Post-Construction Cleaning" },
  { es: "Limpieza profunda", en: "Deep Cleaning" }
]

/**
 * Lookup key of a supplied label: accents, case, padding and separators do not distinguish two
 * names, so `Limpieza estandar` and `  LIMPIEZA  PROFUNDA ` match their catalog entry instead of
 * falling through as unknown.
 */
function lookupKey(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
}

const LABELS_BY_KEY = new Map<string, ServiceTypeLabels>(
  NAMED_SERVICE_TYPES.flatMap(type => [
    [lookupKey(type.es), type] as const,
    [lookupKey(type.en), type] as const
  ])
)

function namedType(label: string): ServiceTypeLabels | undefined {
  return LABELS_BY_KEY.get(lookupKey(label))
}

/**
 * Label of a supplied service type in `language`.
 *
 * - a known type prints its label in that language;
 * - a nonblank unknown label prints the supplied text **exactly** (no trimming, no rewriting);
 * - an absent or whitespace-only label is absent (`null`), never an empty string or an invented name.
 *
 * The return type is the whole contract — one signature, so a caller can never believe a blank input
 * produced a string (`null` is part of the answer, not an exception).
 */
export function serviceTypeLabel(
  name: string | null | undefined,
  language: AppLocale
): string | null {
  if (!name || name.trim().length === 0) return null
  return namedType(name)?.[language] ?? name
}

/**
 * Label of a supplied service type only when this shared contract knows it.
 *
 * The public site is English-only, so an untranslated name is reported as absent (`null`) and the
 * consuming selector drops it instead of showing Spanish copy to an English visitor. An absent or
 * whitespace-only input is absent here too.
 */
export function confirmedServiceTypeLabel(
  name: string | null | undefined,
  language: AppLocale
): string | null {
  if (!name || name.trim().length === 0) return null
  return namedType(name)?.[language] ?? null
}
