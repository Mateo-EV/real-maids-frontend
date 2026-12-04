import { HttpParams } from "@angular/common/http"
import { dtoRecord } from "@/app/shared/infrastructure/http/dto-validation"
import { OperationsError } from "../../domain/errors/operations.error"
import {
  AssignmentsAvailability,
  AssignmentsAvailabilityCandidate
} from "../../domain/models/operations-read.models"
import { positiveId } from "./service-requests-http.validation"

function invalidData(): never {
  throw new OperationsError("INVALID_DATA", "Revisa los integrantes del equipo.")
}
function invalidResponse(): never {
  throw new OperationsError(
    "INVALID_RESPONSE",
    "La respuesta de disponibilidad del equipo no es válida."
  )
}

function calendar(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split("-").map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1]
}

/**
 * T2/S3–S5 — capture the requested candidates once, at call time.
 *
 * The documented bound is 1–20 unique positive int32 staff ids. Anything else (a missing array, a
 * sparse one, a duplicate, a non-integer or a throwing getter) is caller error and answers
 * `INVALID_DATA` with no request, so a malformed team can never look like a verified answer.
 */
export function captureAvailabilityStaffIds(value: unknown): readonly number[] | null {
  try {
    const params = dtoRecord(value, invalidData)
    const items = params["staffIds"]
    if (!Array.isArray(items)) return null
    const length = items.length
    if (!Number.isInteger(length) || length < 1 || length > 20) return null
    const snapshot: number[] = []
    const seen = new Set<number>()
    for (let index = 0; index < length; index++) {
      // Do not skip sparse slots or accept inherited entries as a shorter request.
      if (!Object.hasOwn(items, index)) return null
      const staffId = items[index]
      if (!positiveId(staffId) || seen.has(staffId)) return null
      seen.add(staffId)
      snapshot.push(staffId)
    }
    return snapshot
  } catch {
    return null
  }
}

/** Each explicit subscription receives its own repeated-`idPersonal` query, detached from input. */
export function availabilityStaffIds(snapshot: readonly number[] | null): readonly number[] {
  if (snapshot === null) return invalidData()
  return snapshot
}

export function availabilityQuery(staffIds: readonly number[]): HttpParams {
  let params = new HttpParams()
  for (const staffId of staffIds) params = params.append("idPersonal", staffId)
  return params
}

function candidate(
  value: unknown,
  requested: ReadonlySet<number>,
  seen: Set<number>
): AssignmentsAvailabilityCandidate {
  const row = dtoRecord(value, invalidResponse)
  const staffId = row["idPersonal"],
    blocked = row["ausenciaAprobada"]
  // Closed boolean: a `0`/`1` or `"false"` answer is not the documented flag and is refused.
  if (!positiveId(staffId) || !requested.has(staffId) || seen.has(staffId)) return invalidResponse()
  if (typeof blocked !== "boolean") return invalidResponse()
  seen.add(staffId)
  return { staffId, blockedByApprovedAbsence: blocked }
}

/**
 * T2/S3–S5 — validate the confirmed order-scoped answer.
 *
 * The reply must name the requested order and carry exactly the requested candidate set, each id
 * once with a boolean flag: no missing, duplicated or unknown candidate and no second order can
 * pass as verified. The server's civil `date` is validated as a real day and preserved literally,
 * and only the documented fields are projected — an absence reason would have nowhere to travel.
 * The server order is kept: the client never reorders an answer it did not decide.
 */
export function assignmentsAvailability(
  value: unknown,
  expectedOrderId: number,
  requested: readonly number[]
): AssignmentsAvailability {
  const row = dtoRecord(value, invalidResponse)
  const orderId = row["idOrden"],
    date = row["fecha"],
    candidates = row["candidatos"]
  if (!positiveId(orderId) || orderId !== expectedOrderId || !calendar(date))
    return invalidResponse()
  if (!Array.isArray(candidates)) return invalidResponse()
  const requestedSet = new Set(requested)
  const seen = new Set<number>()
  const projected = candidates.map(item => candidate(item, requestedSet, seen))
  // Set equality is the contract: a shorter, longer or substituted list is not this answer.
  if (seen.size !== requestedSet.size) return invalidResponse()
  return { orderId, date, candidates: projected }
}
