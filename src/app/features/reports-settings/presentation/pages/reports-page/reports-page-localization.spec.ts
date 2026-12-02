import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { PLATFORM_ID, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { HotToastService } from "@ngxpert/hot-toast"
import { BehaviorSubject } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { provideReportsSettingsReads } from "../../../reports-settings.providers"
import { ReportsPage } from "./reports-page"

/**
 * T8/S1: the reports screen speaks the language the admin session applies, and keeps the authored
 * Spanish when no scope carries a verified session. The generation/download effects and paging are
 * pinned by `reports-page.spec.ts` and `reports-page-csv.spec.ts`; this file only watches copy.
 */
const base = "https://api.example.test"
const catalogUrl = `${base}/api/reportes`
const historyUrl = `${base}/api/reportes/generados`

const catalogWire = () => [
  { tipo: "CLIENTES", titulo: "Clientes", descripcion: "Actividad de clientes" }
]

const tableWire = () => ({
  tipo: "CLIENTES",
  titulo: "Clientes",
  desde: "2026-01-01",
  hasta: "2026-01-31",
  generadoEn: "2026-02-11T09:15:00-05:00",
  columnas: ["Cliente", "Servicios", "Activo"],
  filas: [
    ["Ana", 3, true],
    [null, 0, false]
  ]
})

const historyWire = () => ({
  contenido: Array.from({ length: 20 }, (_, index) => ({
    idReporte: index + 1,
    tipo: "CLIENTES",
    formato: "JSON",
    parametros: "desde=2026-01-01",
    usuario: "Caller",
    fechaGeneracion: "2026-02-11T09:15:00-05:00"
  })),
  pagina: 0,
  tamanio: 20,
  totalElementos: 42,
  totalPaginas: 3
})

/** `language === undefined` installs no scope: the root default reports no verified session. */
async function setup(language?: ReturnType<typeof signal<AppLocale>>) {
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Caller", "caller@example.test", null, 4102444800000, 19)
  )
  const success = vi.fn()
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideReportsSettingsReads(),
      provideRouter([{ path: "reports", component: ReportsPage }]),
      { provide: API_URL, useValue: base },
      { provide: PLATFORM_ID, useValue: "browser" },
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session.asObservable() } },
      { provide: HotToastService, useValue: { success } },
      ...(language ? provideLocaleScope(() => () => language()) : [])
    ]
  })
  const harness = await RouterTestingHarness.create("/reports")
  const http = TestBed.inject(HttpTestingController)
  const element = harness.routeNativeElement!
  const settle = async () => {
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }
  await settle()
  const pending = (url: string) => http.expectOne(request => request.url === url)
  const click = async (label: string) => {
    const button = Array.from(element.querySelectorAll<HTMLButtonElement>("button")).find(
      item => item.getAttribute("aria-label") === label || item.textContent?.trim() === label
    )
    expect(button, label).toBeDefined()
    button!.click()
    await settle()
    return button!
  }
  const select = async (value: string) => {
    const control = element.querySelector<HTMLSelectElement>("select#report-type")
    expect(control, "Missing type select").not.toBeNull()
    control!.value = value
    control!.dispatchEvent(new Event("change", { bubbles: true }))
    await settle()
  }
  const text = () => element.textContent?.replace(/\s+/g, " ").trim() ?? ""
  const range = () => element.querySelector("[data-history-range]")?.textContent?.trim() ?? ""
  const page = () => harness.routeDebugElement!.injector.get(ReportsPage)
  return { harness, http, element, success, settle, pending, click, select, text, range, page }
}

afterEach(() => {
  try {
    TestBed.inject(HttpTestingController, null)?.verify()
  } finally {
    TestBed.resetTestingModule()
  }
})

describe("ReportsPage localization", () => {
  it("renders both frames, their controls and the history in the session language", async () => {
    const page = await setup(signal<AppLocale>("en"))
    page.pending(catalogUrl).flush(catalogWire())
    page.pending(historyUrl).flush(historyWire())
    await page.settle()

    expect(page.text()).toContain("Generated report")
    expect(page.text()).toContain("Generated report history")
    expect(page.text()).toContain("Generate")
    expect(page.text()).toContain("Download CSV")
    expect(page.text()).toContain("Refresh history")
    expect(page.text()).toContain(
      "Leave the dates blank to use the server default period. A period is from/to inclusive."
    )

    // The shared date/type controls take their authored labels from the page.
    const labels = Array.from(page.element.querySelectorAll("label")).map(label =>
      label.textContent?.trim()
    )
    expect(labels).toEqual(["Report type", "From", "To"])
    const select = page.element.querySelector("select#report-type")
    expect(select?.querySelector("option")?.textContent?.trim()).toBe("Choose a type")

    // History table headers are copy; the served rows and the range are supplied text.
    const headers = Array.from(page.element.querySelectorAll("table thead th")).map(header =>
      header.textContent?.trim()
    )
    expect(headers).toEqual(["Type", "Format", "Parameters", "User", "Generated"])
    expect(page.range()).toBe("Showing 1–20 of 42")
    expect(page.element.querySelector("[data-history-id]")?.textContent).toContain("CLIENTES")
    expect(page.element.querySelector("[data-history-id]")?.textContent).toContain("Caller")
  })

  it("keeps the confirmed generation feedback and the report in the session language", async () => {
    const page = await setup(signal<AppLocale>("en"))
    page.pending(catalogUrl).flush(catalogWire())
    page.pending(historyUrl).flush(historyWire())
    await page.settle()

    await page.select("CLIENTES")
    await page.click("Generate")
    page.pending(`${catalogUrl}/CLIENTES`).flush(tableWire())
    await page.settle()
    page.pending(historyUrl).flush(historyWire())
    await page.settle()

    expect(page.success).toHaveBeenCalledWith('Report "Clientes" generated successfully.')
    expect(page.text()).toContain("Clientes · period returned by the server:")
    // Supplied columns and cells are printed literally, including the explicit null.
    const headers = Array.from(page.element.querySelectorAll("[data-report-table] thead th")).map(
      header => header.textContent?.trim()
    )
    expect(headers).toEqual(["Cliente", "Servicios", "Activo"])
    expect(page.element.querySelector('[data-report-cell="empty"]')?.textContent?.trim()).toBe("—")
  })

  it("reports a denied catalogue and a refused period in the session language", async () => {
    const page = await setup(signal<AppLocale>("en"))
    page.pending(catalogUrl).flush({ message: "denied" }, { status: 403, statusText: "Forbidden" })
    page.pending(historyUrl).flush(historyWire())
    await page.settle()

    const alert = page.element.querySelector('[role="alert"]')?.textContent ?? ""
    expect(alert).toContain("You do not have permission to view or generate reports")
    expect(alert).toContain("REPORTE_LEER")
    expect(page.text()).toContain("Retry report types")

    const from = page.element.querySelector<HTMLInputElement>("input#report-from")!
    // Native date controls refuse impossible days, so the typed value is fed straight to the page.
    page.page().setPeriodDate({ id: "report-from", value: "2026-02-30" })
    await page.settle()
    expect(from.value).toBe("")
    expect(page.text()).toContain(
      "The chosen period is not valid: use real dates and a start date that is not after the end date."
    )
  })

  it("re-renders the confirmed language change without reading again", async () => {
    const language = signal<AppLocale>("es")
    const page = await setup(language)
    page.pending(catalogUrl).flush(catalogWire())
    page.pending(historyUrl).flush(historyWire())
    await page.settle()
    expect(page.text()).toContain("Reporte generado")
    expect(page.range()).toBe("Mostrando 1–20 de 42")

    language.set("en")
    await page.settle()
    expect(page.text()).toContain("Generated report")
    expect(page.range()).toBe("Showing 1–20 of 42")
    // A locale change is presentation only: neither the catalogue nor the history is re-read.
    page.http.expectNone(request => request.url === catalogUrl)
    page.http.expectNone(request => request.url === historyUrl)
  })
})
