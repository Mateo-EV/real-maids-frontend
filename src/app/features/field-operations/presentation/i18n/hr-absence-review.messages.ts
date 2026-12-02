import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import { FieldOperationsErrorCode } from "../../domain/errors/field-operations.error"
import { StaffAbsenceDecision, StaffAbsenceStatus } from "../../domain/models/staff-absence"

/**
 * T8/S1 — copy of the HR side of the absence workflow: the review queue at `/admin/staff/absences`
 * and the decision dialog it owns.
 *
 * It is a flow-owned catalog instead of an entry in the shared `core/i18n` one, and it is deliberately
 * separate from the employee's own absence copy: the two audiences only share a wire contract, not a
 * screen. The runtime is the existing one — `/admin` installs `LocaleScope` through `AdminShell`, so
 * the routed page inherits that scope and re-renders when the confirmed session language changes; the
 * dialog is created by the root `HlmDialogService` and receives the same reactive reading through its
 * existing context, so it never installs a scope of its own.
 *
 * Spanish is the source catalog (the employee/HR copy is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key. Nothing the backend supplies travels
 * through this file: the employee name, the restricted `motivo`, the resolution observation, the
 * calendar days, the `dias` count, the UTC instants and every id are printed literally in both
 * locales. The closed state set is the wire contract; only its authored label is translated here.
 */
const SOURCE_MESSAGES = {
  "frame.title": "Ausencias del personal",
  "frame.description": "Solicitudes de ausencia del personal de campo y su resolución",
  "filters.status": "Estado",
  "filters.all": "Todos",
  "filters.staff": "Empleado",
  "filters.staffAny": "Todo el personal",
  "filters.staffEmpty": "Sin personal para esta búsqueda.",
  "filters.staffSearch": "Buscar por nombre o documento…",
  "filters.staffInactive": "{name} · Inactivo",
  "filters.staffUnavailable": "{name} · no disponible en esta página",
  "filters.staffLoadError": "No se pudo cargar el personal.",
  "filters.from": "Desde",
  "filters.until": "Hasta",
  "range.invalid": "El rango debe usar fechas válidas.",
  "range.reversed": "La fecha «Desde» no puede ser posterior a la fecha «Hasta».",
  "state.loading": "Cargando ausencias…",
  "state.refreshing": "Actualizando ausencias…",
  "state.stale": "Los datos pueden estar desactualizados.",
  "state.retry": "Reintentar",
  "read.forbidden": "No tienes permiso para revisar las ausencias del personal.",
  "read.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "read.unconfigured": "El servicio de ausencias no está disponible en este entorno.",
  "read.listFailed": "No se pudieron cargar las ausencias del personal. Inténtalo de nuevo.",
  "read.detailDenied": "No tienes permiso para consultar el detalle de esta ausencia.",
  "read.detailMissing": "La ausencia ya no está disponible para tu consulta.",
  "read.detailFailed": "No se pudo cargar el detalle de la ausencia. Inténtalo de nuevo.",
  "read.detailRetryHint": "Puedes reintentar la consulta del detalle.",
  "field.staff": "Personal",
  "field.days": "Días",
  "field.reason": "Motivo",
  "field.status": "Estado",
  "field.registeredAt": "Registro (UTC)",
  "field.resolvedAt": "Resolución (UTC)",
  "field.resolutionObservation": "Observación de la resolución",
  "common.daysComplete": "{days} días completos",
  "list.caption": "Ausencias del personal de campo",
  "list.label": "Ausencias del personal",
  "list.actions": "Acciones",
  "list.viewDetail": "Ver detalle",
  "empty.noMatchTitle": "No hay ausencias para este filtro",
  "empty.noMatchDescription": "Ninguna solicitud coincide con los filtros aplicados.",
  "empty.pageTitle": "Esta página ya no tiene registros",
  "empty.pageDescription": "La lista cambió. Vuelve a la primera página o reintenta.",
  "detail.title": "Detalle de la ausencia {id}",
  "detail.loading": "Cargando detalle…",
  "detail.close": "Cerrar detalle",
  "footer.range": "{start}–{end} de {total} registros",
  "footer.unverified": "Resultados sin verificar",
  "footer.pagination": "Paginación de ausencias del personal",
  "action.APROBADA": "Aprobar",
  "action.RECHAZADA": "Rechazar",
  "action.RETIRADA": "Retirar",
  "action.CANCELADA": "Cancelar",
  "status.PENDIENTE": "Pendiente",
  "status.APROBADA": "Aprobada",
  "status.RECHAZADA": "Rechazada",
  "status.CANCELADA": "Cancelada",
  "status.RETIRADA": "Retirada",
  "toast.approved": "Ausencia aprobada.",
  "toast.rejected": "Ausencia rechazada.",
  "toast.withdrawn": "Ausencia retirada.",
  "dialog.title.APROBADA": "Aprobar ausencia",
  "dialog.title.RECHAZADA": "Rechazar ausencia",
  "dialog.title.CANCELADA": "Cancelar solicitud",
  "dialog.title.RETIRADA": "Retirar ausencia",
  "dialog.confirm.APROBADA": "Aprobar ausencia",
  "dialog.confirm.RECHAZADA": "Rechazar ausencia",
  "dialog.confirm.CANCELADA": "Cancelar solicitud",
  "dialog.confirm.RETIRADA": "Retirar ausencia",
  "dialog.descriptionOwner":
    "Esta solicitud dejará de estar pendiente. La decisión de RRHH ya no podrá aplicarse.",
  "dialog.descriptionHr":
    "La decisión queda registrada con el empleado, los días y el estado que muestra esta confirmación.",
  "dialog.errorTitle": "No se completó la operación",
  "dialog.legend": "Detalle de la resolución",
  "dialog.observation": "Observación de la resolución (opcional)",
  "dialog.observationHelp":
    "Queda asociada a esta resolución: hasta {max} caracteres. No sustituye la resolución de los servicios en conflicto, que el servidor valida antes de aprobar.",
  "dialog.cancel": "Cancelar",
  "dialog.pending": "Confirmando…",
  "dialog.pendingSpinner": "Confirmando",
  "dialog.daysOne": "día",
  "dialog.daysMany": "días",
  "dialog.daysComplete": "completos",
  "validation.max": "La observación admite como máximo {max} caracteres.",
  "error.invalidData":
    "El servidor rechazó la solicitud. Revisa el rango de días, los solapamientos o los servicios en conflicto antes de reintentar.",
  "error.conflict":
    "La ausencia entra en conflicto con otra solicitud o con servicios ya asignados. Revisa los datos antes de reintentar.",
  "error.forbidden": "No tienes permiso para realizar esta operación sobre la ausencia.",
  "error.notFound": "La ausencia ya no está disponible. Cierra y actualiza la lista.",
  "error.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "error.unconfigured": "El servicio de ausencias no está disponible en este entorno.",
  "error.unavailable": "No se pudo conectar. Puedes reintentar.",
  "error.generic":
    "No se pudo confirmar la operación. Revisa la ausencia antes de reintentar; pudo haberse procesado."
} as const

/** Every key the HR absence workflow can render, derived from the Spanish source. */
export type HrAbsenceReviewMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<HrAbsenceReviewMessageKey, string>> = {
  "frame.title": "Staff absences",
  "frame.description": "Field staff absence requests and their resolution",
  "filters.status": "Status",
  "filters.all": "All",
  "filters.staff": "Employee",
  "filters.staffAny": "All staff",
  "filters.staffEmpty": "No staff for this search.",
  "filters.staffSearch": "Search by name or document…",
  "filters.staffInactive": "{name} · Inactive",
  "filters.staffUnavailable": "{name} · not available on this page",
  "filters.staffLoadError": "Staff could not be loaded.",
  "filters.from": "From",
  "filters.until": "To",
  "range.invalid": "The range must use valid dates.",
  "range.reversed": 'The "From" date cannot be later than the "To" date.',
  "state.loading": "Loading absences…",
  "state.refreshing": "Refreshing absences…",
  "state.stale": "The data may be out of date.",
  "state.retry": "Retry",
  "read.forbidden": "You do not have permission to review staff absences.",
  "read.session": "The session is not available. Sign in again.",
  "read.unconfigured": "The absence service is not available in this environment.",
  "read.listFailed": "Staff absences could not be loaded. Please try again.",
  "read.detailDenied": "You do not have permission to view this absence detail.",
  "read.detailMissing": "The absence is no longer available for your query.",
  "read.detailFailed": "The absence detail could not be loaded. Please try again.",
  "read.detailRetryHint": "You can retry the detail query.",
  "field.staff": "Employee",
  "field.days": "Days",
  "field.reason": "Reason",
  "field.status": "Status",
  "field.registeredAt": "Registered (UTC)",
  "field.resolvedAt": "Resolved (UTC)",
  "field.resolutionObservation": "Resolution observation",
  "common.daysComplete": "{days} complete days",
  "list.caption": "Field staff absences",
  "list.label": "Staff absences",
  "list.actions": "Actions",
  "list.viewDetail": "View detail",
  "empty.noMatchTitle": "No absences for this filter",
  "empty.noMatchDescription": "No request matches the applied filters.",
  "empty.pageTitle": "This page no longer has records",
  "empty.pageDescription": "The list changed. Return to the first page or retry.",
  "detail.title": "Absence detail {id}",
  "detail.loading": "Loading detail…",
  "detail.close": "Close detail",
  "footer.range": "{start}–{end} of {total} records",
  "footer.unverified": "Unverified results",
  "footer.pagination": "Staff absences pagination",
  "action.APROBADA": "Approve",
  "action.RECHAZADA": "Reject",
  "action.RETIRADA": "Withdraw",
  "action.CANCELADA": "Cancel",
  "status.PENDIENTE": "Pending",
  "status.APROBADA": "Approved",
  "status.RECHAZADA": "Rejected",
  "status.CANCELADA": "Cancelled",
  "status.RETIRADA": "Withdrawn",
  "toast.approved": "Absence approved.",
  "toast.rejected": "Absence rejected.",
  "toast.withdrawn": "Absence withdrawn.",
  "dialog.title.APROBADA": "Approve absence",
  "dialog.title.RECHAZADA": "Reject absence",
  "dialog.title.CANCELADA": "Cancel request",
  "dialog.title.RETIRADA": "Withdraw absence",
  "dialog.confirm.APROBADA": "Approve absence",
  "dialog.confirm.RECHAZADA": "Reject absence",
  "dialog.confirm.CANCELADA": "Cancel request",
  "dialog.confirm.RETIRADA": "Withdraw absence",
  "dialog.descriptionOwner":
    "This request will no longer be pending. The HR decision can no longer be applied.",
  "dialog.descriptionHr":
    "The decision is recorded with the employee, the dates and the state shown in this confirmation.",
  "dialog.errorTitle": "The operation was not completed",
  "dialog.legend": "Resolution details",
  "dialog.observation": "Resolution observation (optional)",
  "dialog.observationHelp":
    "It is attached to this resolution: up to {max} characters. It does not replace the resolution of conflicting services, which the server validates before approving.",
  "dialog.cancel": "Cancel",
  "dialog.pending": "Confirming…",
  "dialog.pendingSpinner": "Confirming",
  "dialog.daysOne": "day",
  "dialog.daysMany": "days",
  "dialog.daysComplete": "complete",
  "validation.max": "The observation accepts at most {max} characters.",
  "error.invalidData":
    "The server rejected the request. Review the date range, the overlaps or the conflicting services before retrying.",
  "error.conflict":
    "The absence conflicts with another request or with services already assigned. Review the data before retrying.",
  "error.forbidden": "You do not have permission to perform this operation on the absence.",
  "error.notFound": "The absence is no longer available. Close and refresh the list.",
  "error.session": "The session is not available. Sign in again.",
  "error.unconfigured": "The absence service is not available in this environment.",
  "error.unavailable": "The connection failed. You can retry.",
  "error.generic":
    "The operation could not be confirmed. Review the absence before retrying; it may have been processed."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<HrAbsenceReviewMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the HR absence workflow in `locale`, with the placeholders of the authored text resolved.
 * An unsupported locale resolves to the Spanish source, which is the same fallback the private scopes
 * use when the loaded session carries no verified language.
 */
export function hrAbsenceReviewMessage(
  locale: AppLocale,
  key: HrAbsenceReviewMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/** Authored label of one closed wire state; the code itself is never translated. */
export function hrAbsenceReviewStatusKey(status: StaffAbsenceStatus): HrAbsenceReviewMessageKey {
  switch (status) {
    case "PENDIENTE":
      return "status.PENDIENTE"
    case "APROBADA":
      return "status.APROBADA"
    case "RECHAZADA":
      return "status.RECHAZADA"
    case "CANCELADA":
      return "status.CANCELADA"
    case "RETIRADA":
      return "status.RETIRADA"
  }
}

/** The action the reviewer can take towards one desired state. */
export function hrAbsenceReviewActionKey(
  decision: StaffAbsenceDecision
): HrAbsenceReviewMessageKey {
  switch (decision) {
    case "APROBADA":
      return "action.APROBADA"
    case "RECHAZADA":
      return "action.RECHAZADA"
    case "CANCELADA":
      return "action.CANCELADA"
    case "RETIRADA":
      return "action.RETIRADA"
  }
}

/** Title and confirmation of the decision dialog, one per documented target state. */
export function hrAbsenceReviewDialogTitleKey(
  decision: StaffAbsenceDecision
): HrAbsenceReviewMessageKey {
  switch (decision) {
    case "APROBADA":
      return "dialog.title.APROBADA"
    case "RECHAZADA":
      return "dialog.title.RECHAZADA"
    case "CANCELADA":
      return "dialog.title.CANCELADA"
    case "RETIRADA":
      return "dialog.title.RETIRADA"
  }
}

export function hrAbsenceReviewDialogConfirmKey(
  decision: StaffAbsenceDecision
): HrAbsenceReviewMessageKey {
  switch (decision) {
    case "APROBADA":
      return "dialog.confirm.APROBADA"
    case "RECHAZADA":
      return "dialog.confirm.RECHAZADA"
    case "CANCELADA":
      return "dialog.confirm.CANCELADA"
    case "RETIRADA":
      return "dialog.confirm.RETIRADA"
  }
}

/**
 * One project-owned sentence per documented write refusal. The backend's own text never reaches the
 * UI, and the two business refusals get copy the reviewer can act on: an overlapping or duplicated
 * request, and the pending service conflicts that block an approval.
 */
export function hrAbsenceReviewWriteErrorKey(
  code: FieldOperationsErrorCode
): HrAbsenceReviewMessageKey {
  switch (code) {
    case "INVALID_DATA":
      return "error.invalidData"
    case "CONFLICT":
      return "error.conflict"
    case "FORBIDDEN":
      return "error.forbidden"
    case "NOT_FOUND":
      return "error.notFound"
    case "UNAUTHENTICATED":
      return "error.session"
    case "UNCONFIGURED":
      return "error.unconfigured"
    case "UNAVAILABLE":
      return "error.unavailable"
    default:
      return "error.generic"
  }
}
