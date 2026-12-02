import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { Component, PLATFORM_ID, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { provideOperationsRequestReads } from "../../../operations.providers"
import { OrderEvidence } from "./order-evidence"
import { evidenceApi, evidenceMetadataDto, syntheticJpeg, url } from "./order-evidence.testing"

// T7/S1: the authored copy of the order evidence panel resolves through the flow-owned catalog and
// the `LocaleScope` the admin shell installs. Supplied evidence metadata stays literal, and no
// backend text is printed.
@Component({
  selector: "app-test-order-evidence-locale-host",
  imports: [OrderEvidence],
  template: `<app-order-evidence [orderId]="17" />`
})
class LocaleHost {}

const objectUrls = globalThis.URL as {
  createObjectURL?: (blob: Blob) => string
  revokeObjectURL?: (value: string) => void
}
let created: string[] = []

beforeEach(() => {
  created = []
  objectUrls.createObjectURL = () => {
    const value = `blob:evidence-locale-${created.length + 1}`
    created.push(value)
    return value
  }
  objectUrls.revokeObjectURL = () => undefined
})

afterEach(() => {
  try {
    TestBed.inject(HttpTestingController).verify()
  } finally {
    delete objectUrls.createObjectURL
    delete objectUrls.revokeObjectURL
    vi.restoreAllMocks()
  }
})

async function setup(initial: AppLocale = "en") {
  TestBed.resetTestingModule()
  const locale = signal<AppLocale>(initial)
  TestBed.configureTestingModule({
    imports: [LocaleHost],
    providers: [
      provideOperationsRequestReads(),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideLocaleScope(() => () => locale()),
      { provide: PLATFORM_ID, useValue: "browser" },
      { provide: API_URL, useValue: "https://api.example.test" }
    ]
  })
  const http = TestBed.inject(HttpTestingController)
  const fixture = TestBed.createComponent(LocaleHost)
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  await settle()
  const element = () => fixture.nativeElement as HTMLElement
  const text = () => element().textContent ?? ""
  const listRead = () => {
    const request = http.expectOne(`${evidenceApi}/17/evidencias`)
    expect(request.request.method).toBe("GET")
    return request
  }
  const details = () => {
    const found = element().querySelector<HTMLDetailsElement>("details")
    expect(found, "Native evidence disclosure").not.toBeNull()
    return found!
  }
  const toggle = async (open: boolean) => {
    const disclosure = details()
    disclosure.open = open
    disclosure.dispatchEvent(new Event("toggle"))
    await settle()
  }
  const open = () => toggle(true)
  const button = (pattern: RegExp) => {
    const found = Array.from(element().querySelectorAll<HTMLButtonElement>("button")).find(item =>
      pattern.test((item.textContent ?? "").trim())
    )
    expect(found, `Visible button ${pattern}`).toBeDefined()
    return found!
  }
  const photoButton = () => {
    const found = Array.from(element().querySelectorAll<HTMLButtonElement>("button")).find(item =>
      /foto|photo/i.test(item.getAttribute("aria-label") ?? "")
    )
    expect(found, "Explicit photo action").toBeDefined()
    return found!
  }
  const spinnerLabel = () =>
    element().querySelector("hlm-spinner")?.getAttribute("aria-label") ?? "missing"
  const click = async (target: HTMLButtonElement) => {
    expect(target.disabled).toBe(false)
    target.click()
    await settle()
  }
  return {
    http,
    fixture,
    locale,
    settle,
    element,
    text,
    listRead,
    details,
    open,
    button,
    photoButton,
    spinnerLabel,
    click,
    setLocale: async (next: AppLocale) => {
      locale.set(next)
      await settle()
    }
  }
}

describe("WP7 order evidence copy (T7/S1)", () => {
  it("renders the panel copy in English when the session language is English", async () => {
    const app = await setup()
    expect(app.details().querySelector("summary")?.textContent).toContain("Evidence photos")
    expect(app.text()).not.toMatch(/fotos de evidencia/i)
    await app.open()
    const read = app.listRead()
    expect(app.text()).toContain("Loading evidence…")
    expect(app.spinnerLabel()).toBe("Loading evidence")
    read.flush(evidenceMetadataDto())
    await app.settle()
    expect(app.text()).toContain("Start (arrival)")
    expect(app.text()).toContain("End (work finished)")
    expect(app.text()).toContain("Uploaded by")
    expect(app.text()).toContain("Recorded (UTC)")
    expect(app.text()).toContain("Not recorded")
    expect(app.photoButton().textContent).toContain("Show photo")
    expect(app.photoButton().getAttribute("aria-label")).toBe("Show start photo")
    expect(app.text()).not.toMatch(/subido por/i)
    expect(app.text()).not.toMatch(/no registrado/i)
  })

  it("keeps the supplied evidence metadata literal in an English session", async () => {
    const app = await setup()
    await app.open()
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    expect(app.text()).toContain("Ana Torres")
    expect(app.text()).toContain("2026-09-01T17:05:00.000Z")
    expect(app.text()).toContain("2026-09-01T21:30:00.000Z")
  })

  it("renders a verified empty panel in English", async () => {
    const app = await setup()
    await app.open()
    app.listRead().flush([])
    await app.settle()
    expect(app.text()).toContain("No evidence photos were recorded for this order.")
    expect(app.text()).toContain(
      "The start and end photos are mandatory when the service is executed."
    )
    expect(app.text()).not.toMatch(/no se registraron fotos/i)
  })

  it("renders the permission outcome and its retry action in English", async () => {
    const app = await setup()
    await app.open()
    app.listRead().flush("denied", { status: 403, statusText: "Forbidden" })
    await app.settle()
    expect(app.text()).toContain("You do not have permission to view the evidence of this order.")
    expect(app.text()).toContain("The server decides the authorization.")
    expect(app.button(/^Retry$/).textContent).toContain("Retry")
    expect(app.text()).not.toMatch(/no tienes permiso/i)
    await app.click(app.button(/^Retry$/))
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    expect(app.text()).not.toContain("You do not have permission")
    expect(app.text()).toContain("Ana Torres")
  })

  it("resolves the photo preview labels in English and keeps the authorized blob local", async () => {
    const app = await setup()
    await app.open()
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    await app.click(app.photoButton())
    expect(app.text()).toContain("Loading photo…")
    app.http
      .expectOne(url(17, "INICIO"))
      .flush(syntheticJpeg(), { headers: { "Content-Type": "image/jpeg" } })
    await app.settle()
    const image = app.element().querySelector("img")
    expect(image).not.toBeNull()
    expect(image!.getAttribute("src")).toBe("blob:evidence-locale-1")
    expect(image!.getAttribute("alt")).toBe("Evidence photo of the start stage")
    expect(app.photoButton().textContent).toContain("Hide")
    expect(app.photoButton().getAttribute("aria-label")).toBe("Hide start photo")
  })

  it("renders the photo failure with its retry action in English", async () => {
    const app = await setup()
    await app.open()
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    await app.click(app.photoButton())
    app.http.expectOne(url(17, "INICIO")).flush(new Blob(["boom"], { type: "text/plain" }), {
      status: 500,
      statusText: "Server Error"
    })
    await app.settle()
    expect(app.text()).toContain("The photo could not be opened. Retry.")
    expect(app.button(/Retry photo/).textContent).toContain("Retry photo")
    expect(app.text()).not.toMatch(/no se pudo abrir la foto/i)
  })

  it("re-renders a stored failure in the new locale without another read", async () => {
    const app = await setup()
    await app.open()
    app.listRead().flush("boom", { status: 500, statusText: "Server Error" })
    await app.settle()
    expect(app.text()).toContain(
      "The evidence could not be loaded: the service is unavailable right now."
    )
    app.http.expectNone(`${evidenceApi}/17/evidencias`)
    await app.setLocale("es")
    expect(app.text()).toContain(
      "No se pudieron cargar las evidencias: el servicio no está disponible en este momento."
    )
    expect(app.text()).not.toContain("The evidence could not be loaded:")
    // The stored failure is re-rendered in the new locale; a locale change is not a read.
    app.http.expectNone(`${evidenceApi}/17/evidencias`)
  })

  it("keeps the authored Spanish copy when the scope reports Spanish", async () => {
    const app = await setup("es")
    expect(app.details().querySelector("summary")?.textContent).toContain("Fotos de evidencia")
    await app.open()
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    expect(app.text()).toContain("Inicio (llegada)")
    expect(app.text()).toContain("Subido por")
    expect(app.photoButton().getAttribute("aria-label")).toBe("Ver foto de inicio")
  })
})
