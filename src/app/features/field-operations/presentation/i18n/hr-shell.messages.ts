import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T8/S1 — copy of the RRHH frame that is not a routed page: the section tabs and the four module
 * totals the shell keeps mounted across tabs.
 *
 * It is a flow-owned catalog instead of an entry in the shared `core/i18n` one: that catalog is
 * namespaced by owner and would otherwise grow with every feature. The runtime is the existing one
 * — `/admin` installs `LocaleScope` through `AdminShell`, so this frame and its tab navigation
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
  "navigation.label": "Secciones de RRHH",
  "navigation.staff": "Personal",
  "navigation.absences": "Ausencias",
  "metrics.label": "Resumen de RRHH",
  "metrics.staff": "Personal",
  "metrics.activeStaff": "Activos",
  "metrics.pendingAbsences": "Ausencias pendientes",
  "metrics.approvedAbsences": "Ausencias aprobadas",
  "metrics.serverTotal": "Del total del servidor",
  "metrics.loading": "Cargando estadísticas…",
  "metrics.unverified": "Estadísticas sin verificar",
  "metrics.refreshing": "Actualizando…",
  "metrics.stale": "Los totales pueden estar desactualizados.",
  "metrics.loadError": "No se pudo cargar el total de {label}.",
  "metrics.retry": "Reintentar {label}"
} as const

/** Every key the RRHH frame can render, derived from the Spanish source. */
export type HrShellMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<HrShellMessageKey, string>> = {
  "navigation.label": "HR sections",
  "navigation.staff": "Staff",
  "navigation.absences": "Absences",
  "metrics.label": "HR summary",
  "metrics.staff": "Staff",
  "metrics.activeStaff": "Active staff",
  "metrics.pendingAbsences": "Pending absences",
  "metrics.approvedAbsences": "Approved absences",
  "metrics.serverTotal": "Of the server total",
  "metrics.loading": "Loading statistics…",
  "metrics.unverified": "Unverified statistics",
  "metrics.refreshing": "Refreshing…",
  "metrics.stale": "The totals may be out of date.",
  "metrics.loadError": "The total for {label} could not be loaded.",
  "metrics.retry": "Retry {label}"
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<HrShellMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the RRHH frame in `locale`, with the `{label}` placeholder of the per-card error and
 * retry resolved. An unsupported locale resolves to the Spanish source, which is the same fallback
 * the private scopes use when the loaded session carries no verified language.
 */
export function hrShellMessage(
  locale: AppLocale,
  key: HrShellMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
