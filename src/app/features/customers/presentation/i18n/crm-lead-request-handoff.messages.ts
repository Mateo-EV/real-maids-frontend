import { AppLocale, DEFAULT_LOCALE, toAppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T5f/S1 — copy of the guided prospect → request handoff dialog (T4c).
 *
 * It is its own catalog, next to the CRM frame/customer one, the acquisition catalogs one, the
 * inbox one, the prospect dialogs one and the prospect detail one, and it is not merged into any of
 * them: this copy is only ever resolved by this one guided step. The runtime is the existing one —
 * `/admin` installs `LocaleScope` through `AdminShell` — but this dialog is attached by the CDK
 * overlay from the root injector, so it cannot see the shell scope; the opening page hands its
 * reactive `language()` reader over through the dialog context and
 * `crmLeadRequestHandoffLocale` keeps the previous behaviour (Spanish) for a caller that passes
 * nothing.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key. Everything the backend or the public
 * capture supplies — the prospect name and id, the verified customer name and id, the service type
 * name, the preferred day — is printed literally in every locale and never travels through this
 * file; nothing here is a payload, an authorization or a validation rule.
 */
const SOURCE_MESSAGES = {
  "handoff.title": "Crear solicitud desde el prospecto",
  "handoff.help":
    "La solicitud se crea con el editor existente. Verifica el cliente vinculado y elige una de sus propiedades activas, o créala ahora para este mismo cliente. Los datos de la cotización web solo proponen el tipo de servicio y el día: se pueden cambiar en la solicitud y nada se envía sin tu confirmación.",
  "handoff.customer.title": "Cliente vinculado",
  "handoff.customer.identity": "Cliente {name} · ID {id}",
  "handoff.inactive.title": "El cliente vinculado está inactivo",
  "handoff.inactive.description":
    "Una solicitud necesita un cliente activo verificado. Actívalo en el CRM y vuelve a consultar este prospecto.",
  "handoff.failed.title": "No se pudo verificar el cliente del prospecto",
  "handoff.failed.description":
    "Sin esa verificación no se ofrece crear ni usar propiedades del cliente.",
  "handoff.verifying": "Verificando",
  "handoff.verifying.text": "Verificando el cliente…",
  "handoff.retry": "Reintentar",
  "handoff.seeds.title": "Datos de la cotización web",
  "handoff.seeds.serviceType": "Tipo de servicio",
  "handoff.seeds.preferredDay": "Día preferido",
  "handoff.seeds.hint": "Se proponen en la solicitud y se pueden cambiar antes de guardarla.",
  "handoff.cancel": "Cancelar",
  "handoff.addProperty": "Agregar propiedad",
  "handoff.continue": "Continuar a la solicitud"
} as const

/** Every key the guided handoff can render, derived from the Spanish source. */
export type CrmLeadRequestHandoffMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<CrmLeadRequestHandoffMessageKey, string>> = {
  "handoff.title": "Create a request from the prospect",
  "handoff.help":
    "The request is created with the existing editor. Verify the linked customer and choose one of its active properties, or create it now for this same customer. The web quote details only propose the service type and the day: they can be changed in the request and nothing is sent without your confirmation.",
  "handoff.customer.title": "Linked customer",
  "handoff.customer.identity": "Customer {name} · ID {id}",
  "handoff.inactive.title": "The linked customer is inactive",
  "handoff.inactive.description":
    "A request needs a verified active customer. Activate it in the CRM and check this prospect again.",
  "handoff.failed.title": "The prospect's customer could not be verified",
  "handoff.failed.description":
    "Without that verification, neither creating nor using the customer's properties is offered.",
  "handoff.verifying": "Verifying",
  "handoff.verifying.text": "Verifying the customer…",
  "handoff.retry": "Retry",
  "handoff.seeds.title": "Web quote details",
  "handoff.seeds.serviceType": "Service type",
  "handoff.seeds.preferredDay": "Preferred day",
  "handoff.seeds.hint": "They are proposed in the request and can be changed before saving it.",
  "handoff.cancel": "Cancel",
  "handoff.addProperty": "Add property",
  "handoff.continue": "Continue to request"
}

const CATALOGS: Readonly<
  Record<AppLocale, Readonly<Record<CrmLeadRequestHandoffMessageKey, string>>>
> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the guided handoff in `locale`, with the documented placeholders of the authored text
 * resolved. An unsupported locale resolves to the Spanish source, which is the same fallback the
 * private scopes use when the loaded session carries no verified language.
 */
export function crmLeadRequestHandoffMessage(
  locale: AppLocale,
  key: CrmLeadRequestHandoffMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/**
 * Locale of a dialog that lives outside the shell's injector tree.
 *
 * The overlay attaches the dialog from the root injector, so the dialog cannot read the scope the
 * opening page inherits; the page hands its reactive reader over through the dialog context. A
 * caller that passes no reader keeps the previous behaviour — the authored Spanish — instead of
 * failing or reaching for a browser preference.
 */
export function crmLeadRequestHandoffLocale(read?: () => AppLocale | undefined): AppLocale {
  return read ? toAppLocale(read()) : DEFAULT_LOCALE
}
