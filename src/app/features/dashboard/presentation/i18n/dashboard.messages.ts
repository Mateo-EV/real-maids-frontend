import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T8/S1 — copy of the P02 dashboard (M10/RF13/HU13/P12, M11/RF14/HU14).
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
 * Every server figure stays out of this file: counts, amounts, the compliance rate, the returned
 * window, order state codes and collaborator names are printed literally in every locale. The
 * `charts.dayPoint` message is the only interpolation, and `{date}`/`{count}` are supplied values.
 */
const SOURCE_MESSAGES = {
  "page.title": "Panel operativo",
  "page.description": "Resumen de servicios, órdenes y solicitudes.",
  "page.refresh": "Actualizar panel",
  "page.loading": "Cargando panel operativo…",
  "page.refreshing": "Actualizando panel…",
  "page.stale": "El panel puede estar desactualizado.",
  "page.retry": "Reintentar",
  "page.generated": "Datos generados el",
  "page.unverified": "Panel sin verificar.",
  "current.title": "Situación actual",
  "current.description": "Estado de la operación, independiente del filtro de fechas.",
  "period.title": "Actividad del período",
  "period.description":
    "Rango del período mostrado. Al entrar se completa con la ventana que devuelve el servidor.",
  "period.label": "Período mostrado:",
  "daily.title": "Servicios por día",
  "daily.description": "Servicios registrados en el período mostrado.",
  "daily.empty": "No se reportaron servicios por día para este período.",
  "daily.chartLabel": "Servicios por día en el período devuelto",
  "states.title": "Órdenes por estado",
  "states.description": "Distribución de las órdenes reportadas.",
  "states.empty": "No se reportaron órdenes por estado.",
  "states.chartLabel": "Órdenes por estado",
  "load.title": "Carga de colaboradores",
  "load.description": "Servicios y horas en los próximos 7 días.",
  "load.empty": "No se reportó carga de colaboradores para los próximos 7 días.",
  "load.chartLabel": "Carga de colaboradores en los próximos 7 días",
  "dates.from": "Desde",
  "dates.to": "Hasta",
  "metrics.servicesToday": "Servicios hoy",
  "metrics.servicesTodayDetail": "Agenda del día",
  "metrics.servicesNext7": "Servicios próximos 7 días",
  "metrics.servicesNext7Detail": "Ventana de siete días",
  "metrics.unscheduled": "Órdenes sin programar",
  "metrics.unscheduledDetail": "Todavía sin turno",
  "metrics.requestsPending": "Solicitudes por atender",
  "metrics.requestsPendingDetail": "Registradas",
  "metrics.openSupport": "Atenciones abiertas",
  "metrics.openSupportDetail": "Soporte al cliente",
  "metrics.requestsRegistered": "Solicitudes registradas",
  "metrics.ordersCreated": "Órdenes creadas",
  "metrics.ordersCompleted": "Órdenes completadas",
  "metrics.ordersCancelled": "Órdenes canceladas",
  "metrics.complianceRate": "Tasa de cumplimiento",
  "metrics.noClosures": "No hubo cierres en el período",
  "metrics.completedAmount": "Monto completado",
  "metrics.complaints": "Quejas",
  "charts.dayPoint": "{date}: {count} servicios",
  "error.validation": "La ventana de fechas no es válida. Revisá las fechas y volvé a intentar.",
  "error.unauthenticated":
    "Tu sesión no está disponible. Iniciá sesión de nuevo para ver el panel.",
  "error.forbidden":
    "No tenés permiso para ver el panel operativo. El backend exige la autoridad DASHBOARD_LEER.",
  "error.unavailable": "No se pudo contactar al servidor. Volvé a intentar cuando esté disponible.",
  "error.invalidResponse": "El servidor devolvió una respuesta inesperada para el panel.",
  "error.unexpected": "Ocurrió un error inesperado al leer el panel.",
  "error.invalidWindow":
    "La ventana elegida no es válida: usá fechas reales y una fecha desde que no sea posterior a la hasta."
} as const

/** Every key the dashboard can render, derived from the Spanish source. */
export type DashboardMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<DashboardMessageKey, string>> = {
  "page.title": "Operational dashboard",
  "page.description": "Summary of services, orders and requests.",
  "page.refresh": "Refresh dashboard",
  "page.loading": "Loading operational dashboard…",
  "page.refreshing": "Refreshing dashboard…",
  "page.stale": "The dashboard may be out of date.",
  "page.retry": "Retry",
  "page.generated": "Data generated on",
  "page.unverified": "Unverified dashboard.",
  "current.title": "Current status",
  "current.description": "Operational state, independent of the date filter.",
  "period.title": "Activity for the period",
  "period.description":
    "Range of the displayed period. On entry it is filled with the window the server returns.",
  "period.label": "Displayed period:",
  "daily.title": "Services per day",
  "daily.description": "Services registered in the displayed period.",
  "daily.empty": "No services per day were reported for this period.",
  "daily.chartLabel": "Services per day in the returned period",
  "states.title": "Orders by status",
  "states.description": "Distribution of the reported orders.",
  "states.empty": "No orders by status were reported.",
  "states.chartLabel": "Orders by status",
  "load.title": "Team workload",
  "load.description": "Services and hours over the next 7 days.",
  "load.empty": "No team workload was reported for the next 7 days.",
  "load.chartLabel": "Team workload over the next 7 days",
  "dates.from": "From",
  "dates.to": "To",
  "metrics.servicesToday": "Services today",
  "metrics.servicesTodayDetail": "Today's schedule",
  "metrics.servicesNext7": "Services next 7 days",
  "metrics.servicesNext7Detail": "Seven-day window",
  "metrics.unscheduled": "Unscheduled orders",
  "metrics.unscheduledDetail": "No time slot yet",
  "metrics.requestsPending": "Requests to handle",
  "metrics.requestsPendingDetail": "Registered",
  "metrics.openSupport": "Open support cases",
  "metrics.openSupportDetail": "Customer support",
  "metrics.requestsRegistered": "Requests registered",
  "metrics.ordersCreated": "Orders created",
  "metrics.ordersCompleted": "Orders completed",
  "metrics.ordersCancelled": "Orders cancelled",
  "metrics.complianceRate": "Compliance rate",
  "metrics.noClosures": "No closures in the period",
  "metrics.completedAmount": "Completed amount",
  "metrics.complaints": "Complaints",
  "charts.dayPoint": "{date}: {count} services",
  "error.validation": "The date window is not valid. Check the dates and try again.",
  "error.unauthenticated": "Your session is not available. Sign in again to view the dashboard.",
  "error.forbidden":
    "You do not have permission to view the operational dashboard. The backend requires the DASHBOARD_LEER authority.",
  "error.unavailable": "The server could not be reached. Try again when it is available.",
  "error.invalidResponse": "The server returned an unexpected response for the dashboard.",
  "error.unexpected": "An unexpected error occurred while reading the dashboard.",
  "error.invalidWindow":
    "The chosen window is not valid: use real dates and a start date that is not after the end date."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<DashboardMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the dashboard in `locale`, with the `{date}`/`{count}` placeholders of the per-day
 * accessible text resolved. An unsupported locale resolves to the Spanish source, the same fallback
 * the private scopes use when the loaded session carries no verified language.
 */
export function dashboardMessage(
  locale: AppLocale,
  key: DashboardMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
