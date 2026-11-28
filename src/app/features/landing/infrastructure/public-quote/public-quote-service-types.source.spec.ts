import { HttpInterceptorFn, provideHttpClient, withInterceptors } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { PLATFORM_ID } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { firstValueFrom } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { Result } from "@/app/shared/utils/result"
import { PublicQuoteServiceTypesHttpSource } from "./public-quote-service-types.source"

const origin = "https://api.example.test"
const url = `${origin}/api/public/quote-service-types`

const catalog = [
  { id: 9, name: "Limpieza profunda" },
  { id: 4, name: "VIP Program" }
]

describe("PublicQuoteServiceTypesHttpSource", () => {
  let source: PublicQuoteServiceTypesHttpSource
  let http: HttpTestingController
  let interceptorCalls: number

  const configure = (apiUrl: unknown = origin, platform = "browser") => {
    interceptorCalls = 0
    const interceptor: HttpInterceptorFn = (request, next) => {
      interceptorCalls += 1
      return next(request)
    }
    TestBed.configureTestingModule({
      providers: [
        PublicQuoteServiceTypesHttpSource,
        provideHttpClient(withInterceptors([interceptor])),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: platform },
        { provide: API_URL, useValue: apiUrl }
      ]
    })
    source = TestBed.inject(PublicQuoteServiceTypesHttpSource)
    http = TestBed.inject(HttpTestingController)
  }

  beforeEach(() => configure())

  afterEach(() => {
    try {
      http.verify()
    } finally {
      vi.restoreAllMocks()
    }
  })

  it("GETs the public catalogue anonymously and without interceptors", async () => {
    const pending = firstValueFrom(source.list())

    const request = http.expectOne(url)
    expect(request.request.method).toBe("GET")
    expect(request.request.body).toBeNull()
    // The read is part of the public form: no bearer token can be attached and no shared state is
    // touched, because the dedicated transport bypasses the whole interceptor chain.
    expect(interceptorCalls).toBe(0)
    expect(request.request.headers.has("Authorization")).toBe(false)
    expect(request.request.transferCache).toBe(false)
    expect(request.request.withCredentials).toBe(false)
    expect(request.request.credentials).toBe("omit")
    expect(request.request.redirect).toBe("error")

    request.flush(catalog, { status: 200, statusText: "OK" })
    expect(await pending).toEqual(Result.success(catalog))
  })

  it("accepts a verified empty list", async () => {
    const pending = firstValueFrom(source.list())
    http.expectOne(url).flush([], { status: 200, statusText: "OK" })
    expect(await pending).toEqual(Result.success([]))
  })

  it("refuses a malformed or duplicated body before anything reaches the form", async () => {
    const bodies: object[] = [
      { id: 1, name: "not an array" },
      [{ id: "1", name: "text id" }],
      [{ id: 1, name: "" }],
      [
        { id: 1, name: "Primero" },
        { id: 1, name: "Repetido" }
      ]
    ]

    for (const body of bodies) {
      const pending = firstValueFrom(source.list())
      http.expectOne(url).flush(body, { status: 200, statusText: "OK" })
      expect(await pending).toEqual(Result.failure("INVALID_RESPONSE"))
    }
  })

  it("maps documented unavailability, network and unknown answers safely", async () => {
    const cases: { status: number; expected: string }[] = [
      { status: 503, expected: "UNAVAILABLE" },
      { status: 0, expected: "NETWORK" },
      { status: 500, expected: "UNEXPECTED" },
      { status: 404, expected: "UNEXPECTED" },
      { status: 201, expected: "UNEXPECTED" }
    ]

    for (const { status, expected } of cases) {
      const pending = firstValueFrom(source.list())
      http
        .expectOne(url)
        .flush({ mensaje: "texto crudo que nunca debe llegar a la UI" }, { status, statusText: "" })
      expect(await pending).toEqual(Result.failure(expected))
    }
  })

  it("dispatches nothing when the API origin is not configured or the platform is the server", async () => {
    TestBed.resetTestingModule()
    configure(null)
    expect(await firstValueFrom(source.list())).toEqual(Result.failure("UNAVAILABLE"))
    http.expectNone(url)

    TestBed.resetTestingModule()
    configure(origin, "server")
    expect(await firstValueFrom(source.list())).toEqual(Result.failure("UNAVAILABLE"))
    http.expectNone(url)
    expect(interceptorCalls).toBe(0)
  })
})
