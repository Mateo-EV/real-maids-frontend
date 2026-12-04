import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors
} from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { PLATFORM_ID } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { firstValueFrom, of, throwError } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { PRESERVE_API_CONFLICT } from "@/app/core/http/api-conflict-context"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { authInterceptor } from "@/app/features/auth/infrastructure/interceptors/auth.interceptor"
import { AuthPersistentSession } from "@/app/features/auth/infrastructure/session/auth-persistent-session"
import { AuthHttpSource } from "@/app/features/auth/infrastructure/source/auth-http.source"
import { Result } from "@/app/shared/utils/result"
import { GetAssignmentsAvailabilityUseCase } from "../../application/use-cases/get-assignments-availability.use-case"
import { OperationsError } from "../../domain/errors/operations.error"
import {
  OPERATIONS_REPOSITORY,
  OperationsRepository
} from "../../domain/repositories/operations.repository"
import { OperationsRepositoryImpl } from "../repositories/operations.repository-impl"
import { provideOperationsRequestReads } from "../../operations.providers"
import { ServiceOrdersHttpSource } from "./service-orders-http.source"
import {
  availability,
  availabilityDto,
  availabilityInput,
  availabilityUrl,
  candidate,
  setupAvailability
} from "./service-orders-team-availability-http.testing"

const raw = "RAW-SENSITIVE"
// `expectOne("url")` compares the URL *with* its query string, and this read always carries the
// repeated `idPersonal` candidates, so every match is explicit about the bare path.
const oneAvailability = (http: HttpTestingController) =>
  http.expectOne(request => request.url === availabilityUrl)
const noneAvailability = (http: HttpTestingController) =>
  http.expectNone(request => request.url === availabilityUrl)
afterEach(() => {
  try {
    TestBed.inject(HttpTestingController).verify()
  } finally {
    vi.restoreAllMocks()
  }
})

// T2 [S3/S4/S5]: the order-scoped blocking read is public repository behavior, never a rebuilt
// availability model. It answers only "can this candidate work the order's own window".
describe("T2 order-scoped availability read through public repository DI/HTTP", () => {
  it("sends one cold exact GET with repeated idPersonal and no absence listing", async () => {
    const s = setupAvailability()
    const params = availabilityInput()
    const operation = s.repository.getAssignmentsAvailability(17, params)
    // Captured at call time: later caller mutation cannot change an already returned observable.
    params.staffIds.push(15)
    params.staffIds[0] = 8
    s.http.expectNone(() => true)
    const pending = firstValueFrom(operation)
    const request = oneAvailability(s.http)
    expect(request.request.method).toBe("GET")
    expect(request.request.transferCache).toBe(false)
    expect(request.request.params.keys()).toEqual(["idPersonal"])
    expect(request.request.params.getAll("idPersonal")).toEqual(["9", "12"])
    expect(request.request.urlWithParams).toBe(`${availabilityUrl}?idPersonal=9&idPersonal=12`)
    expect(request.request.body).toBeNull()
    s.http.expectNone(() => true)
    request.flush(availabilityDto())
    expect(await pending).toEqual(Result.success(availability()))
    s.http.expectNone(() => true)
    s.http.expectNone(request => request.url.includes("/api/ausencias"))
    s.http.expectNone(request => request.url.includes("motivos"))
  })

  it("accepts twenty unique candidates including both positive-int32 boundaries in request order", async () => {
    const s = setupAvailability()
    const staffIds = [2147483647, ...Array.from({ length: 18 }, (_, index) => index + 2), 1]
    const pending = firstValueFrom(s.repository.getAssignmentsAvailability(17, { staffIds }))
    const request = oneAvailability(s.http)
    expect(request.request.params.getAll("idPersonal")).toEqual(staffIds.map(String))
    request.flush({
      idOrden: 17,
      fecha: "2026-10-03",
      candidatos: staffIds.map(idPersonal => ({ idPersonal, ausenciaAprobada: false }))
    })
    const result = await pending
    expect(result).toEqual(
      Result.success({
        orderId: 17,
        date: "2026-10-03",
        candidates: staffIds.map(id => candidate(id, false))
      })
    )
    s.http.expectNone(() => true)
  })

  it("requires exactly the requested set and keeps the server order instead of reordering", async () => {
    const s = setupAvailability()
    const pending = firstValueFrom(s.repository.getAssignmentsAvailability(17, availabilityInput()))
    oneAvailability(s.http).flush({
      idOrden: 17,
      fecha: "2026-10-03",
      candidatos: [
        { idPersonal: 12, ausenciaAprobada: false },
        { idPersonal: 9, ausenciaAprobada: true }
      ]
    })
    const result = await pending
    expect(result).toEqual(
      Result.success({
        orderId: 17,
        date: "2026-10-03",
        candidates: [candidate(12, false), candidate(9, true)]
      })
    )
    s.http.expectNone(() => true)
  })

  it("reads only the documented fields and never carries absence reason text", async () => {
    const s = setupAvailability()
    const pending = firstValueFrom(s.repository.getAssignmentsAvailability(17, availabilityInput()))
    const dto = availabilityDto()
    oneAvailability(s.http).flush({
      ...dto,
      observacion: raw,
      candidatos: dto.candidatos.map(item => ({ ...item, motivo: raw }))
    })
    const result = await pending
    expect(result).toEqual(Result.success(availability()))
    if (result.success) expect(JSON.stringify(result.data)).not.toContain(raw)
    s.http.expectNone(() => true)
  })

  const dto = availabilityDto()
  const malformedResponses: (Record<string, unknown> | unknown[] | null | string)[] = [
    null,
    raw,
    {},
    [],
    { disponibilidad: dto },
    { ...dto, idOrden: 18 },
    { ...dto, idOrden: 0 },
    { ...dto, idOrden: "17" },
    { ...dto, fecha: null },
    { ...dto, fecha: "2026-02-30" },
    { ...dto, fecha: "2026-10-3" },
    { ...dto, fecha: "2026-10-03T00:00:00Z" },
    { ...dto, candidatos: null },
    { ...dto, candidatos: dto.candidatos.map(item => [item]) },
    { ...dto, candidatos: [{ idPersonal: 9, ausenciaAprobada: 1 }, dto.candidatos[1]] },
    { ...dto, candidatos: [{ idPersonal: 9, ausenciaAprobada: "true" }, dto.candidatos[1]] },
    { ...dto, candidatos: [{ idPersonal: 0, ausenciaAprobada: true }, dto.candidatos[1]] },
    {
      ...dto,
      candidatos: [
        { idPersonal: 9, ausenciaAprobada: true },
        { idPersonal: 9, ausenciaAprobada: false }
      ]
    },
    { ...dto, candidatos: [dto.candidatos[0]] },
    { ...dto, candidatos: [dto.candidatos[0], dto.candidatos[1], candidate(15, false)] },
    { ...dto, candidatos: [dto.candidatos[0], candidate(8, false)] }
  ]
  it.each(malformedResponses)("rejects malformed or mismatched response %j", async body => {
    const s = setupAvailability()
    const pending = firstValueFrom(s.repository.getAssignmentsAvailability(17, availabilityInput()))
    oneAvailability(s.http).flush(body)
    const result = await pending
    expect(result).toMatchObject({ success: false, error: { code: "INVALID_RESPONSE" } })
    if (!result.success) expect(result.error.message).not.toContain(raw)
    s.http.expectNone(() => true)
  })

  it.each([0, -1, 1.5, 2147483648, "17", null])(
    "rejects order id %s before any dispatch",
    async id => {
      const s = setupAvailability()
      const pending = firstValueFrom(
        s.repository.getAssignmentsAvailability(id as number, availabilityInput())
      )
      expect(await pending).toMatchObject({ success: false, error: { code: "INVALID_DATA" } })
      s.http.expectNone(() => true)
    }
  )

  const sparse = availabilityInput().staffIds
  sparse.length = 3
  const malformedInputs: unknown[] = [
    null,
    1,
    "invalid",
    [],
    {},
    { staffIds: [] },
    { staffIds: null },
    { staffIds: 9 },
    { staffIds: [0] },
    { staffIds: [-9] },
    { staffIds: [1.5] },
    { staffIds: [2147483648] },
    { staffIds: ["9"] },
    { staffIds: [9, 9] },
    { staffIds: Array.from({ length: 21 }, (_, index) => index + 1) },
    { staffIds: sparse }
  ]
  it.each(malformedInputs)("rejects malformed candidate input %j with no HTTP", async params => {
    const s = setupAvailability()
    let operation: ReturnType<OperationsRepository["getAssignmentsAvailability"]> | undefined
    expect(() => {
      operation = Reflect.apply(s.repository.getAssignmentsAvailability, s.repository, [17, params])
    }).not.toThrow()
    if (!operation) throw Error("Missing availability observable")
    const result = await firstValueFrom(operation)
    expect(result).toMatchObject({ success: false, error: { code: "INVALID_DATA" } })
    if (!result.success) expect(result.error.message).not.toContain(raw)
    s.http.expectNone(() => true)
  })

  it.each(["staffIds", "entry"])(
    "contains a throwing requested %s getter with safe INVALID_DATA",
    async key => {
      const s = setupAvailability()
      const params = availabilityInput()
      Object.defineProperty(
        key === "staffIds" ? params : params.staffIds,
        key === "staffIds" ? "staffIds" : "0",
        {
          get() {
            throw Error(raw)
          }
        }
      )
      let operation: ReturnType<OperationsRepository["getAssignmentsAvailability"]> | undefined
      expect(() => {
        operation = s.repository.getAssignmentsAvailability(17, params)
      }).not.toThrow()
      if (!operation) throw Error("Missing availability observable")
      const result = await firstValueFrom(operation)
      expect(result).toMatchObject({ success: false, error: { code: "INVALID_DATA" } })
      if (!result.success) expect(result.error.message).not.toContain(raw)
      s.http.expectNone(() => true)
    }
  )

  it.each([
    [0, "UNAVAILABLE"],
    [400, "INVALID_DATA"],
    [401, "UNAUTHENTICATED"],
    [403, "FORBIDDEN"],
    [404, "NOT_FOUND"],
    [409, "CONFLICT"],
    [500, "UNAVAILABLE"]
  ] as const)("maps HTTP %s to %s with no retry or raw leakage", async (status, code) => {
    const s = setupAvailability()
    const pending = firstValueFrom(s.repository.getAssignmentsAvailability(17, availabilityInput()))
    const request = oneAvailability(s.http)
    if (status === 0) request.error(new ProgressEvent("error"))
    else request.flush({ mensaje: raw }, { status, statusText: "Failure" })
    const result = await pending
    expect(result).toMatchObject({ success: false, error: { code } })
    if (!result.success) expect(result.error.message).not.toContain(raw)
    s.http.expectNone(() => true)
  })

  it("contains a parse-200 failure as INVALID_RESPONSE without a second GET", async () => {
    const s = setupAvailability()
    const send = vi
      .spyOn(TestBed.inject(HttpClient), "get")
      .mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 200, error: new SyntaxError(raw) }))
      )
    const result = await firstValueFrom(
      s.repository.getAssignmentsAvailability(17, availabilityInput())
    )
    expect(result).toMatchObject({ success: false, error: { code: "INVALID_RESPONSE" } })
    expect(send).toHaveBeenCalledTimes(1)
    if (!result.success) expect(result.error.message).not.toContain(raw)
    s.http.expectNone(() => true)
  })

  it.each(["server", "unconfigured"] as const)("dispatches no %s HTTP or fallback", async mode => {
    const s = setupAvailability(mode === "server", mode === "unconfigured" ? null : undefined)
    expect(
      await firstValueFrom(s.repository.getAssignmentsAvailability(17, availabilityInput()))
    ).toMatchObject({ success: false, error: { code: "UNCONFIGURED" } })
    s.http.expectNone(() => true)
  })

  it("cancels caller observation without a delivered Result or silent retry", () => {
    const s = setupAvailability()
    const delivered = vi.fn()
    const subscription = s.repository
      .getAssignmentsAvailability(17, availabilityInput())
      .subscribe(delivered)
    try {
      const request = oneAvailability(s.http)
      subscription.unsubscribe()
      expect(request.cancelled).toBe(true)
      expect(delivered).not.toHaveBeenCalled()
      s.http.expectNone(() => true)
    } finally {
      subscription.unsubscribe()
    }
  })
})

// The documented 409 (no current schedule) and 404 (order out of scope) only reach the adapter when
// the request opts into body preservation; without it the interceptor collapses both to a generic
// failure and the page could never tell "schedule this order first" from a transport error.
describe("T2 availability scope statuses through the auth interceptor", () => {
  const origin = "https://api.example.test"
  function setupIntercepted() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        { provide: AuthPersistentSession, useValue: { browser: true, origin } },
        {
          provide: AuthHttpSource,
          useValue: { accessToken: () => of("synthetic-access"), invalidate: () => undefined }
        },
        provideHttpClientTesting(),
        provideOperationsRequestReads(),
        { provide: API_URL, useValue: origin },
        { provide: PLATFORM_ID, useValue: "browser" }
      ]
    })
    return {
      repository: TestBed.inject(OPERATIONS_REPOSITORY),
      http: TestBed.inject(HttpTestingController)
    }
  }

  it.each([
    [409, "CONFLICT"],
    [404, "NOT_FOUND"],
    [403, "FORBIDDEN"]
  ] as const)(
    "delivers the documented %s as %s with a bearer and no replay",
    async (status, code) => {
      const s = setupIntercepted()
      const pending = firstValueFrom(
        s.repository.getAssignmentsAvailability(17, availabilityInput())
      )
      const request = oneAvailability(s.http)
      expect(request.request.headers.get("Authorization")).toBe("Bearer synthetic-access")
      expect(request.request.context.get(PRESERVE_API_CONFLICT)).toBe(true)
      request.flush({ mensaje: raw }, { status, statusText: "Failure" })
      const result = await pending
      expect(result).toMatchObject({ success: false, error: { code } })
      if (!result.success) expect(result.error.message).not.toContain(raw)
      noneAvailability(s.http)
      s.http.expectNone(`${origin}/api/auth/refresh`)
    }
  )

  it("delivers the confirmed 200 body through the same interceptor", async () => {
    const s = setupIntercepted()
    const pending = firstValueFrom(s.repository.getAssignmentsAvailability(17, availabilityInput()))
    oneAvailability(s.http).flush({
      idOrden: 17,
      fecha: "2026-10-03",
      candidatos: availabilityDto().candidatos
    })
    expect(await pending).toEqual(Result.success(availability()))
    noneAvailability(s.http)
  })
})

describe("T2 stateless availability delegate and unchanged root alias", () => {
  it.each([true, false])(
    "forwards the exact repository Result/Observable, success=%s",
    async success => {
      const s = setupAvailability()
      expect(s.repository).toBe(TestBed.inject(OperationsRepositoryImpl))
      expect(s.repository).not.toBe(TestBed.inject(ServiceOrdersHttpSource))
      const action = TestBed.inject(GetAssignmentsAvailabilityUseCase)
      expect(TestBed.inject(GetAssignmentsAvailabilityUseCase)).toBe(action)
      const result = success
        ? Result.success(availability())
        : Result.failure(new OperationsError("CONFLICT", "Safe failure"))
      const operation = of(result)
      const delegate = vi
        .spyOn(s.repository, "getAssignmentsAvailability")
        .mockReturnValue(operation)
      const params = availabilityInput()
      expect(action.execute(17, params)).toBe(operation)
      expect(delegate).toHaveBeenCalledExactlyOnceWith(17, params)
      expect(delegate.mock.calls[0][1]).toBe(params)
      expect(await firstValueFrom(operation)).toBe(result)
      expect(TestBed.inject(OPERATIONS_REPOSITORY)).toBe(s.repository)
      s.http.expectNone(() => true)
    }
  )
})
