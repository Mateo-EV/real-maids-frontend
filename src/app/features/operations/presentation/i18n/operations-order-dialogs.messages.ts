import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import type { OperationsErrorCode, OrderAgendaRefusal } from "../../domain/errors/operations.error"

/**
 * T7d/S1 — authored copy of the two order write dialogs the order detail opens: the manual
 * scheduling dialog and the full-team replacement dialog.
 *
 * It is a flow-owned catalog instead of an entry in the shared `core/i18n` one: that catalog is
 * namespaced by owner and would otherwise grow with every feature, while this copy is resolved only
 * by these two consumers. The runtime is the existing one — `/admin` installs `LocaleScope` through
 * `AdminShell`, so the order detail reads `language()` from it. The dialogs themselves are created by
 * the root `HlmDialogService`, whose injector is the root one, so they cannot reach that scope:
 * their consumer hands its reactive locale over through `ServiceOrderWriteDialogContext.locale`, and
 * a consumer that hands nothing keeps the previous behaviour (the root scope reports no verified
 * session and therefore resolves the Spanish source).
 *
 * Content the backend supplies never travels through this file: the order id/code/customer name, the
 * supplied schedule date and clock text, the assigned staff names/ids and their supplied previous
 * role, the rescheduling reason names, the page totals/offsets and the role codes `RESPONSABLE` /
 * `APOYO` are printed literally in every locale. The access instructions and door code of the
 * property never reach either dialog.
 *
 * Failure copy is project copy, not backend text: `operationsOrderWriteErrorKey` maps the typed
 * `OperationsErrorCode` exhaustively, so a new documented code cannot ship without authored copy in
 * both locales and no server message is ever printed. The documented agenda refusals
 * (`errores.agenda`, T2/S7) are the one addition: the stable marker resolves to its own actionable
 * sentence, and every unknown, mismatched or absent marker keeps the code's original copy.
 */
const SOURCE_MESSAGES = {
  "common.orderContext": "Orden {id} · {code} · {customer}",
  "common.cancel": "Cancelar",
  "common.saving": "Guardando…",
  "schedule.title": "Programar orden",
  "schedule.help":
    "Usa la fecha y las horas civiles del servicio. El servidor valida el estado, el motivo requerido y la disponibilidad; no se garantiza una reserva.",
  "schedule.errorTitle": "No se confirmó la programación",
  "schedule.legend": "Programación manual",
  "schedule.dateLabel": "Fecha (AAAA-MM-DD)",
  "schedule.startLabel": "Hora de inicio",
  "schedule.startHelp":
    "Selecciona una hora civil. El navegador puede normalizar el valor mostrado.",
  "schedule.endLabel": "Hora de fin (opcional)",
  "schedule.reasonLabel": "Motivo activo (opcional; el servidor decide si es necesario)",
  "schedule.reasonNone": "Sin seleccionar",
  "schedule.reasonMissing": "Motivo no disponible",
  "schedule.reasonsLoading": "Cargando motivos…",
  "schedule.reasonsRetry": "Reintentar motivos",
  "schedule.reasonsEmpty": "No se devolvieron motivos activos.",
  "schedule.reasonsError": "No se pudieron consultar los motivos activos.",
  "schedule.reasonInvalid":
    "Selecciona un motivo activo verificado o deja el campo sin seleccionar.",
  "schedule.submit": "Confirmar programación",
  "schedule.submitBusy": "Guardando programación",
  "schedule.validationDate": "Escribe una fecha real AAAA-MM-DD.",
  "schedule.validationStart": "Escribe una hora HH:mm, con segundos opcionales.",
  "schedule.validationEnd": "Revisa la hora de fin.",
  "team.title": "Reemplazar equipo",
  "team.warning":
    "Se reemplazará TODO el equipo actual. Las personas omitidas se retirarán. El servidor valida disponibilidad y estado.",
  "team.originalSummary": "Equipo original capturado ({count})",
  "team.staffId": "Personal ID",
  "team.originalEmpty": "Sin asignaciones recibidas.",
  "team.errorTitle": "No se confirmó el reemplazo",
  "team.legend": "Equipo que reemplazará al actual",
  "team.help":
    "Máximo 20 personas únicas. Si hay personas, exactamente una debe ser RESPONSABLE; las demás APOYO. Los roles originales no reconocidos requieren una elección explícita.",
  "team.receivedRole": "Rol recibido: {role}",
  "team.roleLabel": "Rol de {name}",
  "team.roleNone": "Elige un rol",
  "team.remove": "Retirar",
  "team.removeLabel": "Retirar a {name}",
  "team.emptyTeam": "Sin integrantes: confirmar eliminará TODAS las asignaciones de la orden.",
  "team.searchLabel": "Buscar personal por nombre o documento",
  "team.searchPlaceholder": "Buscar nombre o documento…",
  "team.searchInputPlaceholder": "Escribí un nombre o documento…",
  "team.searchFallback": "Buscar personal activo",
  "team.searchEmpty": "Sin resultados en esta página.",
  "team.loading": "Cargando personal…",
  "team.refreshing": "Actualizando personal…",
  "team.staffReadFailed": "No se pudo consultar el personal.",
  "team.staffReadStale":
    "No se pudo consultar el personal. Los datos anteriores pueden estar desactualizados.",
  "team.staffRetry": "Reintentar personal",
  "team.add": "Agregar al borrador",
  "team.pageSummary": "{total} resultados · {offset} de {total} · tamaño {limit}",
  "team.pageEmpty": "No se devolvió personal en esta página.",
  "team.previousPage": "Personal anterior",
  "team.nextPage": "Personal siguiente",
  "team.confirmReplace": "Confirmo el reemplazo completo por las personas y roles mostrados.",
  "team.confirmEmpty": "Confirmo eliminar TODAS las asignaciones de esta orden.",
  "team.confirmHelp":
    "Revisa el equipo completo antes de confirmar. Cancelar después del envío no garantiza revertir cambios.",
  "team.submit": "Confirmar reemplazo completo",
  "team.submitBusy": "Reemplazando equipo",
  "team.revalidate": "Revalida el personal agregado antes de confirmar. Se conservó el borrador.",
  "team.validationTeam":
    "Máximo 20 personas únicas; elige exactamente un RESPONSABLE y APOYO para los demás.",
  "team.validationConfirm": "Confirma el reemplazo completo del equipo.",
  "error.forbidden": "No tienes permiso para realizar este cambio.",
  "error.notFound": "La orden ya no está disponible. Cierra y vuelve a consultarla.",
  "error.invalidData": "Revisa los datos y el estado actual de la orden.",
  "error.conflict": "La orden o la disponibilidad cambió. Consulta su estado antes de reintentar.",
  "error.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "error.unconfirmed":
    "No se pudo confirmar el cambio. Consulta el estado antes de reintentar; la operación pudo haberse procesado.",
  "error.agendaAvailability":
    "El horario elegido queda fuera del horario laboral de parte del equipo. Elige otro horario o cambia a esa persona antes de confirmar.",
  "error.agendaOverlap":
    "Alguien del equipo ya tiene otro servicio activo en ese horario. Elige otro horario o cambia a esa persona antes de confirmar.",
  "error.agendaAbsence":
    "Alguien del equipo tiene una ausencia aprobada en esa fecha. Reasigna el servicio a otra persona o programa otra fecha."
} as const

/** Every key these two dialogs can render, derived from the Spanish source. */
export type OperationsOrderDialogsMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<OperationsOrderDialogsMessageKey, string>> = {
  "common.orderContext": "Order {id} · {code} · {customer}",
  "common.cancel": "Cancel",
  "common.saving": "Saving…",
  "schedule.title": "Schedule order",
  "schedule.help":
    "Use the service's civil date and times. The server validates the state, the required reason and availability; a reservation is not guaranteed.",
  "schedule.errorTitle": "The schedule was not confirmed",
  "schedule.legend": "Manual scheduling",
  "schedule.dateLabel": "Date (YYYY-MM-DD)",
  "schedule.startLabel": "Start time",
  "schedule.startHelp": "Select a civil time. The browser may normalize the displayed value.",
  "schedule.endLabel": "End time (optional)",
  "schedule.reasonLabel": "Active reason (optional; the server decides whether it is required)",
  "schedule.reasonNone": "Not selected",
  "schedule.reasonMissing": "Reason not available",
  "schedule.reasonsLoading": "Loading reasons…",
  "schedule.reasonsRetry": "Retry reasons",
  "schedule.reasonsEmpty": "No active reasons were returned.",
  "schedule.reasonsError": "The active reasons could not be loaded.",
  "schedule.reasonInvalid": "Select a verified active reason or leave the field unselected.",
  "schedule.submit": "Confirm schedule",
  "schedule.submitBusy": "Saving schedule",
  "schedule.validationDate": "Enter a real date YYYY-MM-DD.",
  "schedule.validationStart": "Enter a time HH:mm, with optional seconds.",
  "schedule.validationEnd": "Check the end time.",
  "team.title": "Replace team",
  "team.warning":
    "The WHOLE current team will be replaced. Omitted people will be removed. The server validates availability and state.",
  "team.originalSummary": "Captured original team ({count})",
  "team.staffId": "Staff ID",
  "team.originalEmpty": "No assignments were supplied.",
  "team.errorTitle": "The replacement was not confirmed",
  "team.legend": "Team that will replace the current one",
  "team.help":
    "Up to 20 unique people. If there are people, exactly one must be RESPONSABLE; the rest APOYO. Unrecognized original roles require an explicit choice.",
  "team.receivedRole": "Supplied role: {role}",
  "team.roleLabel": "Role for {name}",
  "team.roleNone": "Choose a role",
  "team.remove": "Remove",
  "team.removeLabel": "Remove {name}",
  "team.emptyTeam": "No members: confirming will remove ALL assignments from the order.",
  "team.searchLabel": "Search staff by name or document",
  "team.searchPlaceholder": "Search name or document…",
  "team.searchInputPlaceholder": "Type a name or document…",
  "team.searchFallback": "Search active staff",
  "team.searchEmpty": "No results on this page.",
  "team.loading": "Loading staff…",
  "team.refreshing": "Refreshing staff…",
  "team.staffReadFailed": "The staff could not be loaded.",
  "team.staffReadStale": "The staff could not be loaded. Previous data may be out of date.",
  "team.staffRetry": "Retry staff",
  "team.add": "Add to draft",
  "team.pageSummary": "{total} results · {offset} of {total} · size {limit}",
  "team.pageEmpty": "No staff were returned on this page.",
  "team.previousPage": "Previous staff",
  "team.nextPage": "Next staff",
  "team.confirmReplace": "I confirm the full replacement with the people and roles shown.",
  "team.confirmEmpty": "I confirm deleting ALL assignments of this order.",
  "team.confirmHelp":
    "Review the whole team before confirming. Cancelling after sending does not guarantee reverting changes.",
  "team.submit": "Confirm full replacement",
  "team.submitBusy": "Replacing team",
  "team.revalidate": "Revalidate the added staff before confirming. Your draft was kept.",
  "team.validationTeam":
    "Up to 20 unique people; choose exactly one RESPONSABLE and APOYO for the rest.",
  "team.validationConfirm": "Confirm the full replacement of the team.",
  "error.forbidden": "You do not have permission to make this change.",
  "error.notFound": "The order is no longer available. Close and consult it again.",
  "error.invalidData": "Check the data and the current state of the order.",
  "error.conflict": "The order or availability changed. Check its state before retrying.",
  "error.session": "Your session is not available. Sign in again.",
  "error.unconfirmed":
    "The change could not be confirmed. Check the state before retrying; the operation may have been processed.",
  "error.agendaAvailability":
    "The chosen schedule falls outside part of the team's working hours. Pick another time or change that person before confirming.",
  "error.agendaOverlap":
    "Someone on the team already has another active service at that time. Pick another time or change that person before confirming.",
  "error.agendaAbsence":
    "Someone on the team has an approved absence on that date. Reassign the service to someone else or schedule another date."
}

/**
 * Copy key of every typed write failure. Exhaustive over `OperationsErrorCode`, so a new documented
 * code cannot be rendered without authored copy in both locales, and every code the dialogs cannot
 * classify keeps the unchanged retry-safe sentence.
 */
const WRITE_ERROR_KEYS: Readonly<Record<OperationsErrorCode, OperationsOrderDialogsMessageKey>> = {
  NOT_FOUND: "error.notFound",
  FORBIDDEN: "error.forbidden",
  CONFLICT: "error.conflict",
  INVALID_DATA: "error.invalidData",
  UNAVAILABLE: "error.unconfirmed",
  UNKNOWN: "error.unconfirmed",
  UNCONFIGURED: "error.unconfirmed",
  UNAUTHENTICATED: "error.session",
  INVALID_RESPONSE: "error.unconfirmed",
  UNSUPPORTED: "error.unconfirmed"
}

/**
 * Copy key of each documented agenda refusal marker (`errores.agenda`). Exhaustive over the closed
 * `OrderAgendaRefusal` set, so a newly documented marker cannot render without authored copy in both
 * locales.
 */
const AGENDA_REFUSAL_KEYS: Readonly<Record<OrderAgendaRefusal, OperationsOrderDialogsMessageKey>> =
  {
    FUERA_DE_DISPONIBILIDAD: "error.agendaAvailability",
    CHOQUE_DE_HORARIO: "error.agendaOverlap",
    AUSENCIA_APROBADA: "error.agendaAbsence"
  }

/** The write codes a documented agenda refusal can carry (`400 INVALID_DATA`, `409 CONFLICT`). */
const AGENDA_REFUSAL_CODES: readonly OperationsErrorCode[] = ["INVALID_DATA", "CONFLICT"]

/**
 * Copy key for a typed write failure; the message is resolved where it is rendered.
 *
 * `agendaRefusal` is the stable marker of the refusal, when the write published one (T2/S7): a
 * scheduling or team-assignment refusal then shows its own actionable sentence, reusable verbatim by
 * any later consumer of the same two writes. A marker that is absent, unknown at runtime or paired
 * with a code its refusals never use falls back to the unchanged code mapping, so nothing invents a
 * reason the server did not state.
 */
export function operationsOrderWriteErrorKey(
  code: OperationsErrorCode,
  agendaRefusal: OrderAgendaRefusal | null = null
): OperationsOrderDialogsMessageKey {
  const marked =
    agendaRefusal !== null &&
    AGENDA_REFUSAL_CODES.includes(code) &&
    Object.hasOwn(AGENDA_REFUSAL_KEYS, agendaRefusal)
      ? AGENDA_REFUSAL_KEYS[agendaRefusal]
      : null
  return marked ?? WRITE_ERROR_KEYS[code] ?? "error.unconfirmed"
}

const CATALOGS: Readonly<
  Record<AppLocale, Readonly<Record<OperationsOrderDialogsMessageKey, string>>>
> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the two order write dialogs in `locale`, with the authored placeholders resolved. An
 * unsupported locale resolves to the Spanish source, the same fallback the private scopes use when
 * the loaded session carries no verified language.
 */
export function operationsOrderDialogsMessage(
  locale: AppLocale,
  key: OperationsOrderDialogsMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
