import { Component, PLATFORM_ID, signal } from "@angular/core"
import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { TestBed } from "@angular/core/testing"
import { By } from "@angular/platform-browser"
import { provideRouter, Router } from "@angular/router"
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
import { provideFieldOperationsReads } from "../../../field-operations.providers"
import { StaffAbsencesStore } from "../../state/staff-absences.store"
import { FieldStaffStore } from "../../state/field-staff.store"
import { StaffPage } from "../staff-page/staff-page"
import { RRHH_METRICS_REFRESH } from "./rrhh-metrics-refresh"
import { RrhhShell } from "./rrhh-shell"

const staffApi = "http://localhost:8080/api/personal"
const absenceApi = "http://localhost:8080/api/ausencias"
const deadline = 4102444800000

const staffDto = {
  idPersonal: 7,
  nombre: "Personal verificado",
  documento: "DOC-7",
  telefono: null,
  correo: null,
  idioma: "es",
  fechaIngreso: null,
  activo: true,
  idUsuario: null,
  disponibilidad: [],
  fechaCreacion: "2026-01-01T12:00:00-05:00"
}
const absenceDto = (id = 9, status = "PENDIENTE") => ({
  idAusencia: id,
  idPersonal: 21,
  nombrePersonal: "Personal 21",
  fechaInicio: "2026-04-06",
  fechaFin: "2026-04-08",
  dias: 3,
  motivo: "Viaje familiar",
  estado: status,
  observacionResolucion: null,
  fechaRegistro: "2026-04-01T10:00:00Z",
  fechaResolucion: null
})
/** The transport requires a complete page, so a one-row key still carries its one row. */
const oneRow = (totalElementos: number, item: unknown) => {
  const items = Math.min(1, Math.max(0, totalElementos))
  return {
    contenido: items ? [item] : [],
    pagina: 0,
    tamanio: 1,
    totalElementos,
    totalPaginas: Math.ceil(totalElementos / 1)
  }
}
const staffPage = (totalElementos = 0) => {
  const size = 20
  const count = Math.min(size, Math.max(0, totalElementos))
  return {
    contenido: Array.from({ length: count }, (_, index) => ({
      ...staffDto,
      idPersonal: 100 + index,
      documento: `DOC-${100 + index}`
    })),
    pagina: 0,
    tamanio: size,
    totalElementos,
    totalPaginas: Math.ceil(totalElementos / size)
  }
}
const absencePage = (totalElementos = 0, status = "PENDIENTE") => {
  const items = Math.min(1, Math.max(0, totalElementos))
  return {
    contenido: items ? [absenceDto(9, status)] : [],
    pagina: 0,
    tamanio: 1,
    totalElementos,
    totalPaginas: Math.ceil(totalElementos / 1)
  }
}

@Component({ selector: "app-absences-section", template: "<p>Cola de ausencias</p>" })
class AbsencesSection {}

interface Totals {
  total: number
  active: number
  pending: number
  approved: number
}

async function setup(
  options: { server?: boolean; url?: string; holdTotals?: boolean; locale?: () => AppLocale } = {}
) {
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Caller", "caller@example.test", null, deadline, 19)
  )
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideFieldOperationsReads(),
      provideRouter([
        {
          path: "admin/staff",
          component: RrhhShell,
          providers: options.locale ? provideLocaleScope(() => () => options.locale!()) : [],
          children: [
            { path: "", component: StaffPage },
            { path: "absences", component: AbsencesSection }
          ]
        }
      ]),
      { provide: API_URL, useValue: "http://localhost:8080" },
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session.asObservable() } },
      { provide: HotToastService, useValue: { success: vi.fn() } },
      ...(options.server ? [{ provide: PLATFORM_ID, useValue: "server" }] : [])
    ]
  })
  const harness = await RouterTestingHarness.create(options.url ?? "/admin/staff")
  const settle = async () => {
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }
  await settle()
  const element = harness.routeNativeElement!
  const http = TestBed.inject(HttpTestingController)
  const directory = (total = 0) => {
    const request = http.expectOne(
      r =>
        r.url === staffApi &&
        r.params.get("pagina") === "0" &&
        r.params.get("tamanio") === "20" &&
        r.params.get("activo") === null
    )
    expect(request.request.method).toBe("GET")
    request.flush(staffPage(total))
  }
  /** Each card owns exactly one public one-row key; nothing is summed or derived here. */
  const staffTotal = (active: boolean | undefined, totalElementos: number) => {
    const request = http.expectOne(
      r =>
        r.url === staffApi &&
        r.params.get("pagina") === "0" &&
        r.params.get("tamanio") === "1" &&
        r.params.get("busqueda") === null &&
        r.params.get("activo") === (active === undefined ? null : String(active))
    )
    expect(request.request.method).toBe("GET")
    expect(request.request.transferCache).toBe(false)
    request.flush(oneRow(totalElementos, staffDto))
  }
  const absenceTotal = (status: "PENDIENTE" | "APROBADA", totalElementos: number) => {
    const request = http.expectOne(
      r =>
        r.url === absenceApi &&
        r.params.get("pagina") === "0" &&
        r.params.get("tamanio") === "1" &&
        r.params.get("estado") === status &&
        r.params.get("idPersonal") === null &&
        r.params.get("desde") === null &&
        r.params.get("hasta") === null
    )
    expect(request.request.method).toBe("GET")
    expect(request.request.transferCache).toBe(false)
    request.flush(absencePage(totalElementos, status))
  }
  const totals = async (values: Totals = { total: 0, active: 0, pending: 0, approved: 0 }) => {
    staffTotal(undefined, values.total)
    staffTotal(true, values.active)
    absenceTotal("PENDIENTE", values.pending)
    absenceTotal("APROBADA", values.approved)
    await settle()
  }
  if (!options.holdTotals) {
    directory(0)
    await totals()
  }
  const metric = (key: string, kind: "staff" | "absence" = "staff") =>
    element.querySelector(`[data-${kind}-metric="${key}"]`)?.textContent?.trim()
  const cards = (label = "Resumen de RRHH") =>
    Array.from(element.querySelectorAll<HTMLElement>(`[aria-label="${label}"] article`))
  const click = async (label: string) => {
    const button = Array.from(element.querySelectorAll<HTMLButtonElement>("button")).find(
      item => item.getAttribute("aria-label") === label || item.textContent?.trim() === label
    )
    expect(button, label).toBeDefined()
    button!.click()
    await settle()
  }
  /** The seam is only reachable from inside the frame, exactly as the routed consumers see it. */
  const seam = () =>
    harness.routeDebugElement!.query(By.directive(StaffPage)).injector.get(RRHH_METRICS_REFRESH)
  return {
    harness,
    element,
    http,
    session,
    settle,
    directory,
    staffTotal,
    absenceTotal,
    totals,
    metric,
    cards,
    click,
    seam
  }
}

afterEach(() => {
  try {
    TestBed.inject(HttpTestingController).verify()
  } finally {
    vi.restoreAllMocks()
  }
})

// WP7 T3 / S3 (M06/RF07/HU07/P07): the persistent frame owns the four module totals.
describe("RrhhShell module totals", () => {
  it("renders four cards in the persistent frame and no Inactivos card", async () => {
    const s = await setup({
      holdTotals: true,
      url: "/admin/staff"
    })
    s.directory(0)
    await s.totals({ total: 12, active: 9, pending: 3, approved: 5 })
    expect(s.metric("total")).toBe("12")
    expect(s.metric("active")).toBe("9")
    expect(s.metric("pending", "absence")).toBe("3")
    expect(s.metric("approved", "absence")).toBe("5")
    const labels = s.cards().map(card => card.querySelector(".kpi-label")?.textContent?.trim())
    expect(labels).toEqual(["Personal", "Activos", "Ausencias pendientes", "Ausencias aprobadas"])
    // The removed card is gone from the section; the directory keeps its own active filter.
    expect(s.element.querySelector('[data-staff-metric="inactive"]')).toBeNull()
    s.http.expectNone(() => true)
  })

  it("dispatches only its own one-row queries and prints each server total untouched", async () => {
    const s = await setup({ holdTotals: true })
    s.directory(7)
    // Each card's own public key, exactly as documented; no shared or derived read is made.
    s.staffTotal(undefined, 12)
    s.staffTotal(true, 9)
    s.absenceTotal("PENDIENTE", 3)
    s.absenceTotal("APROBADA", 5)
    await s.settle()
    // A visible directory page never becomes a total, and no sum is computed client-side.
    expect(s.element.textContent).toContain("1–7 de 7")
    expect(s.metric("total")).toBe("12")
    expect(s.metric("active")).toBe("9")
    expect(s.metric("pending", "absence")).toBe("3")
    expect(s.metric("approved", "absence")).toBe("5")
    s.http.expectNone(() => true)
  })

  it("keeps a verified zero as data instead of an unverified dash", async () => {
    const s = await setup()
    expect(s.metric("total")).toBe("0")
    expect(s.metric("active")).toBe("0")
    expect(s.metric("pending", "absence")).toBe("0")
    expect(s.metric("approved", "absence")).toBe("0")
    expect(s.element.textContent).not.toContain("Estadísticas sin verificar")
    s.http.expectNone(() => true)
  })

  it("keeps the frame totals mounted and unread across tab transitions", async () => {
    const s = await setup()
    const frame = s.element.querySelector("app-rrhh-shell")
    const nav = () =>
      s.element.querySelector('app-rrhh-section-navigation nav[aria-label="Secciones de RRHH"]')!
    nav().querySelector<HTMLAnchorElement>('a[href="/admin/staff/absences"]')!.click()
    await s.settle()
    expect(TestBed.inject(Router).url).toBe("/admin/staff/absences")
    expect(s.element.querySelector("app-rrhh-shell")).toBe(frame)
    expect(s.element.querySelector("app-absences-section")?.textContent).toContain(
      "Cola de ausencias"
    )
    // The totals are siblings of the outlet: changing section re-reads none of them.
    expect(s.metric("total")).toBe("0")
    expect(s.metric("pending", "absence")).toBe("0")
    s.http.expectNone(() => true)
    nav().querySelector<HTMLAnchorElement>('a[href="/admin/staff"]')!.click()
    await s.settle()
    s.http.expectNone(() => true)
  })

  it("leaves a denied absence total unverified and retries only that card", async () => {
    const s = await setup({ holdTotals: true })
    s.directory(0)
    s.staffTotal(undefined, 12)
    s.staffTotal(true, 9)
    s.http
      .expectOne(r => r.url === absenceApi && r.params.get("estado") === "PENDIENTE")
      .flush({ mensaje: "RAW INTERNAL DETAIL" }, { status: 403, statusText: "Forbidden" })
    s.http
      .expectOne(r => r.url === absenceApi && r.params.get("estado") === "APROBADA")
      .flush({ mensaje: "RAW INTERNAL DETAIL" }, { status: 403, statusText: "Forbidden" })
    await s.settle()
    // A denial publishes no count at all: the owner's absence totals stay unverified.
    expect(s.metric("pending", "absence")).toBe("—")
    expect(s.metric("approved", "absence")).toBe("—")
    expect(s.element.textContent).not.toContain("RAW INTERNAL DETAIL")
    expect(s.metric("total")).toBe("12")
    await s.click("Reintentar Ausencias pendientes")
    // One finite forced read for that card only.
    s.absenceTotal("PENDIENTE", 4)
    await s.settle()
    expect(s.metric("pending", "absence")).toBe("4")
    expect(s.metric("approved", "absence")).toBe("—")
    expect(s.metric("total")).toBe("12")
    s.http.expectNone(() => true)
  })

  it("keeps a verified total with a stale notice when its forced refresh fails", async () => {
    const s = await setup({ holdTotals: true })
    s.directory(0)
    // Before the first settlement a card states loading and prints no unverified number.
    expect(s.element.textContent).toContain("Cargando estadísticas…")
    expect(s.metric("total")).toBe("—")
    await s.totals({ total: 12, active: 9, pending: 3, approved: 5 })
    const summary = () => s.element.querySelector('[aria-label="Resumen de RRHH"]')!
    const retryButton = () =>
      Array.from(s.element.querySelectorAll<HTMLButtonElement>("button")).find(
        item => item.textContent?.trim() === "Reintentar Personal"
      )
    s.seam().requestStaffTotalsRefresh()
    await s.settle()
    // One staff refresh fails, the other succeeds: neither card loses its own verified value.
    s.http
      .expectOne(
        r =>
          r.url === staffApi && r.params.get("tamanio") === "1" && r.params.get("activo") === null
      )
      .error(new ProgressEvent("error"))
    s.staffTotal(true, 10)
    await s.settle()
    expect(s.metric("total")).toBe("12")
    expect(s.metric("active")).toBe("10")
    expect(summary().textContent).toMatch(/pueden estar desactualizados/i)
    expect(summary().textContent).toContain("No se pudo cargar el total de Personal")
    // The failed revalidation offers one explicit retry, and the attempt replaces that control.
    retryButton()!.click()
    await s.settle()
    expect(retryButton()).toBeUndefined()
    s.staffTotal(undefined, 14)
    await s.settle()
    expect(s.metric("total")).toBe("14")
    expect(summary().textContent).not.toMatch(/pueden estar desactualizados/i)
    expect(retryButton()).toBeUndefined()
    s.http.expectNone(() => true)
  })

  it("ignores the directory filters and paging for every total", async () => {
    const s = await setup({ holdTotals: true })
    s.directory(0)
    await s.totals({ total: 12, active: 9, pending: 3, approved: 5 })
    const select = s.element.querySelector<HTMLSelectElement>("select")!
    select.value = "false"
    select.dispatchEvent(new Event("change", { bubbles: true }))
    await s.settle()
    s.http
      .expectOne(
        r =>
          r.url === staffApi &&
          r.params.get("pagina") === "0" &&
          r.params.get("tamanio") === "20" &&
          r.params.get("activo") === "false"
      )
      .flush(staffPage(0))
    await s.settle()
    // The cards keep their own keys: a directory filter dispatches no totals read.
    expect(s.metric("total")).toBe("12")
    expect(s.metric("active")).toBe("9")
    expect(s.metric("pending", "absence")).toBe("3")
    expect(s.metric("approved", "absence")).toBe("5")
    s.http.expectNone(() => true)
  })

  it("re-reads the two staff totals once through the frame seam after a confirmed registration", async () => {
    const s = await setup()
    s.seam().requestStaffTotalsRefresh()
    await s.settle()
    // Exactly the two staff keys; absence totals and the directory page are untouched.
    s.staffTotal(undefined, 13)
    s.staffTotal(true, 10)
    await s.settle()
    expect(s.metric("total")).toBe("13")
    expect(s.metric("active")).toBe("10")
    expect(s.metric("pending", "absence")).toBe("0")
    s.http.expectNone(() => true)
  })

  it("revalidates the observed absence totals once after a confirmed decision, without duplicates", async () => {
    const s = await setup()
    const store = TestBed.inject(StaffAbsencesStore)
    const write = store.setAbsenceStatus(9, { status: "APROBADA", observation: null }).subscribe()
    s.http
      .expectOne(r => r.url === `${absenceApi}/9/estado` && r.method === "PATCH")
      .flush(absenceDto(9, "APROBADA"))
    await s.settle()
    write.unsubscribe()
    // The documented write invalidation revalidates each mounted key exactly once.
    s.absenceTotal("PENDIENTE", 2)
    s.absenceTotal("APROBADA", 6)
    await s.settle()
    expect(s.metric("pending", "absence")).toBe("2")
    expect(s.metric("approved", "absence")).toBe("6")
    s.http.expectNone(() => true)
  })

  it("keeps the four verified totals rendered while unrelated staff churn overflows the registry", async () => {
    const s = await setup({
      holdTotals: true,
      url: "/admin/staff"
    })
    s.directory(0)
    await s.totals({ total: 12, active: 9, pending: 3, approved: 5 })
    const store = TestBed.inject(FieldStaffStore)
    // Twenty unrelated verified queries, one observer at a time: the bounded registry must evict
    // ordinary history, never the four keys this frame keeps pinned.
    for (let i = 0; i < 20; i++) {
      const churn = store.observeStaff({ search: `Churn-${i}` }).subscribe()
      s.http
        .expectOne(
          r =>
            r.url === staffApi &&
            r.params.get("pagina") === "0" &&
            r.params.get("tamanio") === "20" &&
            r.params.get("busqueda") === `Churn-${i}`
        )
        .flush(staffPage(0))
      churn.unsubscribe()
    }
    await s.settle()
    expect(s.metric("total")).toBe("12")
    expect(s.metric("active")).toBe("9")
    expect(s.metric("pending", "absence")).toBe("3")
    expect(s.metric("approved", "absence")).toBe("5")
    s.http.expectNone(() => true)
  })

  it("re-establishes exactly four observations on session replacement, never stacking them", async () => {
    const s = await setup()
    const replacement = AuthSession.create(
      "Replacement",
      "replacement@example.test",
      null,
      deadline + 1,
      20
    )
    s.session.next(replacement)
    await s.settle()
    s.directory(0)
    await s.totals({ total: 1, active: 1, pending: 0, approved: 1 })
    expect(s.metric("total")).toBe("1")
    s.session.next(AuthSession.create("Second", "second@example.test", null, deadline + 2, 21))
    await s.settle()
    s.directory(0)
    // A second replacement re-observes four keys, not eight: the previous view was released.
    await s.totals({ total: 2, active: 2, pending: 1, approved: 1 })
    expect(s.metric("total")).toBe("2")
    expect(s.metric("pending", "absence")).toBe("1")
    s.http.expectNone(() => true)
  })

  it("releases its observations and dispatches nothing on destruction", async () => {
    const s = await setup({ holdTotals: true })
    s.directory(0)
    const pending = s.http.match(r => r.params.get("tamanio") === "1")
    expect(pending).toHaveLength(4)
    s.harness.fixture.destroy()
    // The frame released its four mounted observations, one per card, with the component.
    expect(pending.every(request => request.cancelled)).toBe(true)
    s.http.expectNone(() => true)
  })

  it("dispatches no staff or absence read while rendering on the server", async () => {
    const s = await setup({ server: true, holdTotals: true })
    s.http.expectNone(() => true)
    // The frame still renders its four cards, but every one stays unverified on the server.
    expect(s.cards()).toHaveLength(4)
    for (const key of ["total", "active"] as const) expect(s.metric(key)).toBe("—")
    for (const key of ["pending", "approved"] as const) expect(s.metric(key, "absence")).toBe("—")
  })

  it("renders the frame copy in the verified English session", async () => {
    const s = await setup({ holdTotals: true, locale: () => "en" })
    s.directory(0)
    await s.totals({ total: 12, active: 9, pending: 3, approved: 5 })
    const summary = s.element.querySelector('[aria-label="HR summary"]')!
    expect(summary).not.toBeNull()
    expect(
      s.cards("HR summary").map(card => card.querySelector(".kpi-label")?.textContent?.trim())
    ).toEqual(["Staff", "Active staff", "Pending absences", "Approved absences"])
    expect(summary.textContent).toContain("Of the server total")
    expect(s.element.textContent).not.toMatch(/Resumen de RRHH|Del total del servidor/)
    // The four one-row keys, their totals and their metadata stay exactly the same reads.
    expect(s.metric("total")).toBe("12")
    expect(s.metric("pending", "absence")).toBe("3")
    s.http.expectNone(() => true)
  })

  it("re-renders the frame on a confirmed language change without another read", async () => {
    const locale = signal<AppLocale>("en")
    const s = await setup({ locale: () => locale() })
    expect(s.element.querySelector('[aria-label="HR summary"]')).not.toBeNull()
    locale.set("es")
    s.harness.detectChanges()
    expect(s.element.querySelector('[aria-label="Resumen de RRHH"]')).not.toBeNull()
    locale.set("en")
    s.harness.detectChanges()
    expect(s.element.querySelector('[aria-label="HR summary"]')).not.toBeNull()
    s.http.expectNone(() => true)
  })

  it("keeps the English loading, stale, per-card error and retry copy", async () => {
    const s = await setup({ holdTotals: true, locale: () => "en" })
    s.directory(0)
    expect(s.element.textContent).toContain("Loading statistics…")
    await s.totals({ total: 12, active: 9, pending: 3, approved: 5 })
    s.seam().requestStaffTotalsRefresh()
    await s.settle()
    s.http
      .expectOne(
        r =>
          r.url === staffApi && r.params.get("tamanio") === "1" && r.params.get("activo") === null
      )
      .error(new ProgressEvent("error"))
    s.staffTotal(true, 10)
    await s.settle()
    const summary = s.element.querySelector('[aria-label="HR summary"]')!
    expect(summary.textContent).toContain("The totals may be out of date.")
    expect(summary.textContent).toContain("The total for Staff could not be loaded.")
    await s.click("Retry Staff")
    s.staffTotal(undefined, 14)
    await s.settle()
    expect(s.metric("total")).toBe("14")
    expect(summary.textContent).not.toContain("The totals may be out of date.")
    s.http.expectNone(() => true)
  })

  it("keeps one active section tab while the totals stay siblings of the outlet", async () => {
    const s = await setup()
    const nav = s.element.querySelector('nav[aria-label="Secciones de RRHH"]')!
    expect(nav.querySelectorAll('[aria-current="page"]')).toHaveLength(1)
    expect(nav.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe("Personal")
    const outlet = s.element.querySelector("router-outlet")
    const metrics = s.element.querySelector('[aria-label="Resumen de RRHH"]')
    expect(outlet).not.toBeNull()
    expect(metrics).not.toBeNull()
    // Identity by contract: the metrics block is a sibling of the outlet, not inside a routed page.
    expect(metrics!.contains(outlet!)).toBe(false)
    expect(metrics!.nextElementSibling?.tagName.toLowerCase()).toBe("router-outlet")
    expect(s.element.querySelector("app-staff-page app-catalog-frame")).not.toBeNull()
  })
})
