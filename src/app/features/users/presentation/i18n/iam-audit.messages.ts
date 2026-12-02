import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import type { AuditLogErrorCode } from "../../domain/errors/audit-log.error"

/**
 * T6b/S1 — copy of the IAM audit flow: the viewer (`/admin/users` → Auditoría) and the detail
 * dialog it opens.
 *
 * It is a flow-owned catalog instead of an entry in the shared `core/i18n` catalog: the shared one
 * is namespaced by owner and would otherwise grow with every feature, while this copy is only ever
 * resolved by these two consumers. The runtime is the existing one — `/admin` installs
 * `LocaleScope` through `AdminShell`, so the viewer inherits that scope, reads `language()` from it
 * and re-renders when the confirmed session language changes. Nothing here installs or replaces a
 * scope.
 *
 * The detail dialog is a root overlay: `HlmDialogService` creates it from the root injector, where
 * that scope is not reachable, so the viewer hands its reactive language over through the existing
 * `AuditDetailContext`. A consumer that hands nothing keeps the authored Spanish, because the root
 * scope reports no verified session.
 *
 * Content the backend supplies never travels through this file: the responsible actor's name and
 * email, the entity and action codes, the record/IP values, the UTC instants and the stored
 * description are printed literally in every locale.
 *
 * The failure copy is project copy, not backend text. The domain maps its typed
 * `AuditLogErrorCode` to a hardcoded Spanish sentence (`domain/errors/audit-log.error.ts`), so this
 * catalog carries the same sentences per code and `iamAuditErrorKey` binds the union exhaustively:
 * adding a code later cannot ship without copy, and no server message is printed.
 */
const SOURCE_MESSAGES = {
  "viewer.title": "Visor de Auditoría y Trazabilidad",
  "viewer.description": "Consulta quién, cuándo y qué registro cambió.",
  "viewer.actorLabel": "Usuario responsable",
  "viewer.actorAll": "Todos los actores",
  "viewer.actorSearchLabel": "Buscar actor por nombre o correo",
  "viewer.actorSearchPlaceholder": "Buscar nombre o correo…",
  "viewer.actorPages": "Páginas de actores",
  "viewer.actorPrevious": "Anterior",
  "viewer.actorPreviousLabel": "Actores anteriores",
  "viewer.actorNext": "Siguiente",
  "viewer.actorNextLabel": "Actores siguientes",
  "viewer.actorPage": "Página {page} de {pages}",
  "viewer.actorUnavailable": "Actor no disponible",
  "viewer.moreFilters": "Más filtros",
  "viewer.secondaryCount": "{count} filtros adicionales aplicados",
  "viewer.from": "Desde (UTC)",
  "viewer.to": "Hasta (UTC)",
  "viewer.invalidDay": "Usa una fecha válida AAAA-MM-DD.",
  "viewer.allEntities": "Todas las entidades",
  "viewer.allActions": "Todas las acciones",
  "viewer.appliedFilters": "Filtros aplicados",
  "viewer.chipActor": "Actor: {value}",
  "viewer.chipFrom": "Desde (UTC): {value}",
  "viewer.chipTo": "Hasta (UTC): {value}",
  "viewer.chipEntity": "Entidad: {value}",
  "viewer.chipAction": "Acción: {value}",
  "viewer.removeFilter": "Quitar {label}",
  "viewer.clearAll": "Limpiar todo",
  "viewer.rangeHelp":
    "Días UTC, desde y hasta incluidos. CSV: todos los resultados del filtro, máximo {max} eventos.",
  "viewer.actorHelp":
    "Busca usuarios y selecciona un actor. La búsqueda no cambia el filtro seleccionado. Actores históricos o eliminados pueden no aparecer; Todos los actores conserva sus eventos. Los resultados, totales y CSV provienen de auditoría del servidor, no del catálogo de usuarios.",
  "viewer.actorsLoading": "Buscando actores…",
  "viewer.actorsErrorTitle": "No pudimos buscar actores",
  "viewer.actorsErrorDescription": "El actor elegido y la consulta de auditoría se conservan.",
  "viewer.actorsRetry": "Reintentar búsqueda de actores",
  "viewer.actorsEmpty": "Sin coincidencias. Esto no indica ausencia de eventos.",
  "viewer.loading": "Cargando auditoría…",
  "viewer.refreshing": "Actualizando auditoría…",
  "viewer.errorTitle": "No pudimos consultar la auditoría",
  "viewer.stale": "Los resultados conservados pueden estar desactualizados.",
  "viewer.emptyTitle": "Sin resultados",
  "viewer.emptyDescription":
    "No hay registros para estos filtros. Prueba otra fecha o limpia los filtros.",
  "viewer.showAll": "Mostrar todos",
  "viewer.caption": "Registros de auditoría, fechas en UTC",
  "viewer.columnTimestamp": "Timestamp (UTC)",
  "viewer.columnEntity": "Entidad afectada",
  "viewer.columnRecordId": "ID registro",
  "viewer.columnDetail": "Detalle (diff)",
  "viewer.viewDetailLabel": "Ver detalle LOG-{id}",
  "viewer.viewChanges": "Ver cambios",
  "viewer.viewDetail": "Ver detalle",
  "viewer.range": "Mostrando {start}–{end} de {total} registros",
  "viewer.paginationLabel": "Paginación de auditoría",
  "viewer.exportCsv": "Exportar CSV",
  "viewer.exporting": "Exportando…",
  "viewer.exportingLabel": "Exportando",
  "viewer.exportErrorTitle": "No se inició la descarga",
  "viewer.exportRetryHint": "Reintenta con {action}.",
  "viewer.exportFailed": "No se pudo exportar la auditoría. Inténtalo de nuevo.",
  "viewer.exportStarted": "Descarga de auditoría iniciada",
  "detail.title": "Detalle de auditoría · LOG-{id}",
  "detail.description": "Metadatos y cambios disponibles del registro seleccionado.",
  "detail.loading": "Cargando detalle…",
  "detail.errorTitle": "No pudimos cargar el detalle",
  "detail.actor": "Responsable",
  "detail.actorEmail": "Correo del actor",
  "detail.detailsTitle": "Detalles",
  "detail.changesTitle": "Cambios registrados",
  "detail.before": "Antes",
  "detail.after": "Después",
  "detail.noChanges": "Este registro no incluye valores antes/después.",
  "detail.close": "Cerrar",
  "detail.loadFailed": "No se pudo consultar el registro. Inténtalo de nuevo.",
  "common.retry": "Reintentar",
  "common.unavailable": "No disponible",
  "common.noValue": "Sin valor",
  "common.date": "Fecha UTC",
  "common.entity": "Entidad",
  "common.record": "Registro",
  "common.ip": "IP / Origen",
  "common.action": "Acción",
  "error.invalidPagination": "Paginación no válida",
  "error.invalidFilter": "Filtros no válidos",
  "error.invalidResponse": "Respuesta de auditoría no válida",
  "error.notFound": "Registro no encontrado",
  "error.unexpected": "No se pudo consultar la auditoría",
  "error.network": "No se pudo conectar con el servidor",
  "error.unconfigured": "API de auditoría no disponible",
  "error.unauthenticated": "La sesión no está disponible. Inicia sesión de nuevo.",
  "error.forbidden": "No tienes autorización para consultar la auditoría.",
  "error.exportLimit":
    "El servidor rechazó la exportación. Reduce los filtros: el máximo es 10000 eventos.",
  "error.exportEmpty": "El servidor no devolvió contenido para descargar",
  "error.downloadUnavailable": "Descarga no disponible",
  "error.downloadFailed": "No se pudo iniciar la descarga",
  "error.unsupported": "Operación de auditoría no disponible"
}

const ENGLISH_MESSAGES: Readonly<Record<keyof typeof SOURCE_MESSAGES, string>> = {
  "viewer.title": "Audit and traceability viewer",
  "viewer.description": "See who changed which record and when.",
  "viewer.actorLabel": "Responsible user",
  "viewer.actorAll": "All actors",
  "viewer.actorSearchLabel": "Search actor by name or email",
  "viewer.actorSearchPlaceholder": "Search name or email…",
  "viewer.actorPages": "Actor pages",
  "viewer.actorPrevious": "Previous",
  "viewer.actorPreviousLabel": "Previous actors",
  "viewer.actorNext": "Next",
  "viewer.actorNextLabel": "Next actors",
  "viewer.actorPage": "Page {page} of {pages}",
  "viewer.actorUnavailable": "Actor unavailable",
  "viewer.moreFilters": "More filters",
  "viewer.secondaryCount": "{count} additional filters applied",
  "viewer.from": "From (UTC)",
  "viewer.to": "To (UTC)",
  "viewer.invalidDay": "Use a valid YYYY-MM-DD date.",
  "viewer.allEntities": "All entities",
  "viewer.allActions": "All actions",
  "viewer.appliedFilters": "Applied filters",
  "viewer.chipActor": "Actor: {value}",
  "viewer.chipFrom": "From (UTC): {value}",
  "viewer.chipTo": "To (UTC): {value}",
  "viewer.chipEntity": "Entity: {value}",
  "viewer.chipAction": "Action: {value}",
  "viewer.removeFilter": "Remove {label}",
  "viewer.clearAll": "Clear all",
  "viewer.rangeHelp":
    "Days in UTC, both ends included. CSV: every result of the filter, up to {max} events.",
  "viewer.actorHelp":
    "Search users and select one actor. The search does not change the selected filter. Historical or deleted actors may not appear; All actors keeps their events. Results, totals and CSV come from the server audit, not from the user catalog.",
  "viewer.actorsLoading": "Searching actors…",
  "viewer.actorsErrorTitle": "We could not search actors",
  "viewer.actorsErrorDescription": "The chosen actor and the audit query are kept.",
  "viewer.actorsRetry": "Retry actor search",
  "viewer.actorsEmpty": "No matches. This does not mean there are no events.",
  "viewer.loading": "Loading audit…",
  "viewer.refreshing": "Refreshing audit…",
  "viewer.errorTitle": "We could not read the audit",
  "viewer.stale": "The retained results may be out of date.",
  "viewer.emptyTitle": "No results",
  "viewer.emptyDescription":
    "There are no records for these filters. Try another date or clear the filters.",
  "viewer.showAll": "Show all",
  "viewer.caption": "Audit records, dates in UTC",
  "viewer.columnTimestamp": "Timestamp (UTC)",
  "viewer.columnEntity": "Affected entity",
  "viewer.columnRecordId": "Record ID",
  "viewer.columnDetail": "Detail (diff)",
  "viewer.viewDetailLabel": "View LOG-{id} detail",
  "viewer.viewChanges": "View changes",
  "viewer.viewDetail": "View detail",
  "viewer.range": "Showing {start}–{end} of {total} records",
  "viewer.paginationLabel": "Audit pagination",
  "viewer.exportCsv": "Export CSV",
  "viewer.exporting": "Exporting…",
  "viewer.exportingLabel": "Exporting",
  "viewer.exportErrorTitle": "The download did not start",
  "viewer.exportRetryHint": "Retry with {action}.",
  "viewer.exportFailed": "The audit could not be exported. Please try again.",
  "viewer.exportStarted": "Audit download started",
  "detail.title": "Audit detail · LOG-{id}",
  "detail.description": "Metadata and changes available for the selected record.",
  "detail.loading": "Loading detail…",
  "detail.errorTitle": "We could not load the detail",
  "detail.actor": "Responsible",
  "detail.actorEmail": "Actor email",
  "detail.detailsTitle": "Details",
  "detail.changesTitle": "Recorded changes",
  "detail.before": "Before",
  "detail.after": "After",
  "detail.noChanges": "This record has no before/after values.",
  "detail.close": "Close",
  "detail.loadFailed": "The record could not be read. Please try again.",
  "common.retry": "Retry",
  "common.unavailable": "Not available",
  "common.noValue": "No value",
  "common.date": "Date (UTC)",
  "common.entity": "Entity",
  "common.record": "Record",
  "common.ip": "IP / Source",
  "common.action": "Action",
  "error.invalidPagination": "Invalid pagination",
  "error.invalidFilter": "Invalid filters",
  "error.invalidResponse": "Invalid audit response",
  "error.notFound": "Record not found",
  "error.unexpected": "The audit could not be read",
  "error.network": "The server could not be reached",
  "error.unconfigured": "The audit API is not available",
  "error.unauthenticated": "Your session is not available. Sign in again.",
  "error.forbidden": "You do not have permission to read the audit.",
  "error.exportLimit":
    "The server rejected the export. Narrow the filters: the maximum is 10000 events.",
  "error.exportEmpty": "The server returned no content to download",
  "error.downloadUnavailable": "Download unavailable",
  "error.downloadFailed": "The download could not be started",
  "error.unsupported": "Audit operation not available"
}

export type IamAuditMessageKey = keyof typeof SOURCE_MESSAGES

/**
 * Copy key of every typed audit failure. Exhaustive over `AuditLogErrorCode`, so a new documented
 * code cannot be rendered without authored copy in both locales.
 */
const ERROR_KEYS: Readonly<Record<AuditLogErrorCode, IamAuditMessageKey>> = {
  INVALID_PAGINATION: "error.invalidPagination",
  INVALID_FILTER: "error.invalidFilter",
  INVALID_RESPONSE: "error.invalidResponse",
  AUDIT_LOG_NOT_FOUND: "error.notFound",
  UNEXPECTED: "error.unexpected",
  NETWORK: "error.network",
  UNCONFIGURED: "error.unconfigured",
  UNAUTHENTICATED: "error.unauthenticated",
  FORBIDDEN: "error.forbidden",
  EXPORT_LIMIT: "error.exportLimit",
  EXPORT_EMPTY: "error.exportEmpty",
  DOWNLOAD_UNAVAILABLE: "error.downloadUnavailable",
  DOWNLOAD_FAILED: "error.downloadFailed",
  UNSUPPORTED: "error.unsupported"
}

/** Copy key for a typed audit failure; the message is resolved in the template, never stored. */
export function iamAuditErrorKey(code: AuditLogErrorCode): IamAuditMessageKey {
  return ERROR_KEYS[code] ?? "error.unexpected"
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<IamAuditMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the audit flow in `locale`, with the authored placeholders resolved. An unsupported
 * locale resolves to the Spanish source, the same fallback the private scopes use when the loaded
 * session carries no verified language.
 */
export function iamAuditMessage(
  locale: AppLocale,
  key: IamAuditMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
