import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T8/S1 — copy of the reports screen (W6/W7, report catalogue, generated-report history and CSV).
 *
 * It is a flow-owned catalog instead of an entry in the shared `core/i18n` one, which is namespaced
 * by owner and would otherwise grow with every feature. The runtime is the existing one: `/admin`
 * installs `LocaleScope` through `AdminShell`, so this page inherits that scope, reads `language()`
 * and re-renders when the confirmed session language changes. Nothing here installs a scope.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key.
 *
 * The server keeps its authority over the report itself: the chosen type, the returned period, the
 * column headers, the cell values, the registered user and the generated instants are printed
 * literally in every locale and never travel through this file. The placeholders below only carry
 * values the page already resolved: the report title, the chosen type, and the paging range.
 */
const SOURCE_MESSAGES = {
  "table.title": "Reporte generado",
  "table.description":
    "Elegí un tipo del catálogo del servidor y, si querés, acotá el período. Generar registra el reporte en el servidor.",
  "action.generate": "Generar",
  "action.download": "Descargar CSV",
  "fields.type": "Tipo de reporte",
  "fields.typePlaceholder": "Elegí un tipo",
  "fields.typeUnavailable": "{type} · no disponible",
  "dates.from": "Desde",
  "dates.to": "Hasta",
  "period.hint":
    "Dejá las fechas en blanco para usar el período por defecto del servidor. Un período es desde/hasta inclusive.",
  "types.loading": "Cargando tipos de reporte…",
  "types.refreshing": "Actualizando tipos de reporte…",
  "types.retry": "Reintentar tipos de reporte",
  "types.empty": "El servidor no ofreció ningún tipo de reporte disponible.",
  "download.loading": "Descargando CSV…",
  "generate.loading": "Generando reporte…",
  "generate.errorNote":
    "La generación no llegó a confirmarse, así que el resultado es desconocido: si el servidor alcanzó a registrarla, volver a generar crearía un registro nuevo. Revisá el historial antes de reintentar. No se reintenta solo.",
  "generate.retry": "Reintentar generación",
  "report.period": "{title} · período devuelto por el servidor:",
  "report.caption": "Celdas tal como las devolvió el servidor, en el orden del documento",
  "report.noRows": "El reporte se generó sin filas.",
  "report.empty": "Todavía no generaste un reporte para este tipo y período.",
  "history.title": "Historial de reportes generados",
  "history.description": "Reportes registrados por el servidor, ordenados por el servidor.",
  "history.refresh": "Actualizar historial",
  "history.loading": "Cargando historial de reportes…",
  "history.refreshing": "Actualizando historial de reportes…",
  "history.stale": "El historial puede estar desactualizado.",
  "history.retry": "Reintentar historial",
  "history.empty": "Todavía no se generó ningún reporte en el servidor.",
  "history.caption": "Reportes registrados por el servidor, ordenados por el servidor",
  "history.columnType": "Tipo",
  "history.columnFormat": "Formato",
  "history.columnParameters": "Parámetros",
  "history.columnUser": "Usuario",
  "history.columnGenerated": "Generado",
  "history.range": "Mostrando {start}–{end} de {total}",
  "history.noRows": "Sin registros",
  "history.unverified": "Historial sin verificar",
  "history.pagination": "Paginación del historial de reportes",
  "download.noteUnknown":
    "El resultado de la descarga es desconocido: el servidor pudo haber registrado el reporte igual. Revisá el historial antes de volver a descargar. No se reintenta solo.",
  "download.noteRegistered":
    "El servidor ya registró el reporte en el historial; la descarga del archivo no llegó a iniciarse.",
  "download.conflict":
    "Ya hay una descarga en curso. Esperá a que termine antes de descargar de nuevo.",
  "download.validation":
    "El reporte generado ya no corresponde al tipo y período elegidos. Volvé a generarlo antes de descargarlo.",
  "download.unsupported": "El navegador no pudo iniciar la descarga del CSV.",
  "download.invalidResponse": "El servidor devolvió un archivo que no se puede descargar como CSV.",
  "download.unexpected": "El navegador no pudo iniciar la descarga del CSV.",
  "toast.generated": 'Reporte "{title}" generado correctamente.',
  "toast.downloadStarted": "Descarga del reporte iniciada.",
  "error.validation": "El tipo o el período elegido no es válido. Revisalo y volvé a intentar.",
  "error.unauthenticated":
    "Tu sesión no está disponible. Iniciá sesión de nuevo para ver los reportes.",
  "error.forbidden":
    "No tenés permiso para ver ni generar reportes. El backend exige la autoridad REPORTE_LEER.",
  "error.network": "No se pudo contactar al servidor. Volvé a intentar cuando esté disponible.",
  "error.notFound": "El servidor no encontró el recurso solicitado.",
  "error.conflict": "Ya hay una generación en curso. Esperá a que termine antes de generar otra.",
  "error.invalidResponse": "El servidor devolvió una respuesta inesperada para el reporte.",
  "error.unexpected": "Ocurrió un error inesperado al leer el reporte.",
  "error.unsupported": "El servidor no expone esta operación.",
  "error.invalidPeriod":
    "El período elegido no es válido: usá fechas reales y una fecha desde que no sea posterior a la hasta."
} as const

/** Every key the reports screen can render, derived from the Spanish source. */
export type ReportsMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<ReportsMessageKey, string>> = {
  "table.title": "Generated report",
  "table.description":
    "Choose a type from the server catalogue and, if you want, narrow the period. Generating records the report on the server.",
  "action.generate": "Generate",
  "action.download": "Download CSV",
  "fields.type": "Report type",
  "fields.typePlaceholder": "Choose a type",
  "fields.typeUnavailable": "{type} · not available",
  "dates.from": "From",
  "dates.to": "To",
  "period.hint":
    "Leave the dates blank to use the server default period. A period is from/to inclusive.",
  "types.loading": "Loading report types…",
  "types.refreshing": "Refreshing report types…",
  "types.retry": "Retry report types",
  "types.empty": "The server did not offer any available report type.",
  "download.loading": "Downloading CSV…",
  "generate.loading": "Generating report…",
  "generate.errorNote":
    "The generation was not confirmed, so the outcome is unknown: if the server managed to record it, generating again would create a new record. Check the history before retrying. It is not retried automatically.",
  "generate.retry": "Retry generation",
  "report.period": "{title} · period returned by the server:",
  "report.caption": "Cells exactly as the server returned them, in document order",
  "report.noRows": "The report was generated with no rows.",
  "report.empty": "You have not generated a report for this type and period yet.",
  "history.title": "Generated report history",
  "history.description": "Reports recorded by the server, ordered by the server.",
  "history.refresh": "Refresh history",
  "history.loading": "Loading report history…",
  "history.refreshing": "Refreshing report history…",
  "history.stale": "The history may be out of date.",
  "history.retry": "Retry history",
  "history.empty": "No report has been generated on the server yet.",
  "history.caption": "Reports recorded by the server, ordered by the server",
  "history.columnType": "Type",
  "history.columnFormat": "Format",
  "history.columnParameters": "Parameters",
  "history.columnUser": "User",
  "history.columnGenerated": "Generated",
  "history.range": "Showing {start}–{end} of {total}",
  "history.noRows": "No records",
  "history.unverified": "Unverified history",
  "history.pagination": "Report history pagination",
  "download.noteUnknown":
    "The download outcome is unknown: the server may have recorded the report anyway. Check the history before downloading again. It is not retried automatically.",
  "download.noteRegistered":
    "The server already recorded the report in the history; the file download never started.",
  "download.conflict": "A download is already in progress. Wait for it before downloading again.",
  "download.validation":
    "The generated report no longer matches the chosen type and period. Generate it again before downloading it.",
  "download.unsupported": "The browser could not start the CSV download.",
  "download.invalidResponse": "The server returned a file that cannot be downloaded as CSV.",
  "download.unexpected": "The browser could not start the CSV download.",
  "toast.generated": 'Report "{title}" generated successfully.',
  "toast.downloadStarted": "Report download started.",
  "error.validation": "The chosen type or period is not valid. Check it and try again.",
  "error.unauthenticated": "Your session is not available. Sign in again to view the reports.",
  "error.forbidden":
    "You do not have permission to view or generate reports. The backend requires the REPORTE_LEER authority.",
  "error.network": "The server could not be reached. Try again when it is available.",
  "error.notFound": "The server did not find the requested resource.",
  "error.conflict": "A generation is already in progress. Wait for it before generating another.",
  "error.invalidResponse": "The server returned an unexpected response for the report.",
  "error.unexpected": "An unexpected error occurred while reading the report.",
  "error.unsupported": "The server does not expose this operation.",
  "error.invalidPeriod":
    "The chosen period is not valid: use real dates and a start date that is not after the end date."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<ReportsMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the reports screen in `locale`, with the `{title}`, `{type}` and `{start}`/`{end}`/
 * `{total}` placeholders of the authored copy resolved. An unsupported locale resolves to the
 * Spanish source, the same fallback the private scopes use when the loaded session carries no
 * verified language.
 */
export function reportsMessage(
  locale: AppLocale,
  key: ReportsMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
