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
  "assign.titleFirst": "Asignar equipo",
  "assign.titleChange": "Cambiar equipo",
  "assign.description":
    "Revisa el horario y los servicios de cada candidato antes de elegir. El servidor decide disponibilidad, conflictos, estado y permisos.",
  "assign.back": "Volver a la orden",
  "assign.loading": "Cargando la orden…",
  "assign.readFailed": "No se pudo consultar la orden.",
  "assign.retry": "Reintentar lectura",
  "assign.invalidOrder": "El identificador de la orden no es válido.",
  "assign.programFirstTitle": "Programa antes de asignar",
  "assign.programFirstBody":
    "Esta orden no tiene una programación vigente. La disponibilidad se mide contra el horario programado, así que primero programa el servicio.",
  "assign.programFirstAction": "Programar la orden",
  "assign.scheduleHeading": "Programación vigente",
  "assign.scheduleValue": "{date} · {start} → {end}",
  "assign.notRecorded": "No registrado",
  "assign.draftHeading": "Equipo propuesto",
  "assign.draftHelp":
    "Máximo 20 personas únicas. Si hay personas, exactamente una debe ser RESPONSABLE; las demás APOYO. El servidor reemplaza el equipo completo.",
  "assign.originalSummary": "Equipo actual ({count})",
  "assign.originalEmpty": "La orden no tiene equipo asignado.",
  "assign.searchLabel": "Buscar personal activo por nombre o documento",
  "assign.searchPlaceholder": "Buscar personal…",
  "assign.searchEmpty": "Sin personal en esta página.",
  "assign.add": "Agregar al equipo",
  "assign.addLabel": "Agregar a {name} al equipo propuesto",
  "assign.staffLoading": "Cargando personal…",
  "assign.staffReadFailed": "No se pudo consultar el personal.",
  "assign.staffRetry": "Reintentar personal",
  "assign.focus": "Ver calendario",
  "assign.focusLabel": "Ver el calendario de {name}",
  "assign.focusHint":
    "Elige un integrante para revisar su horario laboral y sus servicios del día programado.",
  "assign.calendarHeading": "Calendario del candidato",
  "assign.hoursHeading": "Horario laboral del día programado",
  "assign.hoursRange": "{start} → {end}",
  "assign.hoursEmpty":
    "El registro de esta persona no declara horario semanal: no significa disponibilidad ilimitada.",
  "assign.weeklyHeading": "Horario semanal registrado",
  "assign.servicesHeading": "Servicios ya asignados ese día",
  "assign.servicesEmpty":
    "La agenda no devolvió servicios asignados ese día. Un hueco no significa que el horario esté libre.",
  "assign.calendarNotice":
    "El calendario es informativo: no reserva ni autoriza. El servidor valida la disponibilidad final.",
  "assign.calendarLoadFailed": "No se pudo consultar la agenda del candidato.",
  "assign.calendarRetry": "Reintentar agenda",
  "assign.hoursLoadFailed": "No se pudo consultar el horario registrado.",
  "assign.hoursRetry": "Reintentar horario",
  "assign.absenceHeading": "Ausencias aprobadas del equipo en la fecha",
  "assign.absenceChecking": "Verificando ausencias del equipo…",
  "assign.absenceBlocked":
    "Uno o más integrantes tienen una ausencia aprobada en la fecha programada.",
  "assign.absenceClear": "Ningún integrante tiene una ausencia aprobada en la fecha programada.",
  "assign.absenceUnverified":
    "Todavía no se verificó la ausencia del equipo para este horario y este equipo.",
  "assign.absenceFailed": "No se pudo verificar la ausencia del equipo.",
  "assign.absenceRetry": "Reintentar verificación",
  "assign.absenceStale":
    "La verificación no corresponde al horario o al equipo actual. Vuelve a verificarla.",
  "assign.blockedMember": "{name} · ausencia aprobada",
  "assign.blockedSave":
    "Retira a los integrantes con ausencia aprobada o cambia la programación antes de guardar.",
  "assign.probeRequired":
    "Verifica la ausencia del equipo para el horario y el equipo actuales antes de guardar.",
  "assign.diffHeading": "Diferencia al confirmar",
  "assign.diffAdded": "Se agrega: {names}",
  "assign.diffRemoved": "Se retira: {names}",
  "assign.diffRole": "Cambia de rol: {names}",
  "assign.diffSame":
    "Sin diferencias frente al equipo actual. El servidor reemplaza el equipo completo de todos modos.",
  "assign.confirmFirst": "Confirmo asignar este equipo a la orden.",
  "assign.confirmChange": "Confirmo reemplazar el equipo completo de la orden.",
  "assign.confirmEmpty": "Confirmo eliminar TODAS las asignaciones de esta orden.",
  "assign.confirmHelp":
    "Revisa la diferencia antes de confirmar. Cancelar después del envío no revierte un cambio confirmado.",
  "assign.validationConfirm": "Confirma la acción indicada para este equipo.",
  "assign.submitFirst": "Asignar equipo",
  "assign.submitChange": "Guardar cambio de equipo",
  "assign.submitBusy": "Guardando equipo",
  "assign.errorTitle": "No se confirmó el equipo",
  "assign.probeRequiredTitle": "Falta verificar la ausencia del equipo",
  "assign.absenceStaleTitle": "La ausencia verificada ya no corresponde",
  "assign.blockedSaveTitle": "El equipo tiene una ausencia aprobada",
  "assign.toastFirst": "Equipo asignado.",
  "assign.toastChange": "Cambio de equipo confirmado.",
  // S1/S7 — the heading of a refused write names the detected reason; the body keeps the
  // actionable sentence, so a reason is never left to a single generic title.
  "errorTitle.forbidden": "No tienes permiso para este cambio",
  "errorTitle.notFound": "El servicio ya no está disponible",
  "errorTitle.conflict": "El estado del servicio no acepta este cambio",
  "errorTitle.invalidData": "El servidor rechazó los datos enviados",
  "errorTitle.session": "La sesión no está disponible",
  "errorTitle.unconfirmed": "No se pudo confirmar la operación",
  "errorTitle.agendaAvailability": "El horario queda fuera del horario laboral del equipo",
  "errorTitle.agendaOverlap": "El equipo ya tiene otro servicio en ese horario",
  "errorTitle.agendaAbsence": "Hay una ausencia aprobada en la fecha programada",
  "error.invalidDataUnmarked":
    "El servidor rechazó estos datos sin indicar el motivo. Revisa el horario, la disponibilidad del equipo y el estado del servicio, y vuelve a intentarlo.",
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
  "assign.titleFirst": "Assign team",
  "assign.titleChange": "Change team",
  "assign.description":
    "Review each candidate's working hours and services before choosing. The server decides availability, conflicts, state and permissions.",
  "assign.back": "Back to the order",
  "assign.loading": "Loading the order…",
  "assign.readFailed": "The order could not be queried.",
  "assign.retry": "Retry read",
  "assign.invalidOrder": "The order identifier is not valid.",
  "assign.programFirstTitle": "Schedule before assigning",
  "assign.programFirstBody":
    "This order has no current schedule. Availability is measured against the scheduled slot, so schedule the service first.",
  "assign.programFirstAction": "Schedule the order",
  "assign.scheduleHeading": "Current schedule",
  "assign.scheduleValue": "{date} · {start} → {end}",
  "assign.notRecorded": "Not recorded",
  "assign.draftHeading": "Proposed team",
  "assign.draftHelp":
    "Up to 20 unique people. If there are people, exactly one must be RESPONSABLE; the rest APOYO. The server replaces the whole team.",
  "assign.originalSummary": "Current team ({count})",
  "assign.originalEmpty": "The order has no assigned team.",
  "assign.searchLabel": "Search active staff by name or document",
  "assign.searchPlaceholder": "Search staff…",
  "assign.searchEmpty": "No staff on this page.",
  "assign.add": "Add to team",
  "assign.addLabel": "Add {name} to the proposed team",
  "assign.staffLoading": "Loading staff…",
  "assign.staffReadFailed": "The staff could not be loaded.",
  "assign.staffRetry": "Retry staff",
  "assign.focus": "View calendar",
  "assign.focusLabel": "View {name}'s calendar",
  "assign.focusHint":
    "Choose a member to review their working hours and services on the scheduled day.",
  "assign.calendarHeading": "Candidate calendar",
  "assign.hoursHeading": "Working hours on the scheduled day",
  "assign.hoursRange": "{start} → {end}",
  "assign.hoursEmpty":
    "This record declares no weekly hours: that does not mean unlimited availability.",
  "assign.weeklyHeading": "Recorded weekly hours",
  "assign.servicesHeading": "Services already assigned that day",
  "assign.servicesEmpty":
    "The schedule returned no assigned services that day. A gap does not mean the slot is free.",
  "assign.calendarNotice":
    "The calendar is informative: it neither reserves nor authorises. The server validates the final availability.",
  "assign.calendarLoadFailed": "The candidate's schedule could not be queried.",
  "assign.calendarRetry": "Retry schedule",
  "assign.hoursLoadFailed": "The recorded hours could not be queried.",
  "assign.hoursRetry": "Retry hours",
  "assign.absenceHeading": "Team absences approved on the date",
  "assign.absenceChecking": "Checking team absences…",
  "assign.absenceBlocked": "One or more members have an approved absence on the scheduled date.",
  "assign.absenceClear": "No member has an approved absence on the scheduled date.",
  "assign.absenceUnverified":
    "The team absence has not been verified yet for this schedule and this team.",
  "assign.absenceFailed": "The team absence could not be verified.",
  "assign.absenceRetry": "Retry verification",
  "assign.absenceStale":
    "The verification does not match the current schedule or team. Verify it again.",
  "assign.blockedMember": "{name} · approved absence",
  "assign.blockedSave":
    "Remove the members with an approved absence or change the schedule before saving.",
  "assign.probeRequired":
    "Verify the team absence for the current schedule and team before saving.",
  "assign.diffHeading": "Difference at confirmation",
  "assign.diffAdded": "Added: {names}",
  "assign.diffRemoved": "Removed: {names}",
  "assign.diffRole": "Role changed: {names}",
  "assign.diffSame":
    "No differences from the current team. The server replaces the whole team anyway.",
  "assign.confirmFirst": "I confirm assigning this team to the order.",
  "assign.confirmChange": "I confirm replacing the whole team of the order.",
  "assign.confirmEmpty": "I confirm deleting ALL assignments of this order.",
  "assign.confirmHelp":
    "Review the difference before confirming. Cancelling after sending does not revert a confirmed change.",
  "assign.validationConfirm": "Confirm the action stated for this team.",
  "assign.submitFirst": "Assign team",
  "assign.submitChange": "Save team change",
  "assign.submitBusy": "Saving team",
  "assign.errorTitle": "The team was not confirmed",
  "assign.probeRequiredTitle": "The team absence is not verified yet",
  "assign.absenceStaleTitle": "The verified absence no longer matches",
  "assign.blockedSaveTitle": "The team has an approved absence",
  "assign.toastFirst": "Team assigned.",
  "assign.toastChange": "Team change confirmed.",
  "errorTitle.forbidden": "You do not have permission for this change",
  "errorTitle.notFound": "The service is no longer available",
  "errorTitle.conflict": "The service state does not accept this change",
  "errorTitle.invalidData": "The server rejected the submitted data",
  "errorTitle.session": "Your session is not available",
  "errorTitle.unconfirmed": "The operation could not be confirmed",
  "errorTitle.agendaAvailability": "The schedule falls outside the team's working hours",
  "errorTitle.agendaOverlap": "The team already has another service at that time",
  "errorTitle.agendaAbsence": "There is an approved absence on the scheduled date",
  "error.invalidDataUnmarked":
    "The server rejected this data without stating a reason. Check the schedule, the team availability and the service state, then try again.",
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
 * The closed set of sentences a refused write can render. Narrower than the whole catalog on
 * purpose: the heading map below is exhaustive over it, so a new failure sentence cannot ship
 * without a heading, and a heading cannot describe something else.
 */
export type OperationsOrderWriteErrorKey =
  | "error.notFound"
  | "error.forbidden"
  | "error.conflict"
  | "error.invalidData"
  | "error.session"
  | "error.unconfirmed"
  | "error.agendaAvailability"
  | "error.agendaOverlap"
  | "error.agendaAbsence"

/**
 * Copy key of every typed write failure. Exhaustive over `OperationsErrorCode`, so a new documented
 * code cannot be rendered without authored copy in both locales, and every code the dialogs cannot
 * classify keeps the unchanged retry-safe sentence.
 */
const WRITE_ERROR_KEYS: Readonly<Record<OperationsErrorCode, OperationsOrderWriteErrorKey>> = {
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
const AGENDA_REFUSAL_KEYS: Readonly<Record<OrderAgendaRefusal, OperationsOrderWriteErrorKey>> = {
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
): OperationsOrderWriteErrorKey {
  const marked =
    agendaRefusal !== null &&
    AGENDA_REFUSAL_CODES.includes(code) &&
    Object.hasOwn(AGENDA_REFUSAL_KEYS, agendaRefusal)
      ? AGENDA_REFUSAL_KEYS[agendaRefusal]
      : null
  return marked ?? WRITE_ERROR_KEYS[code] ?? "error.unconfirmed"
}

/**
 * Heading of each refused-write sentence (S1/S7). Exhaustive over the closed set above: every
 * detected reason, the unmarked server refusal and the genuinely uncertain outcome get their own
 * heading, so the user reads *which* kind of failure happened and never a single generic title.
 */
const WRITE_ERROR_TITLES: Readonly<
  Record<OperationsOrderWriteErrorKey, OperationsOrderDialogsMessageKey>
> = {
  "error.forbidden": "errorTitle.forbidden",
  "error.notFound": "errorTitle.notFound",
  "error.conflict": "errorTitle.conflict",
  "error.invalidData": "errorTitle.invalidData",
  "error.session": "errorTitle.session",
  "error.unconfirmed": "errorTitle.unconfirmed",
  "error.agendaAvailability": "errorTitle.agendaAvailability",
  "error.agendaOverlap": "errorTitle.agendaOverlap",
  "error.agendaAbsence": "errorTitle.agendaAbsence"
}

/** Heading plus body of a refused write, both resolved where they are rendered. */
export interface OperationsOrderWriteErrorCopy {
  readonly title: OperationsOrderDialogsMessageKey
  readonly body: OperationsOrderDialogsMessageKey
}

/**
 * Heading and body of a refused write (S1/S7).
 *
 * A documented agenda marker keeps its own reason and the actionable sentence authored for it. A
 * `400` without that marker is an explicit server refusal with no stated reason: it keeps a
 * "server rejected the data" heading and swaps the generic sentence for the fallback that tells the
 * user what to check, because inventing an availability reason would state something the server
 * never said. A genuine uncertainty (an unconfirmed transport, a 5xx) keeps its own heading and the
 * sentence that asks the user to verify the state before retrying.
 */
export function operationsOrderWriteErrorCopy(
  code: OperationsErrorCode,
  agendaRefusal: OrderAgendaRefusal | null = null
): OperationsOrderWriteErrorCopy {
  const body = operationsOrderWriteErrorKey(code, agendaRefusal)
  const title = WRITE_ERROR_TITLES[body]
  // Reaching `error.invalidData` here means no marker explained the refusal: the copy must not
  // pretend one did.
  return body === "error.invalidData"
    ? { title, body: "error.invalidDataUnmarked" }
    : { title, body }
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
