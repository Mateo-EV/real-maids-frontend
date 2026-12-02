import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { PLATFORM_ID, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter, Router } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { HotToastService } from "@ngxpert/hot-toast"
import { EMPTY } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { provideFieldOperationsReads } from "../../../field-operations.providers"
import { StaffAbsencesReviewPage } from "./staff-absences-review-page"

const api = "http://localhost:8080/api/ausencias"
const staffApi = "http://localhost:8080/api/personal"
const stamp = "2026-04-01T10:00:00Z"
const hr = () =>
  AuthSession.create("Administrativa RRHH", "rrhh@example.test", "ADMINISTRATIVO", null, 5)
/** The employee picker reads the documented `GET /api/personal` page, exactly like the directory. */
const staffDto = (id = 21, name = `Personal ${id}`, active = true) => ({
  idPersonal: id,
  nombre: name,
  documento: `DOC-${id}`,
  telefono: null,
  correo: null,
  idioma: "es",
  fechaIngreso: null,
  activo: active,
  idUsuario: null,
  disponibilidad: [],
  fechaCreacion: "2026-01-01T12:00:00-05:00"
})
const staffPage = (
  contenido: unknown[] = [staffDto()],
  pagina = 0,
  tamanio = 20,
  totalElementos = contenido.length
) => ({
  contenido,
  pagina,
  tamanio,
  totalElementos,
  totalPaginas: Math.ceil(totalElementos / tamanio)
})

function dto(id = 9, estado = "PENDIENTE", others: Record<string, unknown> = {}) {
  return {
    idAusencia: id,
    idPersonal: 21,
    nombrePersonal: `Personal ${21 + id}`,
    fechaInicio: "2026-04-06",
    fechaFin: "2026-04-08",
    dias: 3,
    motivo: `Motivo reservado ${id}`,
    estado,
    observacionResolucion: null,
    fechaRegistro: stamp,
    fechaResolucion: null,
    ...others
  }
}

function page(
  contenido: unknown[] = [dto()],
  pagina = 0,
  tamanio = 20,
  totalElementos = contenido.length
) {
  return {
    contenido,
    pagina,
    tamanio,
    totalElementos,
    totalPaginas: Math.ceil(totalElementos / tamanio)
  }
}

async function setup(options: { server?: boolean; locale?: () => "es" | "en" } = {}) {
  TestBed.resetTestingModule()
  const session = signal(hr())
  const toast = { success: vi.fn(), error: vi.fn() }
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideFieldOperationsReads(),
      provideRouter([{ path: "admin/staff/absences", component: StaffAbsencesReviewPage }]),
      { provide: API_URL, useValue: "http://localhost:8080" },
      { provide: AuthStore, useValue: { session } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => EMPTY } },
      { provide: HotToastService, useValue: toast },
      { provide: PLATFORM_ID, useValue: options.server ? "server" : "browser" },
      ...(options.locale ? provideLocaleScope(() => options.locale!) : [])
    ]
  })
  const harness = await RouterTestingHarness.create("/admin/staff/absences")
  const http = TestBed.inject(HttpTestingController)
  const router = TestBed.inject(Router)
  const settle = async () => {
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }
  await settle()
  const element = () => harness.routeNativeElement as HTMLElement
  /**
   * One exact public absence query: the expected keys are the whole key set, so an unexpected
   * `estado`/`idPersonal`/`desde`/`hasta` (or a missing one) fails synchronously.
   */
  const queryRequest = (expected: Record<string, string>) => {
    const keys = Object.keys(expected).sort()
    const pending = http.expectOne(candidate => {
      if (candidate.url !== api) return false
      const present = candidate.params.keys().sort()
      return (
        present.join(",") === keys.join(",") &&
        keys.every(key => candidate.params.get(key) === expected[key])
      )
    })
    expect(pending.request.method).toBe("GET")
    expect(pending.request.transferCache).toBe(false)
    return pending
  }
  /** The employee picker page: `activo` is never sent, so inactive staff stay selectable. */
  const staffRequest = (search?: string) => {
    const pending = http.expectOne(
      candidate =>
        candidate.url === staffApi &&
        candidate.params.get("pagina") === "0" &&
        candidate.params.get("tamanio") === "20" &&
        candidate.params.get("activo") === null &&
        (search === undefined
          ? candidate.params.get("busqueda") === null
          : candidate.params.get("busqueda") === search)
    )
    expect(pending.request.method).toBe("GET")
    expect(pending.request.transferCache).toBe(false)
    return pending
  }
  /** The HR queue is a server query: an optional state filter plus shared paging, nothing else. */
  const listRequest = (pagina = 0, tamanio = 20, estado?: string) => {
    const pending = http.expectOne(
      candidate =>
        candidate.url === api &&
        candidate.params.get("pagina") === String(pagina) &&
        candidate.params.get("tamanio") === String(tamanio) &&
        (estado === undefined
          ? candidate.params.get("estado") === null
          : candidate.params.get("estado") === estado)
    )
    expect(pending.request.method).toBe("GET")
    expect(pending.request.transferCache).toBe(false)
    return pending
  }
  const button = (label: string, root: ParentNode = element()) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>("button")).find(
      item => item.getAttribute("aria-label") === label || item.textContent?.trim() === label
    )
  const click = async (target: HTMLButtonElement | undefined, label: string) => {
    expect(target, label).toBeDefined()
    expect(target!.disabled, label).toBe(false)
    target!.click()
    await settle()
  }
  const filter = async (value: string) => {
    const select = element().querySelector<HTMLSelectElement>("#absence-status-filter")!
    select.value = value === "all" ? "" : value
    select.dispatchEvent(new Event("change"))
    await settle()
  }
  /** Native calendar day: the filter row owns the `YYYY-MM-DD` string the input produced. */
  const date = async (id: "from" | "until", value: string) => {
    const field = element().querySelector<HTMLInputElement>(`#absence-filter-${id}`)!
    expect(field.type, id).toBe("date")
    field.value = value
    field.dispatchEvent(new Event("input"))
    await settle()
  }
  const openPicker = async () => {
    const trigger = element().querySelector<HTMLButtonElement>("button#absence-filter-staff")
    expect(trigger, "employee trigger").not.toBeNull()
    trigger!.click()
    await settle()
    const search = document.querySelector<HTMLInputElement>("input#absence-filter-staff-search")
    expect(search, "employee search").not.toBeNull()
    const panel = search!.closest("hlm-combobox-content") as HTMLElement
    expect(panel, "employee panel").not.toBeNull()
    const options = () => Array.from(panel.querySelectorAll<HTMLElement>('[role="option"]'))
    const values = () =>
      options().map(option => [option.getAttribute("data-value"), option.textContent?.trim()])
    const type = async (value: string) => {
      search!.value = value
      search!.dispatchEvent(new Event("input"))
      await settle()
    }
    return { search: search!, panel, options, values, type }
  }
  const closePicker = async (search: HTMLInputElement) => {
    search.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
    await settle()
  }
  const chooseOption = async (value: string) => {
    const picker = await openPicker()
    const options = picker.options()
    options.forEach(option => (option.scrollIntoView = vi.fn()))
    const option = options.find(item => item.getAttribute("data-value") === value)
    expect(option, `employee option ${value}`).toBeDefined()
    option!.click()
    await settle()
  }
  const staffTrigger = () =>
    element().querySelector<HTMLButtonElement>("button#absence-filter-staff")!
  // The employee page is a filter control, not a second result store: without a browser platform
  // nothing is read at all.
  if (options.server)
    return {
      harness,
      http,
      router,
      settle,
      element,
      listRequest,
      queryRequest,
      staffRequest,
      button,
      click,
      filter,
      date,
      session,
      openPicker,
      closePicker,
      chooseOption,
      staffTrigger,
      toast
    }
  // The picker's first page is admitted on entry exactly like the other modules' pickers.
  staffRequest().flush(staffPage([staffDto(21, "Personal 21"), staffDto(22, "Personal 22", false)]))
  await settle()
  return {
    harness,
    http,
    router,
    settle,
    element,
    listRequest,
    queryRequest,
    staffRequest,
    button,
    click,
    filter,
    date,
    session,
    openPicker,
    closePicker,
    chooseOption,
    staffTrigger,
    toast
  }
}

const decisionHost = () => document.querySelector<HTMLElement>("app-staff-absence-decision-dialog")
const decisionButton = (label: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(
    item => item.textContent?.trim() === label
  )
const settleOverlay = async (s: { settle: () => Promise<void> }) => {
  await new Promise(resolve => setTimeout(resolve))
  await s.settle()
}

afterEach(() => {
  try {
    TestBed.inject(HttpTestingController, null)?.verify()
  } finally {
    vi.restoreAllMocks()
  }
})

describe("StaffAbsencesReviewPage", () => {
  it("renders the HR queue with the supplied reason, printed as plain text", async () => {
    const s = await setup()
    expect(s.element().querySelector('[role="status"]')?.textContent).toMatch(/Cargando ausencias/)
    s.listRequest().flush(page([dto(), dto(10, "APROBADA")]))
    await s.settle()

    const text = s.element().textContent!
    expect(text).toContain("Ausencias del personal")
    expect(text).toContain("Personal 30")
    expect(text).toContain("2026-04-06")
    expect(text).toContain("2026-04-08")
    // S7/S9: the reason is visible to HR here and nowhere else — never in the URL.
    expect(text).toContain("Motivo reservado 9")
    expect(text).toContain("Pendiente")
    expect(text).toContain("Aprobada")
    expect(s.router.url).toBe("/admin/staff/absences")
    s.http.expectNone(() => true)
  })

  it("never renders the queue or its reasons again once the server denies the read", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto(), dto(10, "APROBADA")]))
    await s.settle()
    expect(s.element().textContent).toContain("Motivo reservado 9")

    // The denial arrives on the refresh a confirmed decision triggers, with the detail open.
    await s.click(s.button("Ver detalle"), "Ver detalle")
    s.http.expectOne(`${api}/9`).flush(dto(9, "APROBADA"))
    await s.settle()
    await s.click(s.element().querySelector("[data-absence-decision='APROBADA']")!, "Aprobar")
    await s.click(decisionButton("Aprobar ausencia"), "Aprobar ausencia")
    s.http
      .expectOne({ url: `${api}/9/estado`, method: "PATCH" })
      .flush(dto(9, "APROBADA", { fechaResolucion: stamp }))
    await settleOverlay(s)
    // The refreshed detail lands first, so the denial below is strictly about the queue.
    s.http.expectOne(`${api}/9`).flush(dto(9, "APROBADA", { fechaResolucion: stamp }))
    s.listRequest().flush(
      { mensaje: "RAW DENIAL DETAIL" },
      { status: 403, statusText: "Forbidden" }
    )
    await s.settle()

    const denied = s.element().textContent!
    expect(denied).toMatch(/permiso/i)
    expect(denied).not.toContain("Motivo reservado")
    expect(denied).not.toContain("RAW DENIAL DETAIL")
    // Nothing protected survives, and no action can be started from a denied queue.
    expect(s.element().querySelectorAll("[data-absence]").length).toBe(0)
    expect(s.element().querySelectorAll("[data-absence-decision]").length).toBe(0)
    expect(s.element().querySelector("[data-absence-detail]")).toBeNull()

    // A transient failure cannot bring the denied data back.
    await s.click(s.button("Reintentar"), "Reintentar")
    s.listRequest().flush({}, { status: 500, statusText: "Server Error" })
    await s.settle()
    expect(s.element().textContent).not.toContain("Motivo reservado")
    s.http.expectNone(() => true)
  })

  it("keeps the denial latched through a later transient failure and cannot reopen retained detail", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()
    // A verified detail is retained in the store before anything is denied.
    await s.click(s.button("Ver detalle"), "Ver detalle")
    s.http
      .expectOne(`${api}/9`)
      .flush(dto(9, "APROBADA", { observacionResolucion: "Servicios reasignados" }))
    await s.settle()
    await s.click(s.button("Cerrar detalle"), "Cerrar detalle")

    // The filtered queue is denied: the page latches the denial.
    await s.filter("APROBADA")
    s.listRequest(0, 20, "APROBADA").flush({}, { status: 403, statusText: "Forbidden" })
    await s.settle()
    expect(s.element().textContent).toMatch(/permiso/i)

    // Returning to the previously verified query still performs a real server read; the denial
    // latch is not cleared by a cached entry and nothing protected renders meanwhile.
    await s.filter("all")
    expect(s.element().textContent).not.toContain("Motivo reservado 9")
    expect(s.element().querySelectorAll("[data-absence]").length).toBe(0)
    s.listRequest().flush({}, { status: 500, statusText: "Server Error" })
    await s.settle()

    // The reviewer's sequence: a transient failure must not clear the denial latch.
    expect(s.element().textContent).toMatch(/permiso/i)
    expect(s.element().textContent).not.toContain("Motivo reservado 9")
    expect(s.element().querySelectorAll("[data-absence]").length).toBe(0)
    expect(s.element().querySelectorAll("[data-absence-decision]").length).toBe(0)
    await s.click(s.button("Reintentar"), "Reintentar")
    s.listRequest().flush({}, { status: 500, statusText: "Server Error" })
    await s.settle()
    expect(s.element().textContent).toMatch(/permiso/i)
    expect(s.element().textContent).not.toContain("Motivo reservado 9")
    // And the retained detail of that record cannot be opened again while the latch holds.
    expect(s.button("Ver detalle")).toBeUndefined()
    expect(s.element().querySelector("[data-absence-detail]")).toBeNull()
    expect(s.element().textContent).not.toContain("Servicios reasignados")

    // Only an authorized read clears it.
    await s.click(s.button("Reintentar"), "Reintentar")
    s.listRequest().flush(page([dto()]))
    await s.settle()
    expect(s.element().textContent).toContain("Motivo reservado 9")
    expect(s.element().querySelector('[role="alert"]')).toBeNull()
    s.http.expectNone(() => true)
  })

  it("hides one record when its own detail read is denied", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()
    await s.click(s.button("Ver detalle"), "Ver detalle")
    s.http.expectOne(`${api}/9`).flush(dto(9, "APROBADA"))
    await s.settle()
    expect(s.element().querySelector("[data-absence-detail]")?.textContent).toContain(
      "Motivo reservado 9"
    )

    // The confirmed decision invalidates the open detail too; that read is denied.
    await s.click(s.element().querySelector("[data-absence-decision='APROBADA']")!, "Aprobar")
    await s.click(decisionButton("Aprobar ausencia"), "Aprobar ausencia")
    s.http
      .expectOne({ url: `${api}/9/estado`, method: "PATCH" })
      .flush(dto(9, "APROBADA", { fechaResolucion: stamp }))
    await settleOverlay(s)
    s.listRequest().flush(page([dto(9, "APROBADA")]))
    s.http.expectOne(`${api}/9`).flush({}, { status: 403, statusText: "Forbidden" })
    await s.settle()

    const panel = s.element().querySelector("[data-absence-detail]")
    expect(panel).not.toBeNull()
    expect(panel!.textContent).toMatch(/permiso/i)
    expect(panel!.textContent).not.toContain("Motivo reservado")
    // The queue's own authorized read stays visible.
    expect(s.element().textContent).toContain("Motivo reservado 9")
    s.http.expectNone(() => true)
  })

  it("keeps verified rows on a transient failure and labels them as outdated", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()
    await s.click(s.element().querySelector("[data-absence-decision='APROBADA']")!, "Aprobar")
    await s.click(decisionButton("Aprobar ausencia"), "Aprobar ausencia")
    s.http
      .expectOne({ url: `${api}/9/estado`, method: "PATCH" })
      .flush(dto(9, "APROBADA", { fechaResolucion: stamp }))
    await settleOverlay(s)
    s.listRequest().flush({}, { status: 500, statusText: "Server Error" })
    await s.settle()
    expect(s.element().textContent).toContain("Motivo reservado 9")
    expect(s.element().querySelector('[role="alert"]')?.textContent).toMatch(/desactualizados/i)
    s.http.expectNone(() => true)
  })

  it("filters by the closed status set on the server and resets the page", async () => {
    const s = await setup()
    s.listRequest(0, 20).flush(page([dto()], 0, 20, 1))
    await s.settle()
    await s.filter("APROBADA")
    s.listRequest(0, 20, "APROBADA").flush(page([], 0, 20, 0))
    await s.settle()
    expect(s.element().textContent).toMatch(/no hay ausencias/i)
    // A filter never travels in the address bar: it is a server query of the page.
    expect(s.router.url).toBe("/admin/staff/absences")
    s.http.expectNone(() => true)
  })

  it("offers only the moves the supplied state allows", async () => {
    const s = await setup()
    s.listRequest().flush(
      page([
        dto(1, "PENDIENTE"),
        dto(2, "APROBADA"),
        dto(3, "RECHAZADA"),
        dto(4, "CANCELADA"),
        dto(5, "RETIRADA")
      ])
    )
    await s.settle()
    // The desktop table carries the record rows; the mobile list mirrors them.
    const rows = Array.from(
      s.element().querySelectorAll<HTMLElement>("[catalogDesktop] [data-absence]")
    )
    expect(rows.length).toBe(5)
    const actions = (id: number) =>
      Array.from(
        rows
          .find(row => row.dataset["absence"] === String(id))!
          .querySelectorAll<HTMLButtonElement>("[data-absence-decision]")
      ).map(item => item.dataset["absenceDecision"])
    // S2/S6: HR resolves a pending request and withdraws an approved one; resolved rows offer none.
    expect(actions(1)).toEqual(["APROBADA", "RECHAZADA"])
    expect(actions(2)).toEqual(["RETIRADA"])
    expect(actions(3)).toEqual([])
    expect(actions(4)).toEqual([])
    expect(actions(5)).toEqual([])
    s.http.expectNone(() => true)
  })

  it("approves with the HR observation and refreshes the queue exactly once", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()

    await s.click(s.element().querySelector("[data-absence-decision='APROBADA']")!, "Aprobar")
    expect(decisionHost()).not.toBeNull()
    const confirmation = decisionHost()!.textContent!
    expect(confirmation).toContain("Personal 30")
    expect(confirmation).toContain("2026-04-06")
    expect(confirmation).toContain("Pendiente")
    expect(confirmation).toContain("Aprobada")

    const observation = decisionHost()!.querySelector<HTMLTextAreaElement>(
      "#absence-resolution-observation"
    )!
    observation.value = "  Servicios reasignados  "
    observation.dispatchEvent(new Event("input"))
    await settleOverlay(s)
    await s.click(decisionButton("Aprobar ausencia"), "Aprobar ausencia")

    const patch = s.http.expectOne({ url: `${api}/9/estado`, method: "PATCH" })
    expect(patch.request.body).toEqual({
      estado: "APROBADA",
      observacion: "Servicios reasignados"
    })
    expect(patch.request.transferCache).toBe(false)
    patch.flush(dto(9, "APROBADA", { fechaResolucion: stamp }))
    await settleOverlay(s)

    expect(s.toast.success).toHaveBeenCalledTimes(1)
    s.listRequest().flush(page([dto(9, "APROBADA", { fechaResolucion: stamp })]))
    await s.settle()
    expect(decisionHost()).toBeNull()
    s.http.expectNone(() => true)
  })

  it("sends a blank HR observation as null and refuses to dispatch while a write is pending", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()
    await s.click(s.element().querySelector("[data-absence-decision='RECHAZADA']")!, "Rechazar")
    await s.click(decisionButton("Rechazar ausencia"), "Rechazar ausencia")
    const patch = s.http.expectOne({ url: `${api}/9/estado`, method: "PATCH" })
    expect(patch.request.body).toEqual({ estado: "RECHAZADA", observacion: null })
    // Pending: a repeated confirmation cannot dispatch a second write.
    const pendingSubmit = decisionHost()!.querySelector<HTMLButtonElement>("button[type=submit]")!
    expect(pendingSubmit.disabled).toBe(true)
    // Nor can the overlay be dismissed while the write is in flight.
    expect(decisionButton("Cancelar")!.disabled).toBe(true)
    s.http.expectNone(r => r.method === "PATCH")
    patch.flush(dto(9, "RECHAZADA", { fechaResolucion: stamp }))
    await settleOverlay(s)
    s.listRequest().flush(page([dto(9, "RECHAZADA")]))
    await s.settle()
    s.http.expectNone(() => true)
  })

  it("bounds the optional observación to the documented 250 characters", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()
    await s.click(s.element().querySelector("[data-absence-decision='APROBADA']")!, "Aprobar")
    const fill = async (value: string) => {
      const field = decisionHost()!.querySelector<HTMLTextAreaElement>(
        "#absence-resolution-observation"
      )!
      field.value = value
      field.dispatchEvent(new Event("input"))
      await settleOverlay(s)
    }
    await fill("o".repeat(251))
    await s.click(decisionButton("Aprobar ausencia"), "Aprobar ausencia")
    // The documented bound refuses before dispatch and keeps the draft visible.
    s.http.expectNone(r => r.method === "PATCH")
    expect(decisionHost()!.textContent).toMatch(/250/)
    expect(
      decisionHost()!.querySelector<HTMLTextAreaElement>("#absence-resolution-observation")!.value
    ).toHaveLength(251)

    await fill("o".repeat(250))
    await s.click(decisionButton("Aprobar ausencia"), "Aprobar ausencia")
    const patch = s.http.expectOne({ url: `${api}/9/estado`, method: "PATCH" })
    expect(patch.request.body.observacion as string).toHaveLength(250)
    patch.flush(dto(9, "APROBADA", { fechaResolucion: stamp }))
    await settleOverlay(s)
    s.listRequest().flush(page([dto(9, "APROBADA")]))
    await s.settle()
    s.http.expectNone(() => true)
  })

  it("keeps the confirmation open with safe copy and no refresh when the server refuses", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()
    await s.click(s.element().querySelector("[data-absence-decision='APROBADA']")!, "Aprobar")
    await s.click(decisionButton("Aprobar ausencia"), "Aprobar ausencia")
    s.http
      .expectOne({ url: `${api}/9/estado`, method: "PATCH" })
      .flush({ mensaje: "RAW BACKEND CONFLICT DETAIL" }, { status: 409, statusText: "Conflict" })
    await settleOverlay(s)

    expect(decisionHost()).not.toBeNull()
    const text = decisionHost()!.textContent!
    expect(text).toMatch(/conflicto/i)
    expect(text).not.toContain("RAW BACKEND CONFLICT DETAIL")
    expect(s.toast.success).not.toHaveBeenCalled()
    s.http.expectNone(() => true)
  })

  it("withdraws an approved absence through its own confirmation", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto(9, "APROBADA")]))
    await s.settle()
    await s.click(s.element().querySelector("[data-absence-decision='RETIRADA']")!, "Retirar")
    expect(decisionHost()!.textContent).toContain("Retirada")
    await s.click(decisionButton("Retirar ausencia"), "Retirar ausencia")
    const patch = s.http.expectOne({ url: `${api}/9/estado`, method: "PATCH" })
    expect(patch.request.body.estado).toBe("RETIRADA")
    patch.flush(dto(9, "RETIRADA", { fechaResolucion: stamp }))
    await settleOverlay(s)
    s.listRequest().flush(page([dto(9, "RETIRADA")]))
    await s.settle()
    s.http.expectNone(() => true)
  })

  it("reads one absence only when its detail is opened, and prints the supplied resolution", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto(9, "APROBADA")]))
    await s.settle()
    // No N+1: the list alone dispatches nothing more.
    s.http.expectNone(() => true)

    await s.click(s.button("Ver detalle"), "Ver detalle")
    const request = s.http.expectOne(`${api}/9`)
    expect(request.request.method).toBe("GET")
    request.flush(
      dto(9, "APROBADA", {
        observacionResolucion: "Servicios reasignados",
        fechaResolucion: stamp
      })
    )
    await s.settle()
    const detail = s.element().querySelector("[data-absence-detail]")
    expect(detail?.textContent).toContain("Servicios reasignados")
    expect(detail?.textContent).toContain("Motivo reservado 9")

    await s.click(s.button("Cerrar detalle"), "Cerrar detalle")
    expect(s.element().querySelector("[data-absence-detail]")).toBeNull()
    s.http.expectNone(() => true)
  })

  it("keeps a retryable alert for the queue and refetches only on request", async () => {
    const s = await setup()
    s.listRequest().flush(
      { mensaje: "RAW INTERNAL DETAIL" },
      { status: 500, statusText: "Server Error" }
    )
    await s.settle()
    const alert = s.element().querySelector('[role="alert"]')
    expect(alert).not.toBeNull()
    expect(s.element().textContent).not.toContain("RAW INTERNAL DETAIL")
    s.http.expectNone(() => true)
    await s.click(s.button("Reintentar"), "Reintentar")
    s.listRequest().flush(page([dto()]))
    await s.settle()
    expect(s.element().querySelector('[role="alert"]')).toBeNull()
    s.http.expectNone(() => true)
  })

  // T2/S4: the HR queue now carries the same filter treatment as the other modules.
  it("renders the improved filter row: estado, fechas and the employee picker", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()

    const row = s.element().querySelector("app-catalog-filters")
    expect(row).not.toBeNull()
    const status = s.element().querySelector<HTMLSelectElement>("#absence-status-filter")!
    expect(
      Array.from(status.options).map(option => [option.value, option.textContent?.trim()])
    ).toEqual([
      ["", "Todos"],
      ["PENDIENTE", "Pendiente"],
      ["APROBADA", "Aprobada"],
      ["RECHAZADA", "Rechazada"],
      ["CANCELADA", "Cancelada"],
      ["RETIRADA", "Retirada"]
    ])
    expect(s.element().querySelector<HTMLInputElement>("#absence-filter-from")!.type).toBe("date")
    expect(s.element().querySelector<HTMLInputElement>("#absence-filter-until")!.type).toBe("date")
    const employee = s.staffTrigger()
    expect(employee.getAttribute("aria-label")).toBe("Empleado")
    expect(employee.textContent?.trim()).toBe("Todo el personal")
    expect(s.element().querySelector("label[for='absence-filter-staff']")?.textContent).toBe(
      "Empleado"
    )
    // The previous standalone control is gone; one shared row owns the whole filter surface.
    expect(s.element().querySelector("[data-absence-status-filter]")).toBeNull()
    s.http.expectNone(() => true)
  })

  /**
   * S4/L9-L10: every accepted filter is one documented server query — `estado`/`idPersonal`/
   * `desde`/`hasta` plus paging — and no filter value ever reaches the address bar.
   */
  it("sends the chosen employee and the date range as one exact 0-based server query", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()

    const picker = await s.openPicker()
    // Both active and inactive records are offered: the picker never sends `activo`.
    expect(picker.values()).toEqual([
      ["21", "Personal 21"],
      ["22", "Personal 22 · Inactivo"]
    ])
    await s.closePicker(picker.search)
    s.http.expectNone(r => r.url === api)

    await s.chooseOption("22")
    s.queryRequest({ pagina: "0", tamanio: "20", idPersonal: "22" }).flush(page([dto()]))
    await s.settle()
    expect(s.staffTrigger().textContent?.trim()).toBe("Personal 22 · Inactivo")

    await s.date("from", "2026-04-01")
    s.queryRequest({ pagina: "0", tamanio: "20", idPersonal: "22", desde: "2026-04-01" }).flush(
      page([dto()])
    )
    await s.settle()

    await s.date("until", "2026-04-30")
    s.queryRequest({
      pagina: "0",
      tamanio: "20",
      idPersonal: "22",
      desde: "2026-04-01",
      hasta: "2026-04-30"
    }).flush(page([dto()]))
    await s.settle()

    // Clearing the chosen identity is the only way to drop it, and it keeps the dates.
    await s.chooseOption("")
    s.queryRequest({
      pagina: "0",
      tamanio: "20",
      desde: "2026-04-01",
      hasta: "2026-04-30"
    }).flush(page([dto()]))
    await s.settle()

    expect(s.router.url).toBe("/admin/staff/absences")
    s.http.expectNone(() => true)
  })

  /**
   * L10: a filter change restarts at the first page while the effective size survives, and page
   * navigation, recovery and an explicit retry all reuse the accepted filters.
   */
  it("resets to the first page, keeps the effective size and reuses the filters on paging and retry", async () => {
    const s = await setup()
    const records = (count: number) => Array.from({ length: count }, (_, index) => dto(index + 1))
    // The backend answers with an effective size of 10, so that is the limit worth preserving.
    s.listRequest(0, 20).flush(page(records(10), 0, 10, 30))
    await s.settle()
    expect(s.element().textContent).toContain("de 30 registros")

    await s.filter("APROBADA")
    s.queryRequest({ pagina: "0", tamanio: "10", estado: "APROBADA" }).flush(
      page(records(10), 0, 10, 30)
    )
    await s.settle()

    await s.click(s.button("Página 2"), "Página 2")
    s.queryRequest({ pagina: "1", tamanio: "10", estado: "APROBADA" }).flush(
      page(records(10), 1, 10, 30)
    )
    await s.settle()

    // A chosen employee resets the page but keeps the effective size and the state filter.
    await s.chooseOption("21")
    s.queryRequest({
      pagina: "0",
      tamanio: "10",
      estado: "APROBADA",
      idPersonal: "21"
    }).flush({}, { status: 500, statusText: "Server Error" })
    await s.settle()
    expect(s.element().querySelector('[role="alert"]')).not.toBeNull()

    // The mounted retry re-reads exactly that accepted query, filters included.
    await s.click(s.button("Reintentar"), "Reintentar")
    s.queryRequest({
      pagina: "0",
      tamanio: "10",
      estado: "APROBADA",
      idPersonal: "21"
    }).flush(page(records(10), 0, 10, 30))
    await s.settle()
    expect(s.element().querySelector('[role="alert"]')).toBeNull()
    expect(s.element().querySelectorAll("[catalogDesktop] [data-absence]").length).toBe(10)
    s.http.expectNone(() => true)
  })

  it("keeps a chosen employee visible and dispatchable after the loaded page stops offering it", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()
    await s.chooseOption("21")
    s.queryRequest({ pagina: "0", tamanio: "20", idPersonal: "21" }).flush(page([dto()]))
    await s.settle()
    expect(s.staffTrigger().textContent?.trim()).toBe("Personal 21")

    const picker = await s.openPicker()
    const reload = picker.search.nextElementSibling as HTMLButtonElement
    expect(reload.getAttribute("aria-label")).toBe("Recargar opciones")
    reload.click()
    await s.settle()
    s.staffRequest().flush(staffPage([staffDto(22, "Personal 22", false)]))
    await s.settle()

    // The retained identity stays visible with an explicit unavailable label, never silently cleared.
    expect(s.staffTrigger().textContent?.trim()).toBe("Personal 21 · no disponible en esta página")
    // The same open panel reflects the reloaded page plus the retained selection, in that order.
    expect(picker.values()).toEqual([
      ["", "Todo el personal"],
      ["21", "Personal 21 · no disponible en esta página"],
      ["22", "Personal 22 · Inactivo"]
    ])
    await s.closePicker(picker.search)

    await s.filter("APROBADA")
    s.queryRequest({
      pagina: "0",
      tamanio: "20",
      estado: "APROBADA",
      idPersonal: "21"
    }).flush(page([dto()]))
    await s.settle()
    expect(s.staffTrigger().textContent?.trim()).toBe("Personal 21 · no disponible en esta página")
    s.http.expectNone(() => true)
  })

  // S4/L9: the employee catalog is a searched server page — one active key, debounced, never local.
  it("searches the employee catalog on the server, debounced, without touching the queue", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()
    const picker = await s.openPicker()
    await picker.type("  Personal  ")
    await picker.type("Personal 22")
    s.http.expectNone(r => r.url === staffApi)
    await new Promise(resolve => setTimeout(resolve, 275))
    await s.settle()
    s.staffRequest("Personal 22").flush(staffPage([staffDto(22, "Personal 22", false)]))
    await s.settle()
    expect(picker.values()).toEqual([["22", "Personal 22 · Inactivo"]])
    // A search never applies, clears or re-reads the absence filter.
    expect(s.staffTrigger().textContent?.trim()).toBe("Todo el personal")
    s.http.expectNone(r => r.url === api)

    const reload = picker.search.nextElementSibling as HTMLButtonElement
    reload.click()
    await s.settle()
    s.staffRequest("Personal 22").flush(staffPage([staffDto(22, "Personal 22", false)]))
    await s.settle()
    s.http.expectNone(() => true)
  })

  /**
   * L9/L10: the transport refuses a reversed range as `INVALID_DATA`, so the page must never ask.
   * The guidance stays visible, the verified rows stay put, and correcting or clearing recovers.
   */
  it("never dispatches a reversed date range and clears the guidance when corrected", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()

    await s.date("from", "2026-04-10")
    s.queryRequest({ pagina: "0", tamanio: "20", desde: "2026-04-10" }).flush(page([dto()]))
    await s.settle()

    await s.date("until", "2026-04-05")
    s.http.expectNone(r => r.url === api)
    const guidance = s.element().querySelector("[data-absence-range-error]")
    expect(guidance?.textContent).toMatch(/posterior/i)
    // The previously verified page is still what the reviewer sees.
    expect(s.element().textContent).toContain("Motivo reservado 9")

    await s.date("until", "2026-04-12")
    expect(s.element().querySelector("[data-absence-range-error]")).toBeNull()
    s.queryRequest({
      pagina: "0",
      tamanio: "20",
      desde: "2026-04-10",
      hasta: "2026-04-12"
    }).flush(page([dto()]))
    await s.settle()

    // Clearing one side is allowed again: that exact range was verified moments ago, so the store
    // serves it without another read while the control keeps the cleared value.
    await s.date("until", "")
    expect(s.element().querySelector<HTMLInputElement>("#absence-filter-until")!.value).toBe("")
    expect(s.element().querySelector("[data-absence-range-error]")).toBeNull()
    expect(s.element().textContent).toContain("Motivo reservado 9")
    expect(s.router.url).toBe("/admin/staff/absences")
    s.http.expectNone(() => true)
  })

  it("applies the filters to a denied queue and only re-reads that query through the server", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()
    await s.filter("APROBADA")
    s.queryRequest({ pagina: "0", tamanio: "20", estado: "APROBADA" }).flush(
      {},
      { status: 403, statusText: "Forbidden" }
    )
    await s.settle()
    expect(s.element().textContent).toMatch(/permiso/i)
    expect(s.element().querySelectorAll("[data-absence]").length).toBe(0)

    // A transient failure cannot resurrect the denied rows, and every retry is a real server read.
    await s.click(s.button("Reintentar"), "Reintentar")
    s.queryRequest({ pagina: "0", tamanio: "20", estado: "APROBADA" }).flush(
      {},
      { status: 500, statusText: "Server Error" }
    )
    await s.settle()
    expect(s.element().textContent).toMatch(/permiso/i)
    expect(s.element().querySelectorAll("[data-absence]").length).toBe(0)

    await s.click(s.button("Reintentar"), "Reintentar")
    s.queryRequest({ pagina: "0", tamanio: "20", estado: "APROBADA" }).flush(
      page([dto(9, "APROBADA")])
    )
    await s.settle()
    expect(s.element().textContent).toContain("Motivo reservado 9")
    expect(s.element().querySelector('[role="alert"]')).toBeNull()
    expect(s.router.url).toBe("/admin/staff/absences")
    s.http.expectNone(() => true)
  })

  it("resets every filter control and re-reads the unfiltered first page on session replacement", async () => {
    const s = await setup()
    s.listRequest().flush(page([dto()]))
    await s.settle()
    await s.filter("APROBADA")
    s.queryRequest({ pagina: "0", tamanio: "20", estado: "APROBADA" }).flush(
      page([dto(9, "APROBADA")])
    )
    await s.settle()
    await s.chooseOption("21")
    s.queryRequest({
      pagina: "0",
      tamanio: "20",
      estado: "APROBADA",
      idPersonal: "21"
    }).flush(page([dto(9, "APROBADA")]))
    await s.settle()
    await s.date("from", "2026-04-01")
    s.queryRequest({
      pagina: "0",
      tamanio: "20",
      estado: "APROBADA",
      idPersonal: "21",
      desde: "2026-04-01"
    }).flush(page([dto(9, "APROBADA")]))
    await s.settle()

    s.session.set(
      AuthSession.create("Otra administrativa", "otra@example.test", "ADMINISTRATIVO", null, 6)
    )
    await s.settle()
    // Any guarded interaction fences the replaced session and resets the whole filter draft.
    await s.filter("")
    s.staffRequest().flush(staffPage())
    await s.settle()
    s.queryRequest({ pagina: "0", tamanio: "20" }).flush(page([dto()]))
    await s.settle()

    expect(s.element().querySelector<HTMLSelectElement>("#absence-status-filter")!.value).toBe("")
    expect(s.element().querySelector<HTMLInputElement>("#absence-filter-from")!.value).toBe("")
    expect(s.element().querySelector<HTMLInputElement>("#absence-filter-until")!.value).toBe("")
    expect(s.staffTrigger().textContent?.trim()).toBe("Todo el personal")
    expect(s.element().textContent).toContain("Motivo reservado 9")
    s.http.expectNone(() => true)
  })

  it("dispatches no absence or employee read on the server platform", async () => {
    const s = await setup({ server: true })
    expect(s.element().querySelector("app-catalog-filters")).not.toBeNull()
    s.http.expectNone(() => true)
  })

  /**
   * T8/S1 — the HR queue and the decision dialog it owns hold their copy in the flow-owned
   * catalog, so the `/admin` locale scope decides the language. The supplied record, the reason and
   * the wire contract are printed literally in both locales and the dialog keeps sending exactly the
   * same payload.
   */
  describe("StaffAbsencesReviewPage in the English locale", () => {
    const english = () => setup({ locale: () => "en" })

    it("renders the queue, its filters and the supplied record in English", async () => {
      const s = await english()
      expect(s.element().querySelector('[role="status"]')?.textContent).toMatch(/Loading absences/)
      s.listRequest().flush(page([dto()]))
      await s.settle()

      const text = s.element().textContent!
      expect(text).toContain("Staff absences")
      expect(text).toContain("Field staff absence requests and their resolution")
      expect(text).toContain("Pending")
      expect(text).toContain("Approve")
      expect(text).toContain("Reject")
      expect(text).toContain("View detail")
      expect(text).toContain("Registered (UTC)")
      expect(text).toContain("1–1 of 1 records")
      // Supplied values stay literal in both locales.
      expect(text).toContain("Personal 30")
      expect(text).toContain("Motivo reservado 9")
      expect(text).toContain("2026-04-06")
      expect(text).toContain("3 complete days")

      const status = s.element().querySelector<HTMLSelectElement>("#absence-status-filter")!
      expect(Array.from(status.options).map(option => option.textContent?.trim())).toEqual([
        "All",
        "Pending",
        "Approved",
        "Rejected",
        "Cancelled",
        "Withdrawn"
      ])
      expect(s.element().querySelector("label[for='absence-filter-staff']")?.textContent).toBe(
        "Employee"
      )
      expect(s.staffTrigger().getAttribute("aria-label")).toBe("Employee")
      expect(s.staffTrigger().textContent?.trim()).toBe("All staff")
      expect(s.router.url).toBe("/admin/staff/absences")
      s.http.expectNone(() => true)
    })

    it("prints the opened detail and the supplied resolution in English", async () => {
      const s = await english()
      s.listRequest().flush(page([dto(9, "APROBADA")]))
      await s.settle()
      await s.click(s.button("View detail"), "View detail")
      s.http.expectOne(`${api}/9`).flush(
        dto(9, "APROBADA", {
          observacionResolucion: "Servicios reasignados",
          fechaResolucion: stamp
        })
      )
      await s.settle()

      const detail = s.element().querySelector("[data-absence-detail]")!
      expect(detail.textContent).toContain("Absence detail 9")
      expect(detail.textContent).toContain("Resolution observation")
      expect(detail.textContent).toContain("Resolved (UTC)")
      expect(detail.textContent).toContain("Approved")
      // The restricted reason and the supplied observation are printed, never translated.
      expect(detail.textContent).toContain("Motivo reservado 9")
      expect(detail.textContent).toContain("Servicios reasignados")

      await s.click(s.button("Close detail"), "Close detail")
      expect(s.element().querySelector("[data-absence-detail]")).toBeNull()
      s.http.expectNone(() => true)
    })

    it("opens the decision dialog in English and sends the unchanged payload", async () => {
      const s = await english()
      s.listRequest().flush(page([dto()]))
      await s.settle()
      await s.click(s.element().querySelector("[data-absence-decision='APROBADA']")!, "Approve")

      const host = decisionHost()!
      expect(host.textContent).toContain("Approve absence")
      expect(host.textContent).toContain("Pending")
      expect(host.textContent).toContain("Approved")
      expect(host.textContent).toContain("Employee")
      expect(host.textContent).toContain("up to 250 characters")
      expect(host.textContent).not.toContain("Motivo reservado")

      const observation = host.querySelector<HTMLTextAreaElement>(
        "#absence-resolution-observation"
      )!
      observation.value = "  Servicios reasignados  "
      observation.dispatchEvent(new Event("input"))
      await settleOverlay(s)
      await s.click(decisionButton("Approve absence"), "Approve absence")

      const patch = s.http.expectOne({ url: `${api}/9/estado`, method: "PATCH" })
      expect(patch.request.body).toEqual({
        estado: "APROBADA",
        observacion: "Servicios reasignados"
      })
      patch.flush(dto(9, "APROBADA", { fechaResolucion: stamp }))
      await settleOverlay(s)

      expect(s.toast.success).toHaveBeenCalledTimes(1)
      expect(s.toast.success).toHaveBeenCalledWith("Absence approved.")
      s.listRequest().flush(page([dto(9, "APROBADA", { fechaResolucion: stamp })]))
      await s.settle()
      expect(decisionHost()).toBeNull()
      s.http.expectNone(() => true)
    })

    it("states a denied queue in English without rendering protected content", async () => {
      const s = await english()
      s.listRequest().flush(page([dto()]))
      await s.settle()
      await s.filter("APROBADA")
      s.listRequest(0, 20, "APROBADA").flush(
        { mensaje: "RAW DENIAL DETAIL" },
        { status: 403, statusText: "Forbidden" }
      )
      await s.settle()

      const text = s.element().textContent!
      expect(text).toContain("You do not have permission to review staff absences.")
      expect(text).not.toContain("Motivo reservado 9")
      expect(text).not.toContain("RAW DENIAL DETAIL")
      expect(s.element().querySelectorAll("[data-absence]").length).toBe(0)
      expect(decisionButton("Approve")).toBeUndefined()
      s.http.expectNone(() => true)
    })

    it("re-renders on a confirmed locale change without remounting or re-reading", async () => {
      const locale = signal<"es" | "en">("es")
      const s = await setup({ locale: () => locale() })
      s.listRequest().flush(page([dto()]))
      await s.settle()
      expect(s.element().textContent).toContain("Ausencias del personal")
      expect(s.element().textContent).toContain("Pendiente")

      const element = s.element()
      locale.set("en")
      await s.settle()

      expect(s.element()).toBe(element)
      const text = s.element().textContent!
      expect(text).toContain("Staff absences")
      expect(text).not.toContain("Ausencias del personal")
      // Only the authored copy moves: the supplied record stays exactly as it arrived.
      expect(text).toContain("Motivo reservado 9")
      expect(text).toContain("Pending")
      s.http.expectNone(() => true)
    })
  })
})
