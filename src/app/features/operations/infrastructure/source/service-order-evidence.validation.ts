import { dtoRecord } from "@/app/shared/infrastructure/http/dto-validation"
import {
  OrderEvidenceContentType,
  OrderEvidenceImage,
  OrderEvidenceKind,
  OrderEvidenceSummary
} from "../../domain/entities/order-evidence.entity"
import { OperationsError } from "../../domain/errors/operations.error"
import { positiveId } from "./service-requests-http.validation"

/**
 * T4/S1 — strict decode of the documented evidence reads.
 *
 * The wire is `EvidenciaOrdenResponse[]` for the metadata list and raw bytes for one stage, both served
 * only by the authenticated API. Anything outside that shape is `INVALID_RESPONSE` instead of a partial
 * rendering: an unknown stage, a MIME type the backend never stores, a duplicated identity, a missing
 * instant or a non-blob body must not become evidence in the UI.
 */
const kinds: readonly OrderEvidenceKind[] = ["INICIO", "FIN"]
const contentTypes: readonly OrderEvidenceContentType[] = ["image/jpeg", "image/png"]

function invalidResponse(): never {
  throw new OperationsError("INVALID_RESPONSE", "La respuesta de evidencias no es válida.")
}
function invalidData(): never {
  throw new OperationsError("INVALID_DATA", "Revisa la solicitud de evidencias.")
}
const record = (value: unknown) => dtoRecord(value, invalidResponse)
const id = (value: unknown) => (positiveId(value) ? value : invalidResponse())
const integer = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0
function calendar(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + "T00:00:00Z")
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}
/** Supplied instant with its zone, never a browser-local inference. */
function instant(value: unknown): Date {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value
    ) ||
    !calendar(value.slice(0, 10))
  )
    return invalidResponse()
  if (!value.endsWith("Z")) {
    const [hours, minutes] = value.slice(-5).split(":").map(Number)
    if (hours > 18 || minutes > 59 || (hours === 18 && minutes !== 0)) return invalidResponse()
  }
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date : invalidResponse()
}
function kind(value: unknown): OrderEvidenceKind {
  return typeof value === "string" && kinds.includes(value as OrderEvidenceKind)
    ? (value as OrderEvidenceKind)
    : invalidResponse()
}
function contentType(value: unknown): OrderEvidenceContentType {
  return typeof value === "string" && contentTypes.includes(value as OrderEvidenceContentType)
    ? (value as OrderEvidenceContentType)
    : invalidResponse()
}

/** A stage the caller may request; only the two documented values exist. */
export function orderEvidenceStage(value: unknown): OrderEvidenceKind {
  return typeof value === "string" && kinds.includes(value as OrderEvidenceKind)
    ? (value as OrderEvidenceKind)
    : invalidData()
}

export function orderEvidenceList(value: unknown): readonly OrderEvidenceSummary[] {
  if (!Array.isArray(value)) return invalidResponse()
  const items = value.map(item => {
    const p = record(item)
    const uploadedBy = p["subidoPor"]
    if (uploadedBy !== null && typeof uploadedBy !== "string") return invalidResponse()
    return {
      id: id(p["idEvidencia"]),
      kind: kind(p["tipo"]),
      contentType: contentType(p["tipoContenido"]),
      byteSize: integer(p["tamanoBytes"]) ? p["tamanoBytes"] : invalidResponse(),
      widthPx: integer(p["anchoPx"]) ? p["anchoPx"] : invalidResponse(),
      heightPx: integer(p["altoPx"]) ? p["altoPx"] : invalidResponse(),
      uploadedBy,
      registeredAt: instant(p["fechaRegistro"])
    }
  })
  // At most one photo per stage, and no repeated identity: the contract cannot express two starts.
  if (new Set(items.map(item => item.kind)).size !== items.length) return invalidResponse()
  if (new Set(items.map(item => item.id)).size !== items.length) return invalidResponse()
  return items
}

/**
 * One verified image. The body must be a non-empty blob and the response header must carry the MIME
 * the backend stored; the panel never guesses a type from a filename or from the blob's own label.
 */
export function orderEvidenceImage(
  body: unknown,
  header: string | null,
  expected: OrderEvidenceKind
): OrderEvidenceImage {
  if (!(body instanceof Blob) || !body.size) return invalidResponse()
  const media = (header ?? "").split(";")[0]?.trim().toLowerCase()
  return {
    kind: expected,
    contentType: contentType(media),
    bytes: body
  }
}
