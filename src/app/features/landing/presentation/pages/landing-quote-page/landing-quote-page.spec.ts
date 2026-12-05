import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { Location } from "@angular/common"
import { provideLocationMocks, SpyLocation } from "@angular/common/testing"
import { PLATFORM_ID, signal } from "@angular/core"
import { ComponentFixture, TestBed } from "@angular/core/testing"
import { provideRouter, Router, withDisabledInitialNavigation } from "@angular/router"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { PUBLIC_QUOTE_THANKS_PATH } from "@/app/features/landing/presentation/routing/public-site"
import { LandingQuoteThanksPage } from "@/app/features/landing/presentation/pages/landing-quote-thanks-page/landing-quote-thanks-page"
import {
  TurnstileChallenge,
  TurnstileStatus
} from "@/app/features/landing/infrastructure/public-quote/turnstile-challenge"
import { LandingQuotePage } from "./landing-quote-page"

const origin = "https://api.example.test"
const url = `${origin}/api/public/quote-requests`
const typesUrl = `${origin}/api/public/quote-service-types`

/** The verified public catalogue the form offers: supplied order, names and canonical ids. */
const catalog = [
  { id: 9, name: "Limpieza profunda" },
  { id: 4, name: "Limpieza de oficina" }
]

type CatalogReply = "ok" | "empty" | "error" | "malformed" | "network" | "pending"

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

describe("LandingQuotePage public service catalogue", () => {
  let fixture: ComponentFixture<LandingQuotePage>
  let page: LandingQuotePage
  let http: HttpTestingController
  let challenge: FakeChallenge

  const create = async (
    options: {
      platform?: "browser" | "server"
      catalog?: CatalogReply
      /** A verified answer with its own rows: the translation contract is decided per supplied name. */
      types?: readonly { id: number; name: string }[]
    } = {}
  ) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: options.platform ?? "browser" },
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
    if ((options.platform ?? "browser") === "browser")
      await replyCatalog(options.catalog ?? "ok", options.types)
  }

  const replyCatalog = async (reply: CatalogReply, types?: readonly unknown[]) => {
    if (reply === "pending") return
    const request = http.expectOne(typesUrl)
    switch (reply) {
      case "ok":
        request.flush(types ?? catalog, { status: 200, statusText: "OK" })
        break
      case "empty":
        request.flush([], { status: 200, statusText: "OK" })
        break
      case "malformed":
        request.flush([{ id: "4", name: "VIP Program" }], { status: 200, statusText: "OK" })
        break
      case "network":
        request.flush(null, { status: 0, statusText: "" })
        break
      default:
        request.flush({ mensaje: "texto crudo del backend" }, { status: 503, statusText: "" })
    }
    await settle()
    fixture.detectChanges()
  }

  const fill = (overrides: Record<string, string> = {}) =>
    page.quoteModel.set({
      zip: "33572",
      serviceTypeId: "4",
      homeSize: "Under 1,000 sq ft",
      preferredDay: "2026-05-08",
      name: "Ada Lovelace",
      phone: "8139990059",
      email: "ada@example.com",
      ...overrides
    })

  const select = () =>
    fixture.nativeElement.querySelector("select#q-type") as HTMLSelectElement | null

  const submitButton = () =>
    fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement | null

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

  it("offers exactly the verified server choices, in order and without ids in the labels", async () => {
    await create()

    expect(page.catalogStatus()).toBe("ready")
    expect(page.serviceTypes()).toEqual(catalog)

    const element = select()
    expect(element?.disabled).toBe(false)
    // The English-only landing prints the English label of the same supplied choice, in order.
    expect(Array.from(element?.options ?? []).map(option => option.textContent?.trim())).toEqual([
      "Select a service",
      "Deep Cleaning",
      "Office Cleaning"
    ])
    expect(Array.from(element?.options ?? []).map(option => option.value)).toEqual(["", "9", "4"])
    expect(submitButton()?.disabled).toBe(false)
  })

  it("offers only translated choices and refuses an untranslated service", async () => {
    await create({
      types: [
        { id: 9, name: "Limpieza profunda" },
        { id: 3, name: "VIP Program" }
      ]
    })

    // The read itself is not rewritten: the raw answer keeps the supplied rows and ids.
    expect(page.serviceTypes()).toEqual([
      { id: 9, name: "Limpieza profunda" },
      { id: 3, name: "VIP Program" }
    ])
    const element = select()
    expect(Array.from(element?.options ?? []).map(option => option.textContent?.trim())).toEqual([
      "Select a service",
      "Deep Cleaning"
    ])
    expect(Array.from(element?.options ?? []).map(option => option.value)).toEqual(["", "9"])

    // An untranslated option is not dispatchable either: the capture is refused, nothing is posted.
    fill({ serviceTypeId: "3" })
    await page.submitQuote()
    await settle()
    http.expectNone(url)
    expect(page.status()).toBe("error")
    expect(page.message()).toMatch(/no longer available/i)
  })

  it("treats a catalogue without any translated name as empty", async () => {
    await create({ types: [{ id: 3, name: "VIP Program" }] })

    expect(page.catalogStatus()).toBe("ready")
    expect(fixture.nativeElement.textContent).toContain("No services are available online")
    expect(Array.from(select()?.options ?? []).map(option => option.value)).toEqual([""])
    expect(select()?.disabled).toBe(true)
    expect(submitButton()?.disabled).toBe(true)

    fill()
    await page.submitQuote()
    await settle()
    http.expectNone(url)
    expect(page.status()).toBe("error")
  })

  it("shows a loading state, dispatches nothing and refuses the capture while options are unread", async () => {
    await create({ catalog: "pending" })

    expect(page.catalogStatus()).toBe("loading")
    expect(fixture.nativeElement.textContent).toContain("Loading the available services")
    expect(select()?.disabled).toBe(true)
    expect(submitButton()?.disabled).toBe(true)

    fill()
    await page.submitQuote()
    await settle()
    http.expectNone(url)
    expect(page.status()).toBe("error")
    expect(page.message()).toMatch(/not sent/i)
    // The draft is untouched by the failed gate.
    expect(page.quoteModel().email).toBe("ada@example.com")

    await replyCatalog("ok")
  })

  it("shows a retryable error and reloads only when the visitor asks", async () => {
    await create({ catalog: "error" })

    expect(page.catalogStatus()).toBe("error")
    expect(page.serviceTypes()).toEqual([])
    expect(fixture.nativeElement.textContent).toContain("couldn't load the available services")
    expect(fixture.nativeElement.textContent).not.toContain("texto crudo del backend")
    expect(select()?.disabled).toBe(true)
    expect(submitButton()?.disabled).toBe(true)
    fill()

    const refresh = Array.from(
      fixture.nativeElement.querySelectorAll("button[type='button']") as HTMLButtonElement[]
    ).find(button => (button.textContent ?? "").includes("Refresh the service options"))
    refresh?.click()
    await settle()

    // Exactly one new read: the retry never becomes a capture and nothing re-reads on its own.
    expect(page.catalogStatus()).toBe("loading")
    http.expectOne(typesUrl).flush(catalog, { status: 200, statusText: "OK" })
    await settle()
    fixture.detectChanges()

    expect(page.catalogStatus()).toBe("ready")
    expect(page.serviceTypes()).toEqual(catalog)
    expect(select()?.disabled).toBe(false)
    expect(page.quoteModel().zip).toBe("33572")
    expect(http.match(url).length).toBe(0)
  })

  it("renders a verified empty catalogue as empty, without inventing options", async () => {
    await create({ catalog: "empty" })

    expect(page.catalogStatus()).toBe("ready")
    expect(page.serviceTypes()).toEqual([])
    expect(fixture.nativeElement.textContent).toContain("No services are available online")
    expect(Array.from(select()?.options ?? []).map(option => option.value)).toEqual([""])
    expect(select()?.disabled).toBe(true)
    expect(submitButton()?.disabled).toBe(true)
  })

  it("treats a malformed body as a failed read instead of a partial list", async () => {
    await create({ catalog: "malformed" })

    expect(page.catalogStatus()).toBe("error")
    expect(page.serviceTypes()).toEqual([])
    expect(select()?.disabled).toBe(true)
  })

  it("refuses a selection that left the verified list and keeps the rest of the draft", async () => {
    await create()
    fill()

    page.reloadServiceTypes()
    await settle()
    http
      .expectOne(typesUrl)
      .flush([{ id: 9, name: "Limpieza profunda" }], { status: 200, statusText: "OK" })
    await settle()
    fixture.detectChanges()

    expect(page.catalogStatus()).toBe("ready")
    expect(page.selectionMissing()).toBe(true)
    expect(fixture.nativeElement.textContent).toContain("no longer available")

    await page.submitQuote()
    await settle()
    http.expectNone(url)
    expect(page.status()).toBe("error")
    expect(page.message()).toMatch(/no longer available/i)
    expect(page.quoteModel()).toEqual({
      zip: "33572",
      serviceTypeId: "4",
      homeSize: "Under 1,000 sq ft",
      preferredDay: "2026-05-08",
      name: "Ada Lovelace",
      phone: "8139990059",
      email: "ada@example.com"
    })
  })

  it("blocks the capture while a failed revalidation has not confirmed the list", async () => {
    await create()
    fill()

    page.reloadServiceTypes()
    await settle()
    await replyCatalog("network")

    expect(page.catalogStatus()).toBe("error")

    await page.submitQuote()
    await settle()
    http.expectNone(url)
    expect(page.status()).toBe("error")
    expect(page.message()).toMatch(/not sent/i)
    expect(page.quoteModel().email).toBe("ada@example.com")
  })

  it("dispatches no read on the server platform", async () => {
    await create({ platform: "server" })

    expect(page.catalogStatus()).toBe("loading")
    expect(page.serviceTypes()).toEqual([])
    http.expectNone(typesUrl)
    http.expectNone(url)
  })

  it("cancels the pending read when the page is destroyed", async () => {
    await create({ catalog: "pending" })

    const request = http.expectOne(typesUrl)
    fixture.destroy()
    await settle()

    expect(request.cancelled).toBe(true)
    expect(page.serviceTypes()).toEqual([])
  })
})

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
    if (platform === "browser")
      http.expectOne(typesUrl).flush(catalog, { status: 200, statusText: "OK" })
    await settle()
  }

  const fill = (overrides: Record<string, string> = {}) =>
    page.quoteModel.set({
      zip: "33572",
      serviceTypeId: "4",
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

  it("sends the verified numeric service id and reports only that it was received", async () => {
    await create()
    fill()

    const pending = page.submitQuote()
    await settle()
    expect(page.status()).toBe("pending")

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
    // The local cleaning literals are gone: the canonical catalogue id travels instead.
    expect(request.request.body).not.toHaveProperty("cleaningType")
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

    // An unexpected documented-looking `200` is a failure, never a confirmation.
    const rejected = page.submitQuote()
    await settle()
    http
      .expectOne(url)
      .flush({ mensaje: "texto crudo del backend" }, { status: 200, statusText: "" })
    await rejected

    expect(page.status()).toBe("error")
    expect(page.message()).not.toMatch(/texto crudo del backend/)

    // A fresh form: the accepted body is ignored, so no identifier reaches the visitor.
    TestBed.resetTestingModule()
    await create()
    fill()
    challenge.token.set("token-2")
    const accepted = page.submitQuote()
    await settle()
    http
      .expectOne(url)
      .flush({ idProspecto: 99, nombre: "Ada Lovelace" }, { status: 202, statusText: "Accepted" })
    await accepted
    await settle()

    expect(page.accepted()).toBe(true)
    expect(page.message()).toMatch(/received/i)
    expect(page.message()).not.toMatch(/99|prospect|lead/i)
  })

  it("resets the previous outcome when a new attempt starts and keeps every input on failure", async () => {
    await create()
    fill()

    const first = page.submitQuote()
    await settle()
    http
      .expectOne(url)
      .flush({ mensaje: "servicio no disponible" }, { status: 503, statusText: "" })
    await first
    expect(page.status()).toBe("error")

    // The failed attempt consumed the token, so the widget has to be solved again.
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
    expect(page.offerCatalogRefresh()).toBe(false)
    expect(page.quoteModel()).toEqual({
      zip: "33572",
      serviceTypeId: "4",
      homeSize: "Under 1,000 sq ft",
      preferredDay: "2026-05-08",
      name: "Ada Lovelace",
      phone: "8139990059",
      email: "ada@example.com"
    })
    expect(challenge.resets).toBe(2)
  })

  it("asks the visitor to refresh the choices on a documented 400 without leaking its reason", async () => {
    await create()
    fill()

    const pending = page.submitQuote()
    await settle()
    http
      .expectOne(url)
      .flush({ mensaje: "idTipoServicio no visible en la web" }, { status: 400, statusText: "" })
    await pending
    await settle()
    fixture.detectChanges()

    expect(page.status()).toBe("error")
    expect(page.message()).toMatch(/refresh the service options/i)
    expect(page.message()).not.toMatch(/idTipoServicio|no visible en la web/)
    expect(page.offerCatalogRefresh()).toBe(true)
    // A 400 is a client outcome, never a licence for an automatic replay or refresh.
    http.expectNone(url)
    http.expectNone(typesUrl)

    // The offered action is the read that can fix the choice, never a second capture.
    const refresh = Array.from(
      fixture.nativeElement.querySelectorAll("button[type='button']") as HTMLButtonElement[]
    ).find(button => (button.textContent ?? "").includes("Refresh the service options"))
    refresh?.click()
    await settle()
    http.expectOne(typesUrl).flush(catalog, { status: 200, statusText: "OK" })
    await settle()
    fixture.detectChanges()

    expect(page.offerCatalogRefresh()).toBe(false)
    expect(page.catalogStatus()).toBe("ready")
    http.expectNone(url)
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
    http.expectNone(typesUrl)
    expect(page.status()).toBe("error")
    expect(page.message()).toMatch(/not sent/i)
  })
})

/**
 * T5/S3: an accepted request leaves the form behind.
 *
 * The submitted form must not stay on screen as a page the visitor can post again, so the accepted
 * instance navigates to its own confirmation page and replaces the history entry. The accepted
 * instance is spent either way: a pending or failed navigation can only offer that page as a link.
 */
describe("LandingQuotePage confirmation navigation", () => {
  let fixture: ComponentFixture<LandingQuotePage>
  let page: LandingQuotePage
  let http: HttpTestingController
  let challenge: FakeChallenge
  let router: Router
  let location: SpyLocation

  const create = async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: "browser" },
        { provide: API_URL, useValue: origin },
        provideLocationMocks(),
        provideRouter(
          [{ path: PUBLIC_QUOTE_THANKS_PATH, component: LandingQuoteThanksPage }],
          withDisabledInitialNavigation()
        )
      ]
    })
    TestBed.overrideComponent(LandingQuotePage, {
      set: { providers: [{ provide: TurnstileChallenge, useValue: challenge }] }
    })
    fixture = TestBed.createComponent(LandingQuotePage)
    page = fixture.componentInstance
    http = TestBed.inject(HttpTestingController)
    router = TestBed.inject(Router)
    location = TestBed.inject(Location) as SpyLocation
    fixture.detectChanges()
    await settle()
    http.expectOne(typesUrl).flush(catalog, { status: 200, statusText: "OK" })
    await settle()
  }

  const fill = () =>
    page.quoteModel.set({
      zip: "33572",
      serviceTypeId: "4",
      homeSize: "Under 1,000 sq ft",
      preferredDay: "2026-05-08",
      name: "Ada Lovelace",
      phone: "8139990059",
      email: "ada@example.com"
    })

  const accept = async () => {
    const pending = page.submitQuote()
    await settle()
    http.expectOne(url).flush(null, { status: 202, statusText: "Accepted" })
    await pending
    await settle()
  }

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

  it("replaces the submitted form with its confirmation page after a validated 202", async () => {
    await create()
    fill()
    const navigate = vi.spyOn(router, "navigateByUrl")

    await accept()

    expect(navigate).toHaveBeenCalledWith(`/${PUBLIC_QUOTE_THANKS_PATH}`, { replaceUrl: true })
    expect(router.url).toBe(`/${PUBLIC_QUOTE_THANKS_PATH}`)
    // Replaced, not pushed: going back must not return to the form that was already sent.
    expect(location.urlChanges).toEqual([`replace: /${PUBLIC_QUOTE_THANKS_PATH}`])
    expect(page.accepted()).toBe(true)
  })

  it("never posts again while the confirmation navigation is still pending", async () => {
    await create()
    fill()
    vi.spyOn(router, "navigateByUrl").mockReturnValue(new Promise<boolean>(() => {}))

    await accept()

    expect(page.accepted()).toBe(true)
    expect(await page.submitQuote()).toBe(false)
    http.expectNone(url)
    expect(challenge.resets).toBe(1)
  })

  it("keeps the accepted form spent when the confirmation navigation is rejected", async () => {
    await create()
    fill()
    vi.spyOn(router, "navigateByUrl").mockImplementation(() =>
      Promise.reject(new Error("Navigation failed"))
    )

    await accept()

    expect(page.accepted()).toBe(true)
    expect(await page.submitQuote()).toBe(false)
    http.expectNone(url)

    fixture.detectChanges()
    const fallback = fixture.nativeElement.querySelector(
      `a[href="/${PUBLIC_QUOTE_THANKS_PATH}"]`
    ) as HTMLAnchorElement | null
    const submit = fixture.nativeElement.querySelector(
      'button[type="submit"]'
    ) as HTMLButtonElement | null

    // The confirmation is still reachable, and nothing on the page can post the request again.
    expect(fallback?.textContent).toBeTruthy()
    expect(submit?.disabled).toBe(true)
  })

  it("neither navigates nor loses the draft when the submission fails", async () => {
    await create()
    fill()
    const navigate = vi.spyOn(router, "navigateByUrl")

    const pending = page.submitQuote()
    await settle()
    http.expectOne(url).flush({ mensaje: "no disponible" }, { status: 503, statusText: "" })
    await pending
    await settle()

    expect(navigate).not.toHaveBeenCalled()
    expect(router.url).toBe("/")
    expect(location.urlChanges).toEqual([])
    expect(page.status()).toBe("error")
    expect(page.quoteModel().email).toBe("ada@example.com")
    expect(page.quoteModel().serviceTypeId).toBe("4")
  })
})
