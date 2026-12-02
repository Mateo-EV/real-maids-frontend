import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { PLATFORM_ID, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { BehaviorSubject } from "rxjs"
import { afterEach, describe, expect, it } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { provideDashboardReads } from "../../../dashboard.providers"
import { DashboardPage } from "./dashboard-page"

/**
 * T8/S1: the P02 dashboard speaks the language the admin session applies, and keeps the authored
 * Spanish when no scope carries a verified session. The read, date-window and figure behaviour is
 * pinned by `dashboard-page.spec.ts`; this file only watches copy.
 */
const endpoint = "https://api.example.test/api/dashboard"

const wire = () => ({
  generadoEn: "2026-02-11T09:15:00-05:00",
  actual: {
    ordenesPorEstado: { PENDIENTE: 2, PROGRAMADA: 5 },
    serviciosHoy: 6,
    serviciosProximos7Dias: 21,
    ordenesSinProgramar: 4,
    solicitudesPorAtender: 3,
    atencionesAbiertas: 1,
    serviciosPorDia: [
      { fecha: "2026-02-10", servicios: 4 },
      { fecha: "2026-02-11", servicios: 6 }
    ],
    cargaProximos7Dias: [{ idPersonal: 7, nombre: "Ana Torres", servicios: 11, horas: 38.5 }]
  },
  periodo: {
    desde: "2026-01-12",
    hasta: "2026-02-11",
    solicitudesRegistradas: 24,
    ordenesCreadas: 19,
    ordenesCompletadas: 17,
    ordenesCanceladas: 2,
    tasaCumplimiento: 89.47,
    montoCompletado: 12500.5,
    quejas: 1
  }
})

/** `language === undefined` installs no scope: the root default reports no verified session. */
async function setup(language?: ReturnType<typeof signal<AppLocale>>) {
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Caller", "caller@example.test", null, 4102444800000, 19)
  )
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideDashboardReads(),
      provideRouter([{ path: "dashboard", component: DashboardPage }]),
      { provide: API_URL, useValue: "https://api.example.test" },
      { provide: PLATFORM_ID, useValue: "browser" },
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session.asObservable() } },
      ...(language ? provideLocaleScope(() => () => language()) : [])
    ]
  })
  const harness = await RouterTestingHarness.create("/dashboard")
  const http = TestBed.inject(HttpTestingController)
  const element = harness.routeNativeElement!
  const settle = async () => {
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }
  const read = () => {
    const pending = http.expectOne(candidate => candidate.url === endpoint)
    return pending
  }
  const text = () => element.textContent?.replace(/\s+/g, " ").trim() ?? ""
  const cards = () =>
    Array.from(element.querySelectorAll("section[hlmCard] > header"), header => ({
      title: header.querySelector("h2")?.textContent?.trim() ?? "",
      description: header.querySelector("h2 + p")?.textContent?.replace(/\s+/g, " ").trim() ?? ""
    }))
  return { harness, http, element, settle, read, text, cards }
}

afterEach(() => {
  try {
    TestBed.inject(HttpTestingController, null)?.verify()
  } finally {
    TestBed.resetTestingModule()
  }
})

describe("DashboardPage localization", () => {
  it("renders its own copy in the language of the loaded session", async () => {
    const page = await setup(signal<AppLocale>("en"))
    page.read().flush(wire())
    await page.settle()

    expect(page.element.querySelector("h1#dashboard-title")?.textContent?.trim()).toBe(
      "Operational dashboard"
    )
    expect(page.text()).toContain("Summary of services, orders and requests.")
    expect(page.text()).toContain("Data generated on")

    // Card headings and their descriptions, in the order the page renders them.
    expect(page.cards().map(card => card.title)).toEqual([
      "Current status",
      "Activity for the period",
      "Services per day",
      "Orders by status",
      "Team workload"
    ])
    expect(page.cards()[0].description).toBe("Operational state, independent of the date filter.")
    expect(page.text()).toContain("Displayed period:")

    // Accessible names of the two labelled charts are copy as well.
    const chartLabels = Array.from(
      page.element.querySelectorAll<HTMLElement>(
        "app-dashboard-columns > ol, app-dashboard-bars > ul"
      )
    ).map(chart => chart.getAttribute("aria-label"))
    expect(chartLabels).toEqual([
      "Services per day in the returned period",
      "Orders by status",
      "Team workload over the next 7 days"
    ])

    // The metric labels are copy; the supplied figures and backend values stay literal.
    expect(page.text()).toContain("Services today")
    expect(page.text()).toContain("Compliance rate")
    expect(page.element.textContent).toContain("12500.5")
    expect(page.element.textContent).toContain("89.47")
    expect(page.element.querySelector('[data-bar="PENDIENTE"]')?.textContent).toContain("PENDIENTE")
    expect(page.element.querySelector('[data-bar="7"]')?.textContent).toContain("Ana Torres")
    expect(page.element.querySelector('[data-column="2026-02-11"]')?.textContent).toContain(
      "2026-02-11: 6 services"
    )
    // Authored labels of the shared date controls travel translated from the page.
    const labels = Array.from(page.element.querySelectorAll("label")).map(label =>
      label.textContent?.trim()
    )
    expect(labels).toEqual(["From", "To"])
  })

  it("reports a denied read and a refused window in the same language", async () => {
    const page = await setup(signal<AppLocale>("en"))
    page.read().flush({ message: "denied" }, { status: 403, statusText: "Forbidden" })
    await page.settle()

    const alert = page.element.querySelector('[role="alert"]')?.textContent ?? ""
    expect(alert).toContain("You do not have permission to view the operational dashboard")
    expect(alert).toContain("DASHBOARD_LEER")
    expect(alert).not.toContain("No tenés permiso")
    expect(page.element.querySelectorAll("[data-kpi]")).toHaveLength(0)
  })

  it("re-renders the confirmed language change without reading again", async () => {
    const language = signal<AppLocale>("es")
    const page = await setup(language)
    page.read().flush(wire())
    await page.settle()
    expect(page.element.querySelector("h1#dashboard-title")?.textContent?.trim()).toBe(
      "Panel operativo"
    )

    language.set("en")
    await page.settle()
    expect(page.element.querySelector("h1#dashboard-title")?.textContent?.trim()).toBe(
      "Operational dashboard"
    )
    expect(page.text()).toContain("Services today")
    // A locale change is presentation only: the verified board is reused, not re-read.
    page.http.expectNone(candidate => candidate.url === endpoint)
    expect(page.element.textContent).toContain("12500.5")
  })

  it("keeps the authored Spanish when no scope carries a verified session", async () => {
    const page = await setup()
    page.read().flush(wire())
    await page.settle()

    expect(page.element.querySelector("h1#dashboard-title")?.textContent?.trim()).toBe(
      "Panel operativo"
    )
    expect(page.cards()[1].title).toBe("Actividad del período")
  })
})
