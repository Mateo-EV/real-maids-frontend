import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { PLATFORM_ID, signal } from "@angular/core"
import { ComponentFixture, TestBed } from "@angular/core/testing"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { API_URL } from "@/app/core/tokens/api-url.token"
import {
  TurnstileChallenge,
  TurnstileStatus
} from "@/app/features/landing/infrastructure/public-quote/turnstile-challenge"
import { LandingQuotePage } from "./landing-quote-page"

const origin = "https://api.example.test"
const url = `${origin}/api/public/quote-requests`

class FakeChallenge {
  readonly token = signal<string | null>("token-1")
  readonly status = signal<TurnstileStatus>("ready")
  readonly mounts: HTMLElement[] = []
  resets = 0
  destroyed = 0

  mount(container: HTMLElement): void {
    this.mounts.push(container)
  }

  reset(): void {
    this.resets += 1
    this.token.set(null)
  }

  destroy(): void {
    this.destroyed += 1
  }
}

const settle = async () => {
  await new Promise(resolve => setTimeout(resolve, 0))
}

describe("LandingQuotePage submission", () => {
  let fixture: ComponentFixture<LandingQuotePage>
  let page: LandingQuotePage
  let http: HttpTestingController
  let challenge: FakeChallenge

  const create = async (platform = "browser") => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: platform },
        { provide: API_URL, useValue: origin }
      ]
    })
    TestBed.overrideComponent(LandingQuotePage, {
      set: { providers: [{ provide: TurnstileChallenge, useValue: challenge }] }
    })
    fixture = TestBed.createComponent(LandingQuotePage)
    page = fixture.componentInstance
    http = TestBed.inject(HttpTestingController)
    fixture.detectChanges()
    await settle()
  }

  const fill = (overrides: Record<string, string> = {}) =>
    page.quoteModel.set({
      zip: "33572",
      cleaningType: "VIP Program",
      homeSize: "Under 1,000 sq ft",
      preferredDay: "2026-05-08",
      name: "Ada Lovelace",
      phone: "8139990059",
      email: "ada@example.com",
      ...overrides
    })

  beforeEach(() => {
    challenge = new FakeChallenge()
  })

  afterEach(() => {
    try {
      http?.verify()
    } finally {
      vi.restoreAllMocks()
      TestBed.resetTestingModule()
    }
  })

  it("sends the mapped request and reports only that it was received", async () => {
    await create()
    fill()

    const pending = page.submitQuote()
    await settle()
    expect(page.status()).toBe("pending")

    const request = http.expectOne(url)
    expect(request.request.method).toBe("POST")
    expect(request.request.body).toEqual({
      zip: "33572",
      cleaningType: "VIP_PROGRAM",
      homeSize: "UNDER_1000_SQFT",
      preferredDay: "2026-05-08",
      name: "Ada Lovelace",
      phone: "8139990059",
      email: "ada@example.com",
      turnstileToken: "token-1"
    })
    expect(request.request.headers.has("Authorization")).toBe(false)

    request.flush(null, { status: 202, statusText: "Accepted" })
    await pending
    await settle()

    expect(page.status()).toBe("success")
    expect(page.message()).toMatch(/received/i)
    expect(page.message()).not.toMatch(/lead|prospect|created|#\d/i)
    expect(challenge.resets).toBe(1)
  })

  it("never turns a body or a non-202 answer into a confirmation", async () => {
    await create()
    fill()

    const accepted = page.submitQuote()
    await settle()
    http
      .expectOne(url)
      .flush({ idProspecto: 99, nombre: "Ada Lovelace" }, { status: 202, statusText: "Accepted" })
    await accepted
    expect(page.message()).not.toMatch(/99|prospect|lead/i)

    // The accepted attempt consumed the token, so the widget has to be solved again.
    challenge.token.set("token-2")
    const rejected = page.submitQuote()
    await settle()
    http
      .expectOne(url)
      .flush({ mensaje: "texto crudo del backend" }, { status: 200, statusText: "" })
    await rejected

    expect(page.status()).toBe("error")
    expect(page.message()).not.toMatch(/texto crudo del backend/)
  })

  it("resets the previous outcome when a new attempt starts and keeps every input on failure", async () => {
    await create()
    fill()

    const first = page.submitQuote()
    await settle()
    http.expectOne(url).flush(null, { status: 202, statusText: "Accepted" })
    await first
    expect(page.status()).toBe("success")

    // The accepted attempt consumed the token, so the widget has to be solved again.
    challenge.token.set("token-2")
    const second = page.submitQuote()
    await settle()
    expect(page.status()).toBe("pending")
    expect(page.message()).toBe("")

    http
      .expectOne(url)
      .flush({ mensaje: "servicio no disponible" }, { status: 503, statusText: "" })
    await second

    expect(page.status()).toBe("error")
    expect(page.message()).toMatch(/temporarily unavailable/i)
    expect(page.message()).not.toMatch(/servicio no disponible/)
    expect(page.quoteModel()).toEqual({
      zip: "33572",
      cleaningType: "VIP Program",
      homeSize: "Under 1,000 sq ft",
      preferredDay: "2026-05-08",
      name: "Ada Lovelace",
      phone: "8139990059",
      email: "ada@example.com"
    })
    expect(challenge.resets).toBe(2)
  })

  it("refuses to dispatch without a token and asks for a new challenge", async () => {
    await create()
    fill()
    challenge.token.set(null)

    const done = page.submitQuote()
    await done
    await settle()

    http.expectNone(url)
    expect(page.status()).toBe("error")
    expect(page.message()).toMatch(/verif/i)
    expect(challenge.resets).toBe(1)
  })

  it("fails closed when the verification widget is not configured", async () => {
    await create()
    fill()
    challenge.status.set("unconfigured")
    challenge.token.set(null)

    await page.submitQuote()
    await settle()

    http.expectNone(url)
    expect(page.status()).toBe("error")
    expect(page.message()).toMatch(/call/i)
    expect(page.verificationMessage()).toMatch(/call/i)
  })

  it("suppresses a duplicate submit while one attempt is pending", async () => {
    await create()
    fill()

    const first = page.submitQuote()
    await settle()
    const second = await page.submitQuote()

    expect(second).toBe(false)
    http.expectOne(url).flush(null, { status: 202, statusText: "Accepted" })
    await first
    http.expectNone(url)
  })

  it("dispatches nothing from the server platform", async () => {
    await create("server")
    fill()

    await page.submitQuote()
    await settle()

    http.expectNone(url)
    expect(page.status()).toBe("error")
    expect(page.message()).toMatch(/temporarily unavailable/i)
  })
})
