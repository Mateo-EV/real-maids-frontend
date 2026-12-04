export type OperationsErrorCode =
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "CONFLICT"
  | "INVALID_DATA"
  | "UNAVAILABLE"
  | "UNKNOWN"
  | "UNCONFIGURED"
  | "UNAUTHENTICATED"
  | "INVALID_RESPONSE"
  | "UNSUPPORTED"

/**
 * Stable agenda refusal markers the backend publishes as `errores.agenda` beside the unchanged
 * numeric `codigo` (backend `CodigoRechazoAgenda`): the schedule falls outside the staff member's
 * configured weekly hours (`400`), another active service overlaps it (`400`), or an approved
 * absence covers the date (`409`).
 *
 * It is a closed set on purpose. The marker explains *which* documented rule refused the write so a
 * consumer can print its own copy; the human `mensaje` is never parsed, echoed or translated, and
 * nothing about who, which order or which absence id travels with it. An unknown marker is dropped
 * by the adapter and the write keeps its unmarked status mapping.
 */
export type OrderAgendaRefusal =
  "FUERA_DE_DISPONIBILIDAD" | "CHOQUE_DE_HORARIO" | "AUSENCIA_APROBADA"

export class OperationsError extends Error {
  constructor(
    public readonly code: OperationsErrorCode,
    message: string,
    /**
     * Documented agenda marker, only when a scheduling or team-assignment refusal published one.
     * `null` everywhere else, so the existing copy of every other failure is untouched.
     */
    public readonly agendaRefusal: OrderAgendaRefusal | null = null
  ) {
    super(message)
    this.name = "OperationsError"
  }
}
