import { HttpInterceptorFn, provideHttpClient, withInterceptors } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { PLATFORM_ID } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { firstValueFrom } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { Result } from "@/app/shared/utils/result"
import { PublicQuoteHttpSource } from "./public-quote-http.source"
import { PublicQuoteInput } from "./public-quote-request"

const origin = "https://api.example.test"
const url = `${origin}/api/public/quote-requests`

const valid = (overrides: Partial<PublicQuoteInput> = {}): PublicQuoteInput => ({
  zip: "33572",
  serviceTypeId: 4,
  homeSize: "Under 1,000 sq ft",
  preferredDay: "2026-05-08",
  name: "Ada Lovelace",
  phone: "8139990059",
  email: "ada@example.com",
  turnstileToken: "token-1",
  ...overrides
})

describe("PublicQuoteHttpSource", () => {
  let source: PublicQuoteHttpSource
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
        PublicQuoteHttpSource,
        provideHttpClient(withInterceptors([interceptor])),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: platform },
        { provide: API_URL, useValue: apiUrl }
      ]
    })
    source = TestBed.inject(PublicQuoteHttpSource)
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

  it("POSTs the documented body to the public endpoint without credentials or interceptors", async () => {
    const pending = firstValueFrom(source.submit(valid()))

    const request = http.expectOne(url)
    expect(request.request.method).toBe("POST")
    expect(request.request.body).toEqual({
      zip: "33572",
      serviceTypeId: 4,
      homeSize: "UNDER_1000_SQFT",
      preferredDay: "2026-05-08",
      name: "Ada Lovelace",
      phone: "8139990059",
      email: "ada@example.com",
      turnstileToken: "token-1"
    })
    // Credential-free by construction: the dedicated transport bypasses every interceptor, so no
    // bearer token can be attached even when a session exists, and no cache entry is written.
    expect(interceptorCalls).toBe(0)
    expect(request.request.headers.has("Authorization")).toBe(false)
    expect(request.request.transferCache).toBe(false)
    expect(request.request.withCredentials).toBe(false)
    // `withCredentials: false` only clears the legacy cookie flag; the Fetch request itself has to
    // omit credentials explicitly and must never follow a redirect with the submitted PII or the
    // short-lived Turnstile token in the body.
    expect(request.request.credentials).toBe("omit")
    expect(request.request.redirect).toBe("error")

    request.flush(null, { status: 202, statusText: "Accepted" })
    expect(await pending).toEqual(Result.success(undefined))
  })

  it("never interprets the accepted response as a stored record", async () => {
    const pending = firstValueFrom(source.submit(valid()))
    http
      .expectOne(url)
      .flush({ idProspecto: 99, nombre: "Ada Lovelace" }, { status: 202, statusText: "Accepted" })
    const result = await pending
    expect(result).toEqual(Result.success(undefined))
    expect(result.success).toBe(true)
  })

  it("maps a documented refusal, unavailability, network and unknown status safely", async () => {
    const cases: { status: number; expected: string }[] = [
      { status: 400, expected: "INVALID" },
      { status: 503, expected: "UNAVAILABLE" },
      { status: 0, expected: "NETWORK" },
      { status: 500, expected: "UNEXPECTED" },
      { status: 200, expected: "UNEXPECTED" }
    ]

    for (const { status, expected } of cases) {
      const pending = firstValueFrom(source.submit(valid()))
      http
        .expectOne(url)
        .flush(
          { mensaje: "raw backend text that must never reach the UI" },
          { status, statusText: "" }
        )
      expect(await pending).toEqual(Result.failure(expected))
    }
  })

  it("refuses invalid input before dispatch", async () => {
    expect(await firstValueFrom(source.submit(valid({ turnstileToken: null })))).toEqual(
      Result.failure("VALIDATION")
    )
    expect(await firstValueFrom(source.submit(valid({ zip: "3357" })))).toEqual(
      Result.failure("VALIDATION")
    )
    // The service identity is the canonical numeric id, never a label or a local code.
    expect(await firstValueFrom(source.submit(valid({ serviceTypeId: 0 })))).toEqual(
      Result.failure("VALIDATION")
    )
    expect(await firstValueFrom(source.submit(valid({ serviceTypeId: 1.5 })))).toEqual(
      Result.failure("VALIDATION")
    )
    http.expectNone(url)
  })

  it("dispatches nothing when the API origin is not configured or the platform is the server", async () => {
    TestBed.resetTestingModule()
    configure(null)
    expect(await firstValueFrom(source.submit(valid()))).toEqual(Result.failure("UNAVAILABLE"))
    http.expectNone(url)

    TestBed.resetTestingModule()
    configure(origin, "server")
    expect(await firstValueFrom(source.submit(valid()))).toEqual(Result.failure("UNAVAILABLE"))
    http.expectNone(url)
  })
})
