import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import { CustomerSupportError } from "../../domain/errors/customer-support.error"

/**
 * T8/S1 — copy of the staff audience of the support module: `/admin/support` (inbox, its filter
 * row and the module KPIs it mounts) and `/admin/support/:id` (detail, own-issue timeline).
 *
 * It lives with the pages that render it instead of in the shared `core/i18n` catalog, so the
 * shared catalog does not grow with every feature and this copy is only ever resolved by these
 * consumers. The runtime is the existing one — `AdminShell` installs `LocaleScope`, each consumer
 * reads `language()` from it and resolves its text here, so a locale change re-renders without a
 * remount and nothing outside `/admin` is affected. The portal audience keeps its own catalog, so
 * this file never changes the customer-facing copy.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated. Content the backend supplies
 * (subject, customer name, the supplied state code and name, type name, dates, author, message,
 * ids and paging metadata) never travels through this file: it is printed literally in every
 * locale, and the state codes/transitions remain the server's closed vocabulary.
 */
const SOURCE_MESSAGES = {
  "common.retry": "Reintentar",
  "common.stale": "Los datos pueden estar desactualizados.",
  "common.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "common.yes": "Sí",
  "common.no": "No",
  "common.caseId": "Atención #{id}",
  "common.requiresResponseYes": "Sí, requiere respuesta",
  "common.requiresResponseNo": "No requiere respuesta",
  "common.utc": "{value} (UTC)",
  "metrics.summary": "Resumen de soporte",
  "metrics.received": "Recibidas",
  "metrics.inReview": "En revisión",
  "metrics.resolved": "Resueltas",
  "metrics.total": "Total de atenciones",
  "metrics.fromServer": "Del total del servidor",
  "metrics.loading": "Cargando estadísticas…",
  "metrics.unverified": "Estadísticas sin verificar",
  "metrics.refreshing": "Actualizando…",
  "metrics.stale": "Las estadísticas pueden estar desactualizadas.",
  "metrics.error": "No se pudo cargar el total de {label}.",
  "metrics.retry": "Reintentar {label}",
  "inbox.title": "Soporte al cliente",
  "inbox.description": "Bandeja de atenciones registradas",
  "inbox.loading": "Cargando atenciones…",
  "inbox.refreshing": "Actualizando atenciones…",
  "inbox.readForbidden": "No tienes permiso para consultar atenciones.",
  "inbox.unavailable": "No se pudo iniciar la consulta de atenciones. Inténtalo de nuevo.",
  "inbox.readError": "No se pudieron cargar las atenciones. Inténtalo de nuevo.",
  "inbox.caption": "Atenciones de soporte registradas",
  "inbox.colSubject": "Asunto / cliente",
  "inbox.colType": "Tipo",
  "inbox.colState": "Estado",
  "inbox.colRegistered": "Registro (UTC)",
  "inbox.colRequiresResponse": "Requiere respuesta",
  "inbox.viewDetailLabel": "Ver detalle de la atención {id} de {customer}",
  "inbox.typeFilter": "Tipo de atención",
  "inbox.typeAll": "Todos los tipos",
  "inbox.typeLoading": "Cargando tipos…",
  "inbox.typeError": "No se pudieron cargar los tipos de atención.",
  "inbox.customerFilter": "Cliente",
  "inbox.customerAll": "Todos los clientes",
  "inbox.customerEmpty": "Sin clientes para esta búsqueda.",
  "inbox.customerSearch": "Buscar cliente…",
  "inbox.customerError": "No se pudieron cargar los clientes.",
  "inbox.customerRetained": "Cliente #{id} · no disponible en esta página",
  "inbox.customerIdentity": "Cliente #{id}",
  "inbox.typeRetained": "Tipo #{id} · no disponible",
  "inbox.stateFilter": "Estado",
  "inbox.stateAll": "Todos los estados",
  "inbox.from": "Desde",
  "inbox.to": "Hasta",
  "inbox.create": "Crear atención",
  "inbox.created": "Atención creada correctamente.",
  "inbox.emptyTitle": "No hay atenciones",
  "inbox.emptyDescription": "El servidor no devolvió atenciones para esta consulta.",
  "inbox.pageEmptyTitle": "Esta página ya no tiene registros",
  "inbox.pageEmptyDescription": "El catálogo cambió. Selecciona otra página o reintenta.",
  "inbox.clearFilters": "Limpiar filtros",
  "inbox.range": "{start}–{end} de {total} registros",
  "inbox.unverified": "Resultados sin verificar",
  "inbox.pagination": "Paginación de atenciones",
  "detail.title": "Detalle de atención",
  "detail.description": "Atención de soporte registrada con su seguimiento",
  "detail.back": "Volver a soporte",
  "detail.addMessage": "Agregar mensaje",
  "detail.changeState": "Cambiar estado",
  "detail.invalidIdTitle": "Identificador de atención inválido",
  "detail.invalidIdDescription": "Vuelve a la bandeja y selecciona una atención.",
  "detail.loading": "Cargando atención…",
  "detail.refreshing": "Actualizando atención…",
  "detail.customer": "Cliente",
  "detail.customerId": "Cliente (ID)",
  "detail.requestTypeId": "Tipo de atención (ID)",
  "detail.registered": "Registro (UTC)",
  "detail.closed": "Cierre (UTC)",
  "detail.requiresResponse": "Requiere respuesta",
  "detail.notRegistered": "No registrado",
  "detail.descriptionTitle": "Descripción",
  "detail.orderTitle": "Orden asociada",
  "detail.orderFallback": "Orden #{id}",
  "detail.orderMissing": "No registrada",
  "detail.timelineTitle": "Seguimiento",
  "detail.timelineLabel": "Seguimiento de la atención",
  "detail.timelineEmptyTitle": "Sin seguimientos registrados",
  "detail.timelineEmptyDescription":
    "El servidor no devolvió mensajes de seguimiento para esta atención.",
  "detail.redactedAuthor": "Autor no mostrado",
  "detail.fromCustomer": "Del cliente",
  "detail.fromStaff": "Del personal",
  "detail.messageSaved": "Mensaje agregado correctamente.",
  "detail.stateSaved": "Estado de la atención actualizado correctamente.",
  "detail.notFound": "No se encontró la atención.",
  "detail.forbidden": "No tienes permiso para consultar esta atención.",
  "detail.invalidResponse": "La respuesta del servicio no es válida. Reintenta la consulta.",
  "detail.invalidId": "El identificador de la atención no es válido.",
  "detail.unavailable": "El servicio de soporte no está disponible en este momento.",
  "detail.readError": "No se pudo cargar la atención. Inténtalo de nuevo."
} as const

/** Every key the staff support screens can render, derived from the Spanish source. */
export type SupportAdminMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<SupportAdminMessageKey, string>> = {
  "common.retry": "Retry",
  "common.stale": "The data shown may be out of date.",
  "common.session": "Your session is not available. Sign in again.",
  "common.yes": "Yes",
  "common.no": "No",
  "common.caseId": "Case #{id}",
  "common.requiresResponseYes": "Yes, a reply is required",
  "common.requiresResponseNo": "No reply required",
  "common.utc": "{value} (UTC)",
  "metrics.summary": "Support summary",
  "metrics.received": "Received",
  "metrics.inReview": "In review",
  "metrics.resolved": "Resolved",
  "metrics.total": "Total cases",
  "metrics.fromServer": "From the server total",
  "metrics.loading": "Loading statistics…",
  "metrics.unverified": "Unverified statistics",
  "metrics.refreshing": "Refreshing…",
  "metrics.stale": "The statistics may be out of date.",
  "metrics.error": "The total for {label} could not be loaded.",
  "metrics.retry": "Retry {label}",
  "inbox.title": "Customer support",
  "inbox.description": "Inbox of registered support cases",
  "inbox.loading": "Loading support cases…",
  "inbox.refreshing": "Refreshing support cases…",
  "inbox.readForbidden": "You do not have permission to view support cases.",
  "inbox.unavailable": "We could not start loading the support cases. Please try again.",
  "inbox.readError": "The support cases could not be loaded. Please try again.",
  "inbox.caption": "Registered support cases",
  "inbox.colSubject": "Subject / customer",
  "inbox.colType": "Type",
  "inbox.colState": "Status",
  "inbox.colRegistered": "Registered (UTC)",
  "inbox.colRequiresResponse": "Reply required",
  "inbox.viewDetailLabel": "View case {id} detail for {customer}",
  "inbox.typeFilter": "Case type",
  "inbox.typeAll": "All types",
  "inbox.typeLoading": "Loading types…",
  "inbox.typeError": "The case types could not be loaded.",
  "inbox.customerFilter": "Customer",
  "inbox.customerAll": "All customers",
  "inbox.customerEmpty": "No customers for this search.",
  "inbox.customerSearch": "Search customer…",
  "inbox.customerError": "The customers could not be loaded.",
  "inbox.customerRetained": "Customer #{id} · not available on this page",
  "inbox.customerIdentity": "Customer #{id}",
  "inbox.typeRetained": "Type #{id} · not available",
  "inbox.stateFilter": "Status",
  "inbox.stateAll": "All statuses",
  "inbox.from": "From",
  "inbox.to": "To",
  "inbox.create": "Create case",
  "inbox.created": "Case created successfully.",
  "inbox.emptyTitle": "There are no support cases",
  "inbox.emptyDescription": "The server returned no support cases for this query.",
  "inbox.pageEmptyTitle": "This page has no records left",
  "inbox.pageEmptyDescription": "The catalog changed. Select another page or retry.",
  "inbox.clearFilters": "Clear filters",
  "inbox.range": "{start}–{end} of {total} records",
  "inbox.unverified": "Unverified results",
  "inbox.pagination": "Support cases pagination",
  "detail.title": "Case detail",
  "detail.description": "Registered support case with its follow-up",
  "detail.back": "Back to support",
  "detail.addMessage": "Add message",
  "detail.changeState": "Change status",
  "detail.invalidIdTitle": "Invalid support case identifier",
  "detail.invalidIdDescription": "Go back to the inbox and select a case.",
  "detail.loading": "Loading case…",
  "detail.refreshing": "Refreshing case…",
  "detail.customer": "Customer",
  "detail.customerId": "Customer (ID)",
  "detail.requestTypeId": "Case type (ID)",
  "detail.registered": "Registered (UTC)",
  "detail.closed": "Closed (UTC)",
  "detail.requiresResponse": "Reply required",
  "detail.notRegistered": "Not registered",
  "detail.descriptionTitle": "Description",
  "detail.orderTitle": "Related order",
  "detail.orderFallback": "Order #{id}",
  "detail.orderMissing": "Not registered",
  "detail.timelineTitle": "Follow-up",
  "detail.timelineLabel": "Case follow-ups",
  "detail.timelineEmptyTitle": "No follow-ups recorded",
  "detail.timelineEmptyDescription": "The server returned no follow-up messages for this case.",
  "detail.redactedAuthor": "Author not shown",
  "detail.fromCustomer": "From the customer",
  "detail.fromStaff": "From staff",
  "detail.messageSaved": "Message added successfully.",
  "detail.stateSaved": "Case status updated successfully.",
  "detail.notFound": "The support case was not found.",
  "detail.forbidden": "You do not have permission to view this support case.",
  "detail.invalidResponse": "The service response is invalid. Please retry.",
  "detail.invalidId": "The support case identifier is not valid.",
  "detail.unavailable": "The support service is not available right now.",
  "detail.readError": "The support case could not be loaded. Please try again."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<SupportAdminMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the staff support screens in `locale`, with the documented placeholders of the authored
 * text resolved. An unsupported locale resolves to the Spanish source, which is the same fallback
 * the private scopes use when the loaded session carries no verified language.
 */
export function supportAdminMessage(
  locale: AppLocale,
  key: SupportAdminMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/**
 * The inbox read failures this page renders, as copy keys: the store's own message is never
 * printed, and a code that is not listed keeps the generic read failure.
 */
export function supportAdminInboxErrorKey(
  code: CustomerSupportError["code"] | undefined
): SupportAdminMessageKey {
  switch (code) {
    case "FORBIDDEN":
      return "inbox.readForbidden"
    case "UNAUTHENTICATED":
      return "common.session"
    case "UNAVAILABLE":
      return "inbox.unavailable"
    default:
      return "inbox.readError"
  }
}

/** The detail read failures this page renders, as copy keys, mapped by documented code. */
export function supportAdminDetailErrorKey(
  code: CustomerSupportError["code"] | undefined
): SupportAdminMessageKey {
  switch (code) {
    case "NOT_FOUND":
      return "detail.notFound"
    case "FORBIDDEN":
      return "detail.forbidden"
    case "INVALID_RESPONSE":
      return "detail.invalidResponse"
    case "UNAUTHENTICATED":
      return "common.session"
    case "VALIDATION":
      return "detail.invalidId"
    case "UNAVAILABLE":
      return "detail.unavailable"
    default:
      return "detail.readError"
  }
}
