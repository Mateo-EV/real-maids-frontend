import { AppLocale, DEFAULT_LOCALE } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T7d/S1 — copy of the agenda consumer (`/admin/operations/agenda`) and of its own board.
 *
 * It is a flow-owned catalog instead of an entry in `core/i18n/messages.ts`: the shared catalog
 * does not grow per feature, and these keys belong to the agenda pages only. The runtime is the
 * existing one — `/admin` installs `LocaleScope` through `AdminShell`, so the page and the board
 * inherit that scope, read `language()` from it and re-render when the confirmed session language
 * changes. Nothing here installs or replaces a scope.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key.
 *
 * What the backend supplies never travels through this file: the literal civil date, the literal
 * clock texts (`horaInicio`/`horaFin`), the order code and id, the supplied status code, the
 * customer/property/service names, the assigned staff names/roles/phones and the page metadata are
 * printed exactly as returned in every locale. So are the derived geometry (window dates, hour
 * axis, lanes) and the reference-date rules.
 */
const SOURCE_MESSAGES = {
  "page.title": "Agenda",
  "page.description":
    "Se abre en la semana actual. La fecha de referencia mueve día, semana o mes; los filtros se aplican solos y el calendario no cambia la programación.",
  // T3/S2 — the weekly window of both private portals (customer and field staff).
  "own.title": "Mi agenda",
  "own.description":
    "Se abre en la semana actual, de lunes a domingo. La fecha de referencia mueve la semana y el calendario solo muestra tus servicios.",
  "own.weekHint": "Semana de lunes a domingo que contiene la fecha de referencia.",
  "own.rangeRequired": "Elige una fecha de referencia para consultar tu agenda.",
  "own.empty": "No hay servicios programados en esta semana.",
  "own.forbidden": "No tienes permiso para ver esta agenda.",
  "view.label": "Vista",
  "view.day": "Día",
  "view.week": "Semana",
  "view.month": "Mes",
  "date.label": "Fecha de referencia",
  "staff.label": "Personal asignado",
  "staff.all": "Todo el personal",
  "staff.empty": "Sin personal para esta búsqueda.",
  "staff.searchPlaceholder": "Buscar personal…",
  "staff.loadError": "No se pudo cargar el personal.",
  "staff.retained": "{label} · no disponible en esta página",
  "range.required":
    "Elige una fecha de referencia para consultar la agenda. El alcance real del personal lo determina el servidor.",
  "agenda.loading": "Cargando agenda…",
  "agenda.refreshing": "Actualizando agenda…",
  "agenda.errorTitle": "No se pudo consultar la agenda.",
  "agenda.stale": "Los datos pueden estar desactualizados.",
  "agenda.retryHint": "Reintenta la lectura.",
  "agenda.retry": "Reintentar",
  "agenda.section": "Programación consultada",
  "agenda.outOfRangeOne": "1 turno devuelto está fuera del rango solicitado y no se dibuja.",
  "agenda.outOfRangeMany":
    "{count} turnos devueltos están fuera del rango solicitado y no se dibujan.",
  "board.unplacedNote": "Turnos devueltos sin horario utilizable en esta vista.",
  "board.blockedAllDay": "Ausencia aprobada todo el día",
  "weekday.mon": "lun",
  "weekday.tue": "mar",
  "weekday.wed": "mié",
  "weekday.thu": "jue",
  "weekday.fri": "vie",
  "weekday.sat": "sáb",
  "weekday.sun": "dom",
  "entry.notRecorded": "No registrado",
  "entry.unassigned": "Sin personal asignado",
  "entry.orderId": "Orden ID",
  "label.status": "Estado",
  "label.customer": "Cliente",
  "label.property": "Propiedad",
  "label.service": "Servicio",
  "label.staff": "Personal",
  "label.staffId": "ID"
} as const

/** Every key the agenda page, its board and its label helpers can render. */
export type OperationsAgendaMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<OperationsAgendaMessageKey, string>> = {
  "page.title": "Schedule",
  "page.description":
    "Opens on the current week. The reference date moves the day, week or month; the filters apply on their own and the calendar never changes the schedule.",
  "own.title": "My schedule",
  "own.description":
    "Opens on the current week, Monday to Sunday. The reference date moves the week and the calendar only shows your services.",
  "own.weekHint": "The Monday-to-Sunday week that contains the reference date.",
  "own.rangeRequired": "Choose a reference date to query your schedule.",
  "own.empty": "No services are scheduled in this week.",
  "own.forbidden": "You do not have permission to see this schedule.",
  "view.label": "View",
  "view.day": "Day",
  "view.week": "Week",
  "view.month": "Month",
  "date.label": "Reference date",
  "staff.label": "Assigned staff",
  "staff.all": "All staff",
  "staff.empty": "No staff in this search.",
  "staff.searchPlaceholder": "Search staff…",
  "staff.loadError": "Staff could not be loaded.",
  "staff.retained": "{label} · not available on this page",
  "range.required":
    "Choose a reference date to query the schedule. The real scope of the staff is determined by the server.",
  "agenda.loading": "Loading schedule…",
  "agenda.refreshing": "Refreshing schedule…",
  "agenda.errorTitle": "The schedule could not be queried.",
  "agenda.stale": "The data may be out of date.",
  "agenda.retryHint": "Retry the read.",
  "agenda.retry": "Retry",
  "agenda.section": "Queried schedule",
  "agenda.outOfRangeOne": "1 returned shift is outside the requested range and is not drawn.",
  "agenda.outOfRangeMany":
    "{count} returned shifts are outside the requested range and are not drawn.",
  "board.unplacedNote": "Shifts returned without a usable time in this view.",
  "board.blockedAllDay": "Approved all-day absence",
  "weekday.mon": "Mon",
  "weekday.tue": "Tue",
  "weekday.wed": "Wed",
  "weekday.thu": "Thu",
  "weekday.fri": "Fri",
  "weekday.sat": "Sat",
  "weekday.sun": "Sun",
  "entry.notRecorded": "Not recorded",
  "entry.unassigned": "No staff assigned",
  "entry.orderId": "Order ID",
  "label.status": "Status",
  "label.customer": "Customer",
  "label.property": "Property",
  "label.service": "Service",
  "label.staff": "Staff",
  "label.staffId": "ID"
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<OperationsAgendaMessageKey, string>>>> =
  {
    es: SOURCE_MESSAGES,
    en: ENGLISH_MESSAGES
  }

/** Monday-first short weekday keys, shared by the board strip and the label helpers. */
export const AGENDA_WEEKDAY_KEYS = [
  "weekday.mon",
  "weekday.tue",
  "weekday.wed",
  "weekday.thu",
  "weekday.fri",
  "weekday.sat",
  "weekday.sun"
] as const satisfies readonly OperationsAgendaMessageKey[]

/**
 * Resolves one authored string, or one label helper, in `locale`. It is the same signature for the
 * catalog lookup and for the translator the board and the label helpers receive, so a consumer
 * never composes its own dictionary.
 */
export type AgendaText = (key: OperationsAgendaMessageKey, params?: MessageParams) => string

/**
 * Copy of the agenda page and board in `locale`, with the documented placeholders resolved. An
 * unsupported locale resolves to the Spanish source, which is the same fallback the private scopes
 * use when the loaded session carries no verified language.
 */
export function operationsAgendaMessage(
  locale: AppLocale,
  key: OperationsAgendaMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/**
 * Spanish translator for callers that provide none: the pure label helpers keep their previous
 * output outside a locale scope (SSR, a component rendered on the root scope, an existing test).
 */
export function spanishAgendaText(): AgendaText {
  return (key, params) => operationsAgendaMessage(DEFAULT_LOCALE, key, params)
}
