import { HttpErrorResponse } from "@angular/common/http"
import type { OrderAgendaRefusal } from "../../domain/errors/operations.error"

/**
 * T2/S1,S4,S7 — reader of the documented additive `errores.agenda` discriminator.
 *
 * The backend publishes a stable marker next to the numeric `codigo` when a schedule or a team
 * assignment is refused by an agenda rule (backend commit `d0512f7`, `CodigoRechazoAgenda`):
 * `400` `FUERA_DE_DISPONIBILIDAD`, `400` `CHOQUE_DE_HORARIO`, `409` `AUSENCIA_APROBADA`. The marker
 * exists so the client never has to interpret `mensaje`, which is human text and may be reworded.
 *
 * Only the marker is read. The `mensaje`, `timestamp`, staff names, order codes and absence ids stay
 * in the response: nothing here is returned, rendered or logged. Every other shape keeps the
 * original failure mapping, because a missing, malformed, unknown or status-mismatched marker is not
 * believed — a refusal is never given a reason the server did not state.
 */

/** Documented status of each marker: a marker published with another status is not believed. */
const AGENDA_REFUSAL_STATUSES: Readonly<Record<OrderAgendaRefusal, number>> = {
  FUERA_DE_DISPONIBILIDAD: 400,
  CHOQUE_DE_HORARIO: 400,
  AUSENCIA_APROBADA: 409
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/**
 * The documented marker of a `status` response, or `null` when the body carries none, an unknown
 * one, or one documented for a different status.
 */
export function orderAgendaRefusal(status: number, body: unknown): OrderAgendaRefusal | null {
  const response = record(body)
  if (!response) return null
  // The numeric `codigo` mirrors the HTTP status in the uniform error body; a mismatch is a body this
  // contract does not describe.
  if (response["codigo"] !== status) return null
  const marker = record(response["errores"])?.["agenda"]
  if (typeof marker !== "string") return null
  if (!Object.hasOwn(AGENDA_REFUSAL_STATUSES, marker)) return null
  const refusal = marker as OrderAgendaRefusal
  return AGENDA_REFUSAL_STATUSES[refusal] === status ? refusal : null
}

/** The marker of a failed HTTP response, ignoring every non-HTTP failure and every other status. */
export function agendaRefusalFromError(error: unknown): OrderAgendaRefusal | null {
  return error instanceof HttpErrorResponse ? orderAgendaRefusal(error.status, error.error) : null
}
