import { dtoRecord } from "@/app/shared/infrastructure/http/dto-validation"
import { OperationsError } from "../../domain/errors/operations.error"
import { ServiceOrderDetail } from "../../domain/models/operations-read.models"
import { orderDetail } from "./service-orders-http.validation"

// Closed wire set from the documented backend enum: no client transition table.
const statuses = ["PENDIENTE", "PROGRAMADA", "EN_PROCESO", "COMPLETADA", "PAGADO", "CANCELADA"]
const maxObservation = 250
/** The documented uniform 400 body carries one business sentence; nothing longer is surfaced. */
const maxRefusalMessage = 300
/**
 * Documented evidence limits (`EVIDENCIA_MAXIMO_BYTES`): JPEG or PNG only and at most 5 MB. These are
 * wire preconditions here, not an authorization claim; the server still verifies the real content,
 * enforces its own pixel cap and re-encodes the image. The picker mirrors the same limits to explain
 * a refusal before the file is sent.
 */
export const orderEvidenceMaxBytes = 5242880
const evidenceTypes = ["image/jpeg", "image/png"]

function invalidData(): never {
  throw new OperationsError("INVALID_DATA", "Revisa los datos del cambio de estado.")
}

export function changeOrderStatusBody(value: unknown) {
  const p = dtoRecord(value, invalidData)
  const status = p["status"],
    observation = p["observation"]
  if (typeof status !== "string" || !statuses.includes(status)) return invalidData()
  if (observation !== null && typeof observation !== "string") return invalidData()
  if (typeof observation === "string" && observation.length > maxObservation) return invalidData()
  // The desired code travels untouched; which transition is legal stays server-owned.
  return {
    estado: status,
    observacion: typeof observation === "string" && observation.trim() ? observation : null
  }
}

export function changedOrderDetail(value: unknown, expected: number): ServiceOrderDetail {
  // Same envelope and nested guards as the detail GET, not a flat DTO or a 204.
  return orderDetail(value, expected)
}

function invalidEvidence(): never {
  throw new OperationsError("INVALID_DATA", "Adjunta una foto JPEG o PNG válida dentro del límite.")
}

/**
 * The evidence photo the multipart transition accepts, validated against the documented limits.
 *
 * Only a browser file that already satisfies the contract is admitted: an unsupported media type, an
 * empty file or one above the byte cap is refused before the request exists, so an invalid upload is
 * never sent. The filename is not part of any projection, message or log; it only travels inside the
 * multipart part because a plain blob would not bind as a file server-side.
 */
export function evidencePhoto(value: unknown): File {
  try {
    const file = dtoRecord(value, invalidEvidence)
    const size = file["size"],
      type = file["type"]
    if (typeof size !== "number" || !Number.isFinite(size) || size <= 0) invalidEvidence()
    if (size > orderEvidenceMaxBytes) invalidEvidence()
    if (typeof type !== "string" || !evidenceTypes.includes(type)) invalidEvidence()
    // A `File`/`Blob` is the only shape the multipart encoder accepts; anything else never dispatches.
    if (typeof file["arrayBuffer"] !== "function" || typeof file["slice"] !== "function")
      invalidEvidence()
    return value as File
  } catch (error) {
    // Unknown/hostile input is a typed refusal, never a synchronous throw out of the public API.
    if (error instanceof OperationsError) throw error
    return invalidEvidence()
  }
}

/**
 * `multipart/form-data` body of the documented transition: one `datos` part with its own
 * `application/json` content type plus one `foto` part with the chosen image.
 *
 * The boundary is deliberately left to the browser: setting `Content-Type` by hand would drop it.
 */
export function multipartStatusBody(
  body: ReturnType<typeof changeOrderStatusBody>,
  photo: File
): FormData {
  const form = new FormData()
  form.append("datos", new Blob([JSON.stringify(body)], { type: "application/json" }))
  form.append("foto", photo)
  return form
}

/**
 * Business refusal text of the documented uniform BAD_REQUEST body
 * (`{ codigo, mensaje, errores?, timestamp }`, built by the backend `GlobalExceptionHandler`).
 *
 * Only that one sentence is projected so a caller can explain the refusal: `errores`, `timestamp`
 * and every other field are dropped, and an unknown, non-400, blank, non-text or over-long body
 * yields `null` so the consumer keeps its own safe copy. Internal whitespace and newlines are
 * collapsed because the body is rendered as one plain-text sentence.
 */
export function orderStatusRefusalMessage(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const body = value as Record<string, unknown>
  if (body["codigo"] !== 400) return null
  const message = body["mensaje"]
  if (typeof message !== "string") return null
  const sentence = message.replace(/\s+/g, " ").trim()
  if (!sentence || sentence.length > maxRefusalMessage) return null
  return sentence
}
