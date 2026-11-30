import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { Component, PLATFORM_ID, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { PRESERVE_API_CONFLICT } from "@/app/core/http/api-conflict-context"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { provideOperationsRequestReads } from "../../../operations.providers"
import { OrderEvidence } from "./order-evidence"
import { evidenceApi, evidenceMetadataDto, syntheticJpeg, url } from "./order-evidence.testing"

@Component({
  selector: "app-test-order-evidence-host",
  imports: [OrderEvidence],
  template: `<app-order-evidence [orderId]="orderId()" />`
})
class EvidenceHost {
  readonly orderId = signal(17)
}

type Kind = "INICIO" | "FIN"
const label = (kind: Kind) => (kind === "INICIO" ? "inicio" : "fin")
const objectUrls = globalThis.URL as {
  createObjectURL?: (blob: Blob) => string
  revokeObjectURL?: (value: string) => void
}
let created: string[] = []
let revoked: string[] = []

beforeEach(() => {
  created = []
  revoked = []
  objectUrls.createObjectURL = () => {
    const value = `blob:evidence-${created.length + 1}`
    created.push(value)
    return value
  }
  objectUrls.revokeObjectURL = value => revoked.push(value)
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

// T4 S1/S3: public DOM + real use case/repository/source/HTTP. Never backend ACL or browser proof.
async function setup(options: { server?: boolean } = {}) {
  TestBed.configureTestingModule({
    imports: [EvidenceHost],
    providers: [
      provideOperationsRequestReads(),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: PLATFORM_ID, useValue: options.server ? "server" : "browser" },
      { provide: API_URL, useValue: "https://api.example.test" }
    ]
  })
  const http = TestBed.inject(HttpTestingController)
  const fixture = TestBed.createComponent(EvidenceHost)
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
    expect(request.request.params.keys()).toEqual([])
    expect(request.request.transferCache).toBe(false)
    expect(request.request.context.get(PRESERVE_API_CONFLICT)).toBe(true)
    return request
  }
  const button = (pattern: RegExp) => {
    const found = Array.from(element().querySelectorAll<HTMLButtonElement>("button")).find(item =>
      pattern.test(item.textContent ?? "")
    )
    expect(found, `Visible button ${pattern}`).toBeDefined()
    return found!
  }
  const photoButton = (kind: Kind, action: "ver" | "ocultar") => {
    const found = Array.from(element().querySelectorAll<HTMLButtonElement>("button")).find(item =>
      new RegExp(`${action} foto de ${label(kind)}`, "i").test(
        item.getAttribute("aria-label") ?? ""
      )
    )
    expect(found, `Explicit ${action} action for ${kind}`).toBeDefined()
    return found!
  }
  const click = async (target: HTMLButtonElement) => {
    expect(target.disabled).toBe(false)
    target.click()
    await settle()
  }
  const disclosure = () => {
    const details = element().querySelector<HTMLDetailsElement>("details")
    expect(details, "Native evidence disclosure").not.toBeNull()
    return details!
  }
  const toggle = async (open: boolean) => {
    const details = disclosure()
    details.open = open
    details.dispatchEvent(new Event("toggle"))
    await settle()
  }
  const openEvidence = () => toggle(true)
  const uploader = (kind: Kind) => {
    const article = Array.from(element().querySelectorAll("article")).find(item =>
      new RegExp(label(kind), "i").test(item.querySelector("span")?.textContent ?? "")
    )
    expect(article, `Evidence row for ${kind}`).toBeDefined()
    const term = Array.from(article!.querySelectorAll("dt")).find(item =>
      /subido por/i.test(item.textContent ?? "")
    )
    expect(term, "Visible uploader field").toBeDefined()
    return term!.nextElementSibling?.textContent ?? "missing"
  }
  return {
    http,
    fixture,
    settle,
    element,
    text,
    listRead,
    button,
    photoButton,
    click,
    disclosure,
    toggle,
    openEvidence,
    uploader
  }
}

describe("WP7 T4 order photo evidence viewer (S1, S3)", () => {
  it("reads nothing until the operator opens the disclosure, then renders the supplied stage, uploader and UTC instant", async () => {
    const app = await setup()
    expect(app.disclosure().open).toBe(false)
    app.http.expectNone(`${evidenceApi}/17/evidencias`)
    app.http.expectNone(url(17, "INICIO"))
    app.http.expectNone(url(17, "FIN"))
    await app.openEvidence()
    const read = app.listRead()
    expect(app.text()).toMatch(/cargando evidencias/i)
    // Metadata never drags the bytes: images wait for an explicit user action.
    app.http.expectNone(url(17, "INICIO"))
    app.http.expectNone(url(17, "FIN"))
    read.flush(evidenceMetadataDto())
    await app.settle()
    expect(app.text()).toMatch(/inicio/i)
    expect(app.text()).toMatch(/fin/i)
    expect(app.text()).toContain("Ana Torres")
    expect(app.text()).toContain("2026-09-01T17:05:00.000Z")
    expect(app.text()).toContain("2026-09-01T21:30:00.000Z")
    // A null uploader is the documented absence, never an invented name.
    expect(app.text()).toMatch(/no registrado/i)
    expect(app.element().querySelector("img")).toBeNull()
    expect(created).toEqual([])
  })

  it("renders a blank or whitespace-only uploader as the documented absence", async () => {
    const app = await setup()
    await app.openEvidence()
    const [start, finish] = evidenceMetadataDto()
    app.listRead().flush([
      { ...start, subidoPor: "" },
      { ...finish, subidoPor: "   " }
    ])
    await app.settle()
    // Blank is the documented absence, never an empty field.
    expect(app.uploader("INICIO").trim()).toBe("No registrado")
    expect(app.uploader("FIN").trim()).toBe("No registrado")
  })

  it("preserves a supplied nonblank uploader verbatim", async () => {
    const app = await setup()
    await app.openEvidence()
    const [start] = evidenceMetadataDto()
    app.listRead().flush([{ ...start, subidoPor: "Ana  Torres" }])
    await app.settle()
    // A supplied name is not rewritten, trimmed or turned into an absence.
    expect(app.uploader("INICIO").trim()).toBe("Ana  Torres")
  })

  it("shows a verified empty state without fabricating evidence", async () => {
    const app = await setup()
    await app.openEvidence()
    app.listRead().flush([])
    await app.settle()
    expect(app.text()).toMatch(/no se registraron fotos/i)
    // No row, no open action and no image may be fabricated from an empty verified page.
    expect(app.element().querySelector("article")).toBeNull()
    expect(app.element().querySelector("img")).toBeNull()
  })

  it("keeps the panel in a retryable error state and retries with exactly one read", async () => {
    const app = await setup()
    await app.openEvidence()
    app.listRead().flush("boom", { status: 500, statusText: "Server Error" })
    await app.settle()
    expect(app.text()).toMatch(/no se pudieron cargar las evidencias/i)
    expect(app.text()).not.toMatch(/no se registraron fotos/i)
    await app.click(app.button(/reintentar/i))
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    expect(app.text()).toContain("Ana Torres")
    expect(app.text()).not.toMatch(/no se pudieron cargar/i)
  })

  it("treats a 403 as authoritative and clears the denial only after an authorized read", async () => {
    const app = await setup()
    await app.openEvidence()
    app.listRead().flush("denied", { status: 403, statusText: "Forbidden" })
    await app.settle()
    expect(app.text()).toMatch(/no tienes permiso para consultar las evidencias/i)
    expect(app.text()).not.toMatch(/no se registraron fotos/i)
    await app.click(app.button(/reintentar/i))
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    expect(app.text()).not.toMatch(/no tienes permiso/i)
    expect(app.text()).toContain("Ana Torres")
  })

  it("loads bytes only after an explicit open action and revokes the object URL on close", async () => {
    const app = await setup()
    await app.openEvidence()
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    expect(created).toEqual([])
    await app.click(app.photoButton("INICIO", "ver"))
    const bytes = app.http.expectOne(url(17, "INICIO"))
    expect(bytes.request.method).toBe("GET")
    expect(bytes.request.responseType).toBe("blob")
    expect(bytes.request.params.keys()).toEqual([])
    expect(bytes.request.transferCache).toBe(false)
    expect(bytes.request.context.get(PRESERVE_API_CONFLICT)).toBe(true)
    expect(app.text()).toMatch(/cargando foto/i)
    bytes.flush(syntheticJpeg(), { headers: { "Content-Type": "image/jpeg" } })
    await app.settle()
    const image = app.element().querySelector("img")
    expect(image).not.toBeNull()
    expect(image!.getAttribute("src")).toBe("blob:evidence-1")
    expect(revoked).toEqual([])
    await app.click(app.photoButton("INICIO", "ocultar"))
    expect(app.element().querySelector("img")).toBeNull()
    expect(revoked).toEqual(["blob:evidence-1"])
  })

  it("revokes object URLs on destruction and never adopts a completion after it", async () => {
    const app = await setup()
    await app.openEvidence()
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    await app.click(app.photoButton("INICIO", "ver"))
    app.http
      .expectOne(url(17, "INICIO"))
      .flush(syntheticJpeg(), { headers: { "Content-Type": "image/jpeg" } })
    await app.settle()
    expect(created).toEqual(["blob:evidence-1"])
    await app.click(app.photoButton("FIN", "ver"))
    const pending = app.http.expectOne(url(17, "FIN"))
    app.fixture.destroy()
    expect(revoked).toEqual(["blob:evidence-1"])
    // The in-flight read is cancelled at the transport, so the closed panel cannot acquire a preview.
    expect(pending.cancelled).toBe(true)
    expect(created).toEqual(["blob:evidence-1"])
    expect(revoked).toEqual(["blob:evidence-1"])
  })

  it("drops the verified list and every preview when the bytes read answers 403", async () => {
    const app = await setup()
    await app.openEvidence()
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    await app.click(app.photoButton("INICIO", "ver"))
    app.http
      .expectOne(url(17, "INICIO"))
      .flush(syntheticJpeg(), { headers: { "Content-Type": "image/jpeg" } })
    await app.settle()
    expect(app.element().querySelector("img")).not.toBeNull()
    await app.click(app.photoButton("FIN", "ver"))
    app.http.expectOne(url(17, "FIN")).flush(new Blob(["denied"], { type: "text/plain" }), {
      status: 403,
      statusText: "Forbidden"
    })
    await app.settle()
    expect(app.text()).toMatch(/no tienes permiso para consultar las evidencias/i)
    expect(app.text()).not.toContain("Ana Torres")
    expect(app.element().querySelector("img")).toBeNull()
    expect(revoked).toEqual(["blob:evidence-1"])
  })

  it("fences a still pending image completion once a denial is authoritative", async () => {
    const app = await setup()
    await app.openEvidence()
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    await app.click(app.photoButton("INICIO", "ver"))
    const inicio = app.http.expectOne(url(17, "INICIO"))
    await app.click(app.photoButton("FIN", "ver"))
    app.http.expectOne(url(17, "FIN")).flush(new Blob(["denied"], { type: "text/plain" }), {
      status: 403,
      statusText: "Forbidden"
    })
    await app.settle()
    // The denial fences the still pending read instead of letting it attach a later preview.
    expect(inicio.cancelled).toBe(true)
    expect(app.element().querySelector("img")).toBeNull()
    expect(created).toEqual([])
    expect(revoked).toEqual([])
    expect(app.text()).toMatch(/no tienes permiso para consultar las evidencias/i)
  })

  it("rejects a metadata response that does not match the documented shape", async () => {
    const app = await setup()
    await app.openEvidence()
    const [first] = evidenceMetadataDto()
    app.listRead().flush([first, { ...first, idEvidencia: 33 }])
    await app.settle()
    expect(app.text()).toMatch(/no es válida/i)
    expect(app.text()).not.toContain("Ana Torres")
    await app.click(app.button(/reintentar/i))
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    expect(app.text()).toContain("Ana Torres")
  })

  it("collapses without reading again, releasing the preview, and reads once more when reopened", async () => {
    const app = await setup()
    await app.openEvidence()
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    await app.click(app.photoButton("INICIO", "ver"))
    app.http
      .expectOne(url(17, "INICIO"))
      .flush(syntheticJpeg(), { headers: { "Content-Type": "image/jpeg" } })
    await app.settle()
    expect(app.element().querySelector("img")).not.toBeNull()
    await app.toggle(false)
    expect(revoked).toEqual(["blob:evidence-1"])
    expect(app.element().querySelector("img")).toBeNull()
    expect(app.text()).not.toContain("Ana Torres")
    app.http.expectNone(`${evidenceApi}/17/evidencias`)
    await app.openEvidence()
    app.listRead().flush(evidenceMetadataDto())
    await app.settle()
    expect(app.text()).toContain("Ana Torres")
  })

  it("dispatches no evidence read on the server platform", async () => {
    const app = await setup({ server: true })
    await app.openEvidence()
    app.http.expectNone(`${evidenceApi}/17/evidencias`)
    app.http.expectNone(url(17, "INICIO"))
    app.http.expectNone(url(17, "FIN"))
    expect(app.text()).not.toMatch(/no se registraron fotos/i)
    expect(app.text()).not.toMatch(/cargando evidencias/i)
  })
})
