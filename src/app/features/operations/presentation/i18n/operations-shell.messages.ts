import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T7a/S1 — copy of the Operaciones frame that is not a routed page: the section tabs and the four
 * module KPIs the shell keeps mounted across tabs.
 *
 * It is a flow-owned catalog instead of an entry in the shared `core/i18n` one: that catalog is
 * namespaced by owner and would otherwise grow with every feature. The runtime is the existing one
 * — `/admin` installs `LocaleScope` through `AdminShell`, so the shell and its tab navigation
 * inherit that scope, read `language()` from it and re-render when the confirmed session language
 * changes. Nothing here installs or replaces a scope.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key. The server totals, their effective
 * metadata and every other backend value never travel through this file: they are printed
 * literally in every locale.
 */
const SOURCE_MESSAGES = {
  "navigation.label": "Secciones de operaciones",
  "navigation.requests": "Solicitudes",
  "navigation.orders": "Órdenes",
  "navigation.agenda": "Agenda",
  "metrics.label": "Resumen de Operaciones",
  "metrics.requestsPending": "Solicitudes por atender",
  "metrics.ordersToSchedule": "Órdenes por programar",
  "metrics.ordersScheduled": "Órdenes programadas",
  "metrics.ordersInProgress": "Órdenes en proceso",
  "metrics.serverTotal": "Del total del servidor",
  "metrics.loading": "Cargando estadísticas…",
  "metrics.unverified": "Estadísticas sin verificar",
  "metrics.refreshing": "Actualizando…",
  "metrics.stale": "Las estadísticas pueden estar desactualizadas.",
  "metrics.loadError": "No se pudo cargar el total de {label}.",
  "metrics.retry": "Reintentar {label}"
} as const

/** Every key the Operaciones frame can render, derived from the Spanish source. */
export type OperationsShellMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<OperationsShellMessageKey, string>> = {
  "navigation.label": "Operations sections",
  "navigation.requests": "Requests",
  "navigation.orders": "Orders",
  "navigation.agenda": "Agenda",
  "metrics.label": "Operations summary",
  "metrics.requestsPending": "Requests to handle",
  "metrics.ordersToSchedule": "Orders to schedule",
  "metrics.ordersScheduled": "Scheduled orders",
  "metrics.ordersInProgress": "Orders in progress",
  "metrics.serverTotal": "Of the server total",
  "metrics.loading": "Loading statistics…",
  "metrics.unverified": "Unverified statistics",
  "metrics.refreshing": "Refreshing…",
  "metrics.stale": "The statistics may be out of date.",
  "metrics.loadError": "The total for {label} could not be loaded.",
  "metrics.retry": "Retry {label}"
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<OperationsShellMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the Operaciones frame in `locale`, with the `{label}` placeholder of the per-card error
 * and retry resolved. An unsupported locale resolves to the Spanish source, which is the same
 * fallback the private scopes use when the loaded session carries no verified language.
 */
export function operationsShellMessage(
  locale: AppLocale,
  key: OperationsShellMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
