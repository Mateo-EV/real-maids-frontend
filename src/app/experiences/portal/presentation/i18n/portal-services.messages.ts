import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T4/S1 — copy of the portal service workflow (`/portal/services` and `/portal/services/:id`).
 *
 * It lives with the pages that render it instead of in the shared `core/i18n` catalog: the shared
 * catalog is namespaced by owner and would otherwise grow with every feature, while this copy is
 * only ever resolved by these two consumers. The runtime is the existing one — the portal shell
 * installs `LocaleScope`, each page reads `language()` from it and resolves its text here, so a
 * locale change re-renders without a remount and nothing outside the portal scope is affected.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated. Content the backend supplies
 * (code, property, service type, state name, calendar date and clock text, amounts, staff, ids)
 * never travels through this file and is printed literally in every locale.
 */
const SOURCE_MESSAGES = {
  "common.retry": "Reintentar",
  "common.stale": "Los datos pueden estar desactualizados.",
  "common.notRegistered": "No registrado",
  "common.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "services.title": "Mis servicios",
  "services.description": "Servicios de limpieza que programamos para ti",
  "services.loading": "Cargando servicios…",
  "services.refreshing": "Actualizando servicios…",
  "services.readForbidden": "No tienes permiso para consultar tus servicios.",
  "services.unconfigured": "El servicio de órdenes no está disponible en este entorno.",
  "services.unavailable": "No se pudo iniciar la consulta de tus servicios. Inténtalo de nuevo.",
  "services.readError": "No se pudieron cargar tus servicios. Inténtalo de nuevo.",
  "services.caption": "Mis servicios de limpieza",
  "services.columnService": "Servicio",
  "services.columnProperty": "Propiedad",
  "services.columnServiceType": "Tipo de servicio",
  "services.columnStatus": "Estado",
  "services.columnSchedule": "Programación",
  "services.columnDetail": "Detalle",
  "services.noSchedule": "Sin programación",
  "services.viewDetail": "Ver detalle",
  "services.viewDetailLabel": "Ver detalle del servicio {id}",
  "services.emptyTitle": "Aún no tienes servicios",
  "services.emptyDescription":
    "Cuando programemos un servicio de limpieza a tu nombre aparecerá aquí.",
  "services.pageEmptyTitle": "Esta página ya no tiene registros",
  "services.pageEmptyDescription": "La lista cambió. Vuelve a la primera página o reintenta.",
  "services.range": "{start}–{end} de {total} registros",
  "services.rangeUnverified": "Resultados sin verificar",
  "services.paginationLabel": "Paginación de mis servicios",
  "service.title": "Detalle del servicio",
  "service.description": "Información registrada de tu servicio de limpieza",
  "service.back": "Volver a mis servicios",
  "service.unavailableTitle": "Servicio no disponible",
  "service.invalidDescription":
    "El enlace no corresponde a un servicio válido. Vuelve a Mis servicios y abre uno de tu lista.",
  "service.notAvailableDescription":
    "Este servicio no está disponible en tu cuenta. Puede que ya no exista o que pertenezca a otra cuenta.",
  "service.loading": "Cargando servicio…",
  "service.refreshing": "Actualizando servicio…",
  "service.readForbidden": "No puedes consultar este servicio. Vuelve a Mis servicios.",
  "service.invalidResponse": "La respuesta del servicio no es válida. Reintenta la consulta.",
  "service.unavailableService": "El servicio de órdenes no está disponible en este momento.",
  "service.readError": "No se pudo cargar el servicio. Inténtalo de nuevo.",
  "service.fieldId": "Servicio (ID)",
  "service.fieldCode": "Código",
  "service.fieldRequestId": "Solicitud de origen (ID)",
  "service.fieldServiceType": "Tipo de servicio",
  "service.fieldEstimatedDuration": "Duración estimada (minutos)",
  "service.fieldEstimatedAmount": "Monto estimado",
  "service.fieldCreated": "Registro (UTC)",
  "service.fieldUpdated": "Última actualización (UTC)",
  "service.sectionProperty": "Propiedad",
  "service.fieldServiceProperty": "Propiedad del servicio",
  "service.fieldAlias": "Alias",
  "service.fieldAddress": "Dirección",
  "service.fieldCity": "Ciudad",
  "service.fieldRegion": "Región",
  "service.fieldPostalCode": "Código postal",
  "service.fieldArea": "Área (m²)",
  "service.fieldRooms": "Ambientes",
  "service.fieldBathrooms": "Baños",
  "service.fieldPets": "Mascotas",
  "service.yes": "Sí",
  "service.no": "No",
  "service.sectionSchedule": "Programación",
  "service.fieldDate": "Fecha",
  "service.fieldStartTime": "Hora de inicio",
  "service.fieldEndTime": "Hora de fin",
  "service.noSchedule": "Sin programación",
  "service.sectionStaff": "Equipo asignado",
  "service.noStaff": "Sin personal asignado",
  "service.sectionObservation": "Observación"
} as const

/** Every key this workflow can render, derived from the Spanish source. */
export type PortalServiceMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<PortalServiceMessageKey, string>> = {
  "common.retry": "Retry",
  "common.stale": "The data shown may be out of date.",
  "common.notRegistered": "Not registered",
  "common.session": "Your session is not available. Sign in again.",
  "services.title": "My services",
  "services.description": "Cleaning services we scheduled for you",
  "services.loading": "Loading services…",
  "services.refreshing": "Refreshing services…",
  "services.readForbidden": "You do not have permission to view your services.",
  "services.unconfigured": "The orders service is not available in this environment.",
  "services.unavailable": "We could not start loading your services. Please try again.",
  "services.readError": "Your services could not be loaded. Please try again.",
  "services.caption": "My cleaning services",
  "services.columnService": "Service",
  "services.columnProperty": "Property",
  "services.columnServiceType": "Service type",
  "services.columnStatus": "Status",
  "services.columnSchedule": "Schedule",
  "services.columnDetail": "Detail",
  "services.noSchedule": "No schedule",
  "services.viewDetail": "View detail",
  "services.viewDetailLabel": "View service {id} detail",
  "services.emptyTitle": "You have no services yet",
  "services.emptyDescription":
    "When we schedule a cleaning service in your name, it will appear here.",
  "services.pageEmptyTitle": "This page has no records left",
  "services.pageEmptyDescription": "The list changed. Go back to the first page or retry.",
  "services.range": "{start}–{end} of {total} records",
  "services.rangeUnverified": "Unverified results",
  "services.paginationLabel": "My services pagination",
  "service.title": "Service detail",
  "service.description": "Recorded information for your cleaning service",
  "service.back": "Back to my services",
  "service.unavailableTitle": "Service unavailable",
  "service.invalidDescription":
    "The link is not a valid service. Go back to My services and open one from your list.",
  "service.notAvailableDescription":
    "This service is not available in your account. It may no longer exist or belong to another account.",
  "service.loading": "Loading service…",
  "service.refreshing": "Refreshing service…",
  "service.readForbidden": "You cannot view this service. Go back to My services.",
  "service.invalidResponse": "The service response is invalid. Please retry.",
  "service.unavailableService": "The orders service is not available right now.",
  "service.readError": "The service could not be loaded. Please try again.",
  "service.fieldId": "Service (ID)",
  "service.fieldCode": "Code",
  "service.fieldRequestId": "Source request (ID)",
  "service.fieldServiceType": "Service type",
  "service.fieldEstimatedDuration": "Estimated duration (minutes)",
  "service.fieldEstimatedAmount": "Estimated amount",
  "service.fieldCreated": "Registered (UTC)",
  "service.fieldUpdated": "Last update (UTC)",
  "service.sectionProperty": "Property",
  "service.fieldServiceProperty": "Service property",
  "service.fieldAlias": "Alias",
  "service.fieldAddress": "Address",
  "service.fieldCity": "City",
  "service.fieldRegion": "Region",
  "service.fieldPostalCode": "Postal code",
  "service.fieldArea": "Area (m²)",
  "service.fieldRooms": "Rooms",
  "service.fieldBathrooms": "Bathrooms",
  "service.fieldPets": "Pets",
  "service.yes": "Yes",
  "service.no": "No",
  "service.sectionSchedule": "Schedule",
  "service.fieldDate": "Date",
  "service.fieldStartTime": "Start time",
  "service.fieldEndTime": "End time",
  "service.noSchedule": "No schedule",
  "service.sectionStaff": "Assigned team",
  "service.noStaff": "No staff assigned",
  "service.sectionObservation": "Observation"
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<PortalServiceMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of this workflow in `locale`, with the documented placeholders of the authored text
 * resolved. An unsupported locale resolves to the Spanish source, which is the same fallback the
 * private scopes use when the loaded session carries no verified language.
 */
export function portalServiceMessage(
  locale: AppLocale,
  key: PortalServiceMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
