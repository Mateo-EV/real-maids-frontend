import { HttpTestingController } from "@angular/common/http/testing"
import { TestBed } from "@angular/core/testing"
import { firstValueFrom } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { PRESERVE_API_CONFLICT } from "@/app/core/http/api-conflict-context"
import { Result } from "@/app/shared/utils/result"
import {
  assignmentsInput,
  assignmentsUrl,
  setupInterceptedAssignments
} from "./service-orders-assignments-http.testing"
import {
  ordersOrigin,
  scheduleInput,
  scheduledOrderDto,
  scheduledOrderSummary,
  scheduleUrl,
  setupInterceptedScheduling
} from "./service-orders-schedule-http.testing"

const raw = "RAW-SENSITIVE"
/** Human text of the uniform error body. Synthetic on purpose: never a stored staff or order value. */
const sentence = "El horario solicitado está fuera de la disponibilidad del candidato"
const refreshUrl = `${ordersOrigin}/api/auth/refresh`
const loginUrl = `${ordersOrigin}/api/auth/login`
afterEach(() => {
  try {
    TestBed.inject(HttpTestingController).verify()
  } finally {
    vi.restoreAllMocks()
  }
})

/**
 * T2/S7 — the observed production refusal.
 *
 * Live evidence supplied by the user: the backend answers the team-assignment refusal with HTTP
 * `400`, `codigo: 400` and `errores.agenda: FUERA_DE_DISPONIBILIDAD`, yet the page rendered the
 * generic «No se confirmó el equipo» copy, which is the *uncertain* outcome, not a decided refusal.
 * The cause is structural: both order writes left the auth interceptor's opt-in unset, so a
 * documented `400`/`409` was rewritten as `AuthError(UNEXPECTED)` before the adapter could classify
 * it. `HttpErrorResponse` never reached `agendaRefusalFromError`, so the stable marker was lost and
 * the refusal degraded to `UNAVAILABLE`.
 *
 * These cases drive the public write APIs through the **real** `authInterceptor` with a synthetic
 * in-memory credential, so the wire classification the user observed is reproduced end to end
 * without a backend, a real token or a network call.
 */
describe("T2/S7 agenda refusals through the real auth interceptor", () => {
  const liveRefusal = (status: number, agenda: string) => ({
    codigo: status,
    mensaje: sentence,
    errores: { agenda },
    timestamp: "2026-10-07T10:15:00Z"
  })

  describe("PUT /api/ordenes/{id}/asignaciones through the public repository", () => {
    it("keeps the live-confirmed 400 FUERA_DE_DISPONIBILIDAD as a decided INVALID_DATA refusal", async () => {
      const invalidate = vi.fn()
      const s = setupInterceptedAssignments(invalidate)
      const pending = firstValueFrom(s.repository.replaceAssignments(17, assignmentsInput()))
      const request = s.http.expectOne(assignmentsUrl)
      expect(request.request.method).toBe("PUT")
      // A bearer is attached normally: the opt-in widens nothing about authentication.
      expect(request.request.headers.get("Authorization")).toBe("Bearer synthetic-access")
      expect(request.request.context.get(PRESERVE_API_CONFLICT)).toBe(true)
      s.http.expectNone(refreshUrl)
      request.flush(liveRefusal(400, "FUERA_DE_DISPONIBILIDAD"), {
        status: 400,
        statusText: "Failure"
      })
      const result = await pending
      expect(result).toMatchObject({
        success: false,
        error: { code: "INVALID_DATA", agendaRefusal: "FUERA_DE_DISPONIBILIDAD" }
      })
      if (!result.success) {
        // Only the stable marker is projected: the human sentence is never carried.
        expect(result.error.message).not.toContain(raw)
        expect(result.error.message).not.toContain(sentence)
      }
      // No replay of the write, no re-authentication, no credential invalidation.
      s.http.expectNone(() => true)
      expect(invalidate).not.toHaveBeenCalled()
    })

    it("keeps a markerless documented 400 as INVALID_DATA without inventing a reason", async () => {
      const s = setupInterceptedAssignments()
      const pending = firstValueFrom(s.repository.replaceAssignments(17, assignmentsInput()))
      const request = s.http.expectOne(assignmentsUrl)
      request.flush({ codigo: 400, mensaje: sentence }, { status: 400, statusText: "Failure" })
      const result = await pending
      expect(result).toMatchObject({
        success: false,
        error: { code: "INVALID_DATA", agendaRefusal: null }
      })
      if (!result.success) expect(result.error.message).not.toContain(sentence)
      s.http.expectNone(() => true)
    })

    it("keeps the documented 409 AUSENCIA_APROBADA as CONFLICT with its marker", async () => {
      const s = setupInterceptedAssignments()
      const pending = firstValueFrom(s.repository.replaceAssignments(17, assignmentsInput()))
      s.http
        .expectOne(assignmentsUrl)
        .flush(liveRefusal(409, "AUSENCIA_APROBADA"), { status: 409, statusText: "Failure" })
      expect(await pending).toMatchObject({
        success: false,
        error: { code: "CONFLICT", agendaRefusal: "AUSENCIA_APROBADA" }
      })
      s.http.expectNone(() => true)
    })

    it("returns the confirmed replacement body through the same interceptor", async () => {
      const s = setupInterceptedAssignments()
      const pending = firstValueFrom(s.repository.replaceAssignments(17, assignmentsInput()))
      s.http.expectOne(assignmentsUrl).flush(scheduledOrderDto())
      expect(await pending).toEqual(
        Result.success({ ...scheduledOrderSummary(), assignedStaff: [] })
      )
      s.http.expectNone(() => true)
    })
  })

  describe("PUT /api/ordenes/{id}/programacion through the public source", () => {
    it("keeps the live-confirmed 400 FUERA_DE_DISPONIBILIDAD as a decided INVALID_DATA refusal", async () => {
      const invalidate = vi.fn()
      const s = setupInterceptedScheduling(invalidate)
      const pending = firstValueFrom(s.source.scheduleOrder(17, scheduleInput()))
      const request = s.http.expectOne(scheduleUrl)
      expect(request.request.method).toBe("PUT")
      expect(request.request.headers.get("Authorization")).toBe("Bearer synthetic-access")
      expect(request.request.context.get(PRESERVE_API_CONFLICT)).toBe(true)
      s.http.expectNone(refreshUrl)
      request.flush(liveRefusal(400, "FUERA_DE_DISPONIBILIDAD"), {
        status: 400,
        statusText: "Failure"
      })
      const result = await pending
      expect(result).toMatchObject({
        success: false,
        error: { code: "INVALID_DATA", agendaRefusal: "FUERA_DE_DISPONIBILIDAD" }
      })
      if (!result.success) {
        expect(result.error.message).not.toContain(raw)
        expect(result.error.message).not.toContain(sentence)
      }
      s.http.expectNone(() => true)
      expect(invalidate).not.toHaveBeenCalled()
    })

    it("keeps a markerless documented 400 as INVALID_DATA without inventing a reason", async () => {
      const s = setupInterceptedScheduling()
      const pending = firstValueFrom(s.source.scheduleOrder(17, scheduleInput()))
      s.http
        .expectOne(scheduleUrl)
        .flush({ codigo: 400, mensaje: sentence }, { status: 400, statusText: "Failure" })
      expect(await pending).toMatchObject({
        success: false,
        error: { code: "INVALID_DATA", agendaRefusal: null }
      })
      s.http.expectNone(() => true)
    })

    it("keeps the documented 409 AUSENCIA_APROBADA as CONFLICT with its marker", async () => {
      const s = setupInterceptedScheduling()
      const pending = firstValueFrom(s.source.scheduleOrder(17, scheduleInput()))
      s.http
        .expectOne(scheduleUrl)
        .flush(liveRefusal(409, "AUSENCIA_APROBADA"), { status: 409, statusText: "Failure" })
      expect(await pending).toMatchObject({
        success: false,
        error: { code: "CONFLICT", agendaRefusal: "AUSENCIA_APROBADA" }
      })
      s.http.expectNone(() => true)
    })

    it("returns the confirmed schedule body through the same interceptor", async () => {
      const s = setupInterceptedScheduling()
      const pending = firstValueFrom(s.source.scheduleOrder(17, scheduleInput()))
      const dto = scheduledOrderDto()
      dto.estado = "PROGRAMADA"
      dto.estadoNombre = "Programada"
      s.http.expectOne(scheduleUrl).flush(dto)
      expect(await pending).toMatchObject({
        success: true,
        data: { id: 17, status: "PROGRAMADA", statusName: "Programada" }
      })
      s.http.expectNone(() => true)
    })
  })

  // Genuinely uncertain outcomes must stay uncertain: the opt-in covers only the documented
  // business bodies, so a lost session, a denial, a server fault and a network failure keep the
  // interceptor's own mapping and never become a stated agenda refusal.
  describe("uncertain and unrelated outcomes stay unchanged for both writes", () => {
    const writes = [
      {
        label: "assignment",
        url: assignmentsUrl,
        send: (s: ReturnType<typeof setupInterceptedScheduling>) =>
          firstValueFrom(s.repository.replaceAssignments(17, assignmentsInput()))
      },
      {
        label: "scheduling",
        url: scheduleUrl,
        send: (s: ReturnType<typeof setupInterceptedScheduling>) =>
          firstValueFrom(s.source.scheduleOrder(17, scheduleInput()))
      }
    ] as const

    it.each(writes)("$label keeps 401 as UNAUTHENTICATED with no replay", async write => {
      const invalidate = vi.fn()
      const s = setupInterceptedScheduling(invalidate)
      const pending = write.send(s)
      s.http.expectOne(write.url).flush(liveRefusal(400, "FUERA_DE_DISPONIBILIDAD"), {
        status: 401,
        statusText: "Unauthorized"
      })
      expect(await pending).toMatchObject({
        success: false,
        error: { code: "UNAUTHENTICATED", agendaRefusal: null }
      })
      s.http.expectNone(() => true)
      expect(invalidate).toHaveBeenCalledExactlyOnceWith("synthetic-access")
    })

    it.each(writes)("$label keeps 403 as FORBIDDEN", async write => {
      const s = setupInterceptedScheduling()
      const pending = write.send(s)
      s.http
        .expectOne(write.url)
        .flush(liveRefusal(409, "AUSENCIA_APROBADA"), { status: 403, statusText: "Forbidden" })
      expect(await pending).toMatchObject({
        success: false,
        error: { code: "FORBIDDEN", agendaRefusal: null }
      })
      s.http.expectNone(() => true)
    })

    it.each(writes)("$label keeps 5xx as UNAVAILABLE", async write => {
      const s = setupInterceptedScheduling()
      const pending = write.send(s)
      s.http.expectOne(write.url).flush({ mensaje: raw }, { status: 500, statusText: "Failure" })
      const result = await pending
      expect(result).toMatchObject({
        success: false,
        error: { code: "UNAVAILABLE", agendaRefusal: null }
      })
      if (!result.success) expect(result.error.message).not.toContain(raw)
      s.http.expectNone(() => true)
    })

    it.each(writes)("$label keeps a network failure UNAVAILABLE with no re-auth", async write => {
      const s = setupInterceptedScheduling()
      const pending = write.send(s)
      s.http.expectOne(write.url).error(new ProgressEvent("error"))
      expect(await pending).toMatchObject({
        success: false,
        error: { code: "UNAVAILABLE", agendaRefusal: null }
      })
      s.http.expectNone(() => true)
      s.http.expectNone(loginUrl)
    })

    it.each(writes)(
      "$label does not believe a marker published for another status",
      async write => {
        const s = setupInterceptedScheduling()
        const pending = write.send(s)
        // A `409` marker carried by a `400` response is not this contract: body preservation must
        // never be turned into an invented reason.
        s.http
          .expectOne(write.url)
          .flush(liveRefusal(400, "AUSENCIA_APROBADA"), { status: 400, statusText: "Failure" })
        expect(await pending).toMatchObject({
          success: false,
          error: { code: "INVALID_DATA", agendaRefusal: null }
        })
        s.http.expectNone(() => true)
      }
    )

    it.each(writes)("$label keeps a documented 404 as NOT_FOUND", async write => {
      const s = setupInterceptedScheduling()
      const pending = write.send(s)
      s.http
        .expectOne(write.url)
        .flush({ codigo: 404, mensaje: sentence }, { status: 404, statusText: "Not Found" })
      expect(await pending).toMatchObject({
        success: false,
        error: { code: "NOT_FOUND", agendaRefusal: null }
      })
      s.http.expectNone(() => true)
    })
  })
})
