import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T4/S1 — copy of the portal request workflow (`/portal/requests` and `/portal/requests/:id`).
 *
 * It lives with the pages that render it instead of in the shared `core/i18n` catalog: the shared
 * catalog is namespaced by owner and would otherwise grow with every feature, while this copy is
 * only ever resolved by these two consumers. The runtime is the existing one — the portal shell
 * installs `LocaleScope`, each page reads `language()` from it and resolves its text here, so a
 * locale change re-renders without a remount and nothing outside the portal scope is affected.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated. Content the backend supplies
 * (property, service type, state, dates, description, ids) never travels through this file and is
 * printed literally in every locale.
 */
const SOURCE_MESSAGES = {
  "common.retry": "Reintentar",
  "common.stale": "Los datos pueden estar desactualizados.",
  "common.notRegistered": "No registrado",
  "common.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "requests.title": "Mis solicitudes",
  "requests.description": "Solicitudes de servicio que registramos a tu nombre",
  "requests.loading": "Cargando solicitudes…",
  "requests.refreshing": "Actualizando solicitudes…",
  "requests.readForbidden": "No tienes permiso para consultar tus solicitudes.",
  "requests.unconfigured": "El servicio de solicitudes no está disponible en este entorno.",
  "requests.unavailable": "No se pudo iniciar la consulta de tus solicitudes. Inténtalo de nuevo.",
  "requests.readError": "No se pudieron cargar tus solicitudes. Inténtalo de nuevo.",
  "requests.caption": "Mis solicitudes de servicio",
  "requests.columnRequest": "Solicitud",
  "requests.columnProperty": "Propiedad",
  "requests.columnService": "Servicio",
  "requests.columnStatus": "Estado",
  "requests.columnDesiredDate": "Fecha deseada",
  "requests.columnRegistered": "Registrada (UTC)",
  "requests.columnDetail": "Detalle",
  "requests.viewDetail": "Ver detalle",
  "requests.viewDetailLabel": "Ver detalle de la solicitud {id}",
  "requests.mobileId": "Solicitud #{id}",
  "requests.emptyTitle": "Aún no tienes solicitudes",
  "requests.emptyDescription":
    "Cuando registremos una solicitud de servicio a tu nombre aparecerá aquí.",
  "requests.pageEmptyTitle": "Esta página ya no tiene registros",
  "requests.pageEmptyDescription": "La lista cambió. Vuelve a la primera página o reintenta.",
  "requests.range": "{start}–{end} de {total} registros",
  "requests.rangeUnverified": "Resultados sin verificar",
  "requests.paginationLabel": "Paginación de mis solicitudes",
  "request.title": "Detalle de solicitud",
  "request.description": "Información registrada de tu solicitud de servicio",
  "request.back": "Volver a mis solicitudes",
  "request.unavailableTitle": "Solicitud no disponible",
  "request.invalidDescription":
    "El enlace no corresponde a una solicitud válida. Vuelve a Mis solicitudes y abre una de tu lista.",
  "request.notAvailableDescription":
    "Esta solicitud no está disponible en tu cuenta. Puede que ya no exista o que pertenezca a otra cuenta.",
  "request.loading": "Cargando solicitud…",
  "request.refreshing": "Actualizando solicitud…",
  "request.readForbidden": "No puedes consultar esta solicitud. Vuelve a Mis solicitudes.",
  "request.invalidResponse": "La respuesta del servicio no es válida. Reintenta la consulta.",
  "request.unavailableService": "El servicio de solicitudes no está disponible en este momento.",
  "request.readError": "No se pudo cargar la solicitud. Inténtalo de nuevo.",
  "request.descriptionTitle": "Descripción",
  "request.fieldId": "Solicitud (ID)",
  "request.fieldProperty": "Propiedad",
  "request.fieldServiceType": "Tipo de servicio",
  "request.fieldDesiredDate": "Fecha deseada",
  "request.fieldRegistered": "Registro (UTC)",
  "request.fieldUpdated": "Última actualización (UTC)"
} as const

/** Every key this workflow can render, derived from the Spanish source. */
export type PortalRequestMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<PortalRequestMessageKey, string>> = {
  "common.retry": "Retry",
  "common.stale": "The data shown may be out of date.",
  "common.notRegistered": "Not registered",
  "common.session": "Your session is not available. Sign in again.",
  "requests.title": "My requests",
  "requests.description": "Service requests we registered in your name",
  "requests.loading": "Loading requests…",
  "requests.refreshing": "Refreshing requests…",
  "requests.readForbidden": "You do not have permission to view your requests.",
  "requests.unconfigured": "The requests service is not available in this environment.",
  "requests.unavailable": "We could not start loading your requests. Please try again.",
  "requests.readError": "Your requests could not be loaded. Please try again.",
  "requests.caption": "My service requests",
  "requests.columnRequest": "Request",
  "requests.columnProperty": "Property",
  "requests.columnService": "Service",
  "requests.columnStatus": "Status",
  "requests.columnDesiredDate": "Requested date",
  "requests.columnRegistered": "Registered (UTC)",
  "requests.columnDetail": "Detail",
  "requests.viewDetail": "View detail",
  "requests.viewDetailLabel": "View request {id} detail",
  "requests.mobileId": "Request #{id}",
  "requests.emptyTitle": "You have no requests yet",
  "requests.emptyDescription":
    "When we register a service request in your name, it will appear here.",
  "requests.pageEmptyTitle": "This page has no records left",
  "requests.pageEmptyDescription": "The list changed. Go back to the first page or retry.",
  "requests.range": "{start}–{end} of {total} records",
  "requests.rangeUnverified": "Unverified results",
  "requests.paginationLabel": "My requests pagination",
  "request.title": "Request detail",
  "request.description": "Recorded information for your service request",
  "request.back": "Back to my requests",
  "request.unavailableTitle": "Request unavailable",
  "request.invalidDescription":
    "The link is not a valid request. Go back to My requests and open one from your list.",
  "request.notAvailableDescription":
    "This request is not available in your account. It may no longer exist or belong to another account.",
  "request.loading": "Loading request…",
  "request.refreshing": "Refreshing request…",
  "request.readForbidden": "You cannot view this request. Go back to My requests.",
  "request.invalidResponse": "The service response is invalid. Please retry.",
  "request.unavailableService": "The requests service is not available right now.",
  "request.readError": "The request could not be loaded. Please try again.",
  "request.descriptionTitle": "Description",
  "request.fieldId": "Request (ID)",
  "request.fieldProperty": "Property",
  "request.fieldServiceType": "Service type",
  "request.fieldDesiredDate": "Requested date",
  "request.fieldRegistered": "Registered (UTC)",
  "request.fieldUpdated": "Last update (UTC)"
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<PortalRequestMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of this workflow in `locale`, with the documented placeholders of the authored text
 * resolved. An unsupported locale resolves to the Spanish source, which is the same fallback the
 * private scopes use when the loaded session carries no verified language.
 */
export function portalRequestMessage(
  locale: AppLocale,
  key: PortalRequestMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
