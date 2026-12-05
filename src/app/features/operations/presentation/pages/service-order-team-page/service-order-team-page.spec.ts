import { provideLocationMocks } from "@angular/common/testing"
import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { Component, PLATFORM_ID } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { HotToastService } from "@ngxpert/hot-toast"
import { BehaviorSubject } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { CustomerHistoryStore } from "@/app/features/customers/presentation/state/customer-history.store"
import { provideFieldOperationsReads } from "@/app/features/field-operations/field-operations.providers"
import { provideOperationsRequestReads } from "../../../operations.providers"
import { createCaller } from "../../state/service-orders-create.store.testing"
import { agendaDto } from "../../state/agenda.testing"
import { ServiceOrderDetailPage } from "../service-order-detail-page/service-order-detail-page"
import { orderDetailApi } from "../service-order-detail-page/service-order-detail-page.testing"
import {
  manualDetailDto,
  staffDto,
  staffPageDto,
  staffUrl
} from "../service-order-detail-page/service-order-manual.testing"
import { ServiceOrderTeamPage } from "./service-order-team-page"

const availabilityUrl = `${orderDetailApi}/17/asignaciones/disponibilidad`
const agendaUrl = "https://api.example.test/api/agenda"
const staffDetailUrl = `${staffUrl}/21`

/** One blocking flag per requested candidate, in the order the request asked them. */
const availabilityDto = (staffIds = [21], blocked: readonly number[] = []) => ({
  idOrden: 17,
  fecha: "2024-02-29",
  candidatos: staffIds.map(idPersonal => ({
    idPersonal,
    ausenciaAprobada: blocked.includes(idPersonal)
  }))
})

@Component({ selector: "app-test-team-order-destination", template: "<p>Detalle de la orden</p>" })
class OrderDestination {}

const identity = (id = 19) => createCaller(id)
const originalScrollIntoView = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  "scrollIntoView"
)

afterEach(() => {
  TestBed.inject(HttpTestingController).verify()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  if (originalScrollIntoView)
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", originalScrollIntoView)
  else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView")
})

// T3 owner-boundary evidence: the page, its root store actions and the HTTP wire.
describe("order team assignment page", () => {
  async function setup(
    options: { url?: string; server?: boolean; guest?: boolean; dto?: unknown } = {}
  ) {
    const session = new BehaviorSubject<AuthSession | null>(
      options.guest ? null : (identity() as AuthSession)
    )
    const success = vi.fn()
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    )
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      writable: true,
      value: () => {}
    })
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideLocationMocks(),
        provideOperationsRequestReads(),
        provideFieldOperationsReads(),
        { provide: API_URL, useValue: "https://api.example.test" },
        { provide: PLATFORM_ID, useValue: options.server ? "server" : "browser" },
        { provide: AuthStore, useFactory: () => ({ session: () => session.value }) },
        { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
        { provide: CustomerHistoryStore, useValue: { invalidateCustomer: vi.fn() } },
        provideRouter([
          {
            path: "admin/operations/orders/:id/team",
            component: ServiceOrderTeamPage,
            providers: [{ provide: HotToastService, useValue: { success } }]
          },
          { path: "admin/operations/orders/:id", component: ServiceOrderDetailPage },
          { path: "away", component: OrderDestination }
        ])
      ]
    })
    const http = TestBed.inject(HttpTestingController)
    const harness = await RouterTestingHarness.create(
      options.url ?? "/admin/operations/orders/17/team?page=1&size=5"
    )
    const settle = async () => {
      harness.detectChanges()
      await harness.fixture.whenStable()
      harness.detectChanges()
      await Promise.resolve()
      await harness.fixture.whenStable()
      harness.detectChanges()
    }
    await settle()
    const root = () => harness.routeNativeElement!
    const text = () => root().textContent ?? ""
    const button = (name: string, within: ParentNode = root()) =>
      [...within.querySelectorAll<HTMLButtonElement>("button")].find(
        item => item.textContent?.trim() === name || item.getAttribute("aria-label") === name
      )
    const click = async (name: string, within: ParentNode = root()) => {
      const target = button(name, within)
      expect(target, name).toBeDefined()
      expect(target!.disabled).toBe(false)
      target!.click()
      await settle()
    }
    const fill = async (id: string, value: string | boolean) => {
      const control = root().querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)
      expect(control, id).not.toBeNull()
      if (typeof value === "boolean") (control as HTMLInputElement).checked = value
      else control!.value = value
      control!.dispatchEvent(new Event("input", { bubbles: true }))
      control!.dispatchEvent(new Event("change", { bubbles: true }))
      control!.dispatchEvent(new Event("blur"))
      await settle()
    }
    /** One explicit role choice through the composed Helm select (public interaction only). */
    const chooseRole = async (staffId: number, role: "RESPONSABLE" | "APOYO") => {
      const trigger = root().querySelector<HTMLButtonElement>(`#order-team-role-${staffId}`)!
      expect(trigger, `role trigger ${staffId}`).not.toBeNull()
      trigger.click()
      await settle()
      const item = [...document.querySelectorAll<HTMLElement>("hlm-select-item")].find(
        element => element.textContent?.trim() === role
      )
      expect(item, `role option ${role}`).toBeDefined()
      item!.click()
      await settle()
    }
    const submit = async () => {
      const form = root().querySelector("form")
      expect(form, "assignment form").not.toBeNull()
      form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
      await settle()
    }
    const read = () =>
      http.expectOne(request => request.url === `${orderDetailApi}/17` && request.method === "GET")
    const availabilityRead = () =>
      http.expectOne(request => request.url === availabilityUrl && request.method === "GET")
    const staffRead = () =>
      http.expectOne(request => request.url === staffUrl && request.method === "GET")
    const put = () =>
      http.expectOne(
        request => request.url === `${orderDetailApi}/17/asignaciones` && request.method === "PUT"
      )
    /**
     * Entry reads the order once and one verified active-staff page; nothing else. The absence
     * check of the captured team is answered here, so no test leaves a request unflushed.
     */
    const loaded = async (absence?: unknown | "fail") => {
      const dto = options.dto ?? manualDetailDto()
      read().flush(dto)
      staffRead().flush(staffPageDto([23]))
      await settle()
      if (absence === undefined) return
      const check = availabilityRead()
      if (absence === "fail") check.flush({}, { status: 403, statusText: "Forbidden" })
      else check.flush(absence as Record<string, unknown>)
      await settle()
    }
    /** A confirmed write invalidates the order: every admitted detail read is answered here. */
    const flushDetailReads = async (dto = manualDetailDto()) => {
      for (let pass = 0; pass < 3; pass++) {
        const reads = http.match(
          request => request.url === `${orderDetailApi}/17` && request.method === "GET"
        )
        if (!reads.length) return
        reads.filter(request => !request.cancelled).forEach(request => request.flush(dto))
        await settle()
      }
    }
    return {
      flushDetailReads,
      http,
      harness,
      session,
      success,
      settle,
      root,
      text,
      button,
      click,
      fill,
      chooseRole,
      submit,
      read,
      availabilityRead,
      staffRead,
      put,
      loaded
    }
  }

  it("states the first assignment when the order has no team yet", async () => {
    const empty = manualDetailDto()
    empty.orden.asignados = []
    const s = await setup({ dto: empty })
    await s.loaded()
    expect(s.text()).toContain("Asignar equipo")
    expect(s.text()).not.toContain("Cambiar equipo")
    // No candidates: nothing is verified, and nothing is asked to the server either.
    s.http.expectNone(request => request.url === availabilityUrl)
  })

  it("states the change, with the supplied original team, when the order has a team", async () => {
    const s = await setup()
    await s.loaded(availabilityDto([21]))
    expect(s.text()).toContain("Cambiar equipo")
    expect(s.text()).toContain("Equipo actual (1)")
    expect(s.text()).toContain("Guardar cambio de equipo")
  })

  it("blocks assignment before a current schedule exists, without an availability read", async () => {
    const dto = manualDetailDto()
    dto.orden.programacion = null
    const s = await setup({ dto })
    await s.loaded()
    expect(s.text()).toContain("Programa antes de asignar")
    expect(s.root().querySelector("form")).toBeNull()
    expect(
      [...s.root().querySelectorAll("a")].some(link =>
        /Programar la orden/.test(link.textContent ?? "")
      )
    ).toBe(true)
    s.http.expectNone(request => request.url === availabilityUrl)
    s.http.expectNone(request => request.method === "PUT")
  })

  it("blocks a nonempty save until the absence check is verified, then retries it explicitly", async () => {
    const s = await setup()
    await s.loaded("fail")
    expect(s.text()).toContain("No se pudo verificar la ausencia")
    await s.fill("order-team-confirm", true)
    await s.submit()
    s.http.expectNone(request => request.method === "PUT")
    expect(s.text()).toContain("Verifica la ausencia del equipo")
    await s.click("Reintentar verificación")
    const retry = s.availabilityRead()
    expect(retry.request.params.getAll("idPersonal")).toEqual(["21"])
    retry.flush(availabilityDto([21]))
    await s.settle()
    expect(s.text()).toContain("Ningún integrante tiene una ausencia aprobada")
    await s.submit()
    const write = s.put()
    expect(write.request.body).toEqual({ asignaciones: [{ idPersonal: 21, rol: "RESPONSABLE" }] })
    write.flush(manualDetailDto().orden)
    await s.settle()
    expect(s.success).toHaveBeenCalledTimes(1)
    await s.flushDetailReads()
  })

  it("blocks the save for a flagged candidate and draws the all-day flag of the focused day", async () => {
    const s = await setup()
    await s.loaded(availabilityDto([21], [21]))
    expect(s.text()).toContain("ausencia aprobada en la fecha programada")
    await s.fill("order-team-confirm", true)
    await s.submit()
    s.http.expectNone(request => request.method === "PUT")
    expect(s.text()).toContain("Retira a los integrantes")
    // The calendar is only read on explicit focus, and only then is the day flagged.
    await s.click("Ver calendario")
    s.http.expectOne(request => request.url === staffDetailUrl).flush(staffDto(21))
    s.http.expectOne(request => request.url === agendaUrl).flush([agendaDto()])
    await s.settle()
    expect(s.root().querySelector("[data-agenda-blocked]")).not.toBeNull()
  })

  it("treats a mismatched absence answer as unverified instead of a clearance", async () => {
    const s = await setup()
    await s.loaded({ ...availabilityDto([21]), fecha: "2024-03-01" })
    expect(s.text()).toContain("no corresponde al horario o al equipo actual")
    await s.fill("order-team-confirm", true)
    await s.submit()
    s.http.expectNone(request => request.method === "PUT")
  })

  it("shows the documented refusals as actionable copy and keeps the draft", async () => {
    const s = await setup()
    await s.loaded(availabilityDto([21]))
    await s.fill("order-team-confirm", true)
    await s.submit()
    s.put().flush(
      { codigo: 409, errores: { agenda: "AUSENCIA_APROBADA" } },
      { status: 409, statusText: "Conflict" }
    )
    await s.settle()
    expect(s.text()).toContain("ausencia aprobada en esa fecha")
    expect(s.text()).toContain("Personal capturado")
    s.http.expectNone(request => request.method === "PUT")

    await s.submit()
    s.put().flush({}, { status: 403, statusText: "Forbidden" })
    await s.settle()
    expect(s.text()).toContain("No tienes permiso")
  })

  // S1/S7 — the user's correction: «no me muestra el tipo de error». The refused save must name
  // the detected reason, a markerless 400 must read as an explicit server refusal, and only a
  // genuinely unconfirmed outcome may keep the uncertain copy.
  it("heads the typed availability refusal with its own reason instead of the generic title", async () => {
    const s = await setup()
    await s.loaded(availabilityDto([21]))
    await s.fill("order-team-confirm", true)
    await s.submit()
    s.put().flush(
      {
        codigo: 400,
        mensaje: "RAW-SENSITIVE fuera de disponibilidad",
        errores: { agenda: "FUERA_DE_DISPONIBILIDAD" }
      },
      { status: 400, statusText: "Bad Request" }
    )
    await s.settle()
    const notice = s.root().querySelector<HTMLElement>("[data-team-notice]")
    expect(notice, "refusal notice").not.toBeNull()
    expect(notice!.textContent).toContain("El horario queda fuera del horario laboral del equipo")
    expect(notice!.textContent).toContain("de parte del equipo")
    expect(s.text()).not.toContain("No se confirmó el equipo")
    // The raw backend sentence never reaches the page.
    expect(s.text()).not.toContain("RAW-SENSITIVE")
    // The draft survives the refusal and no write is replayed.
    expect(s.text()).toContain("Personal capturado")
    s.http.expectNone(request => request.method === "PUT")
  })

  it("states a markerless 400 as an explicit server rejection with an actionable fallback", async () => {
    const s = await setup()
    await s.loaded(availabilityDto([21]))
    await s.fill("order-team-confirm", true)
    await s.submit()
    s.put().flush(
      { codigo: 400, mensaje: "RAW-SENSITIVE", timestamp: "2026-01-01T00:00:00Z" },
      { status: 400, statusText: "Bad Request" }
    )
    await s.settle()
    const notice = s.root().querySelector<HTMLElement>("[data-team-notice]")
    expect(notice, "refusal notice").not.toBeNull()
    expect(notice!.textContent).toContain("El servidor rechazó los datos enviados")
    expect(notice!.textContent).toContain("Revisa el horario, la disponibilidad del equipo")
    // No reason is invented for a refusal that stated none, and it is not sold as uncertainty.
    expect(s.text()).not.toContain("de parte del equipo")
    expect(s.text()).not.toContain("pudo haberse procesado")
    expect(s.text()).not.toContain("RAW-SENSITIVE")
    s.http.expectNone(request => request.method === "PUT")
  })

  it("keeps the generic conflict copy for a markerless 409", async () => {
    const s = await setup()
    await s.loaded(availabilityDto([21]))
    await s.fill("order-team-confirm", true)
    await s.submit()
    s.put().flush(
      { codigo: 409, mensaje: "RAW-SENSITIVE" },
      { status: 409, statusText: "Conflict" }
    )
    await s.settle()
    const notice = s.root().querySelector<HTMLElement>("[data-team-notice]")
    expect(notice, "refusal notice").not.toBeNull()
    expect(notice!.textContent).toContain("El estado del servicio no acepta este cambio")
    expect(notice!.textContent).toContain("La orden o la disponibilidad cambió")
    expect(s.text()).not.toContain("RAW-SENSITIVE")
  })

  it("keeps the uncertainty copy when the outcome was not confirmed", async () => {
    const s = await setup()
    await s.loaded(availabilityDto([21]))
    await s.fill("order-team-confirm", true)
    await s.submit()
    s.put().flush({}, { status: 500, statusText: "Server Error" })
    await s.settle()
    const notice = s.root().querySelector<HTMLElement>("[data-team-notice]")
    expect(notice, "refusal notice").not.toBeNull()
    expect(notice!.textContent).toContain("No se pudo confirmar la operación")
    expect(notice!.textContent).toContain("pudo haberse procesado")
    expect(s.text()).not.toContain("El servidor rechazó los datos enviados")
  })

  it("reveals the refusal at the save point without losing the draft", async () => {
    const s = await setup()
    await s.loaded(availabilityDto([21]))
    await s.fill("order-team-confirm", true)
    await s.submit()
    s.put().flush(
      { codigo: 400, errores: { agenda: "CHOQUE_DE_HORARIO" } },
      { status: 400, statusText: "Bad Request" }
    )
    await s.settle()
    const notice = s.root().querySelector<HTMLElement>("[data-team-notice]")
    expect(notice, "refusal notice").not.toBeNull()
    // Perceivable without hunting for it, and reachable by the keyboard it stole nothing from.
    expect(notice!.getAttribute("role")).toBe("alert")
    expect(notice!.getAttribute("tabindex")).toBe("-1")
    expect(document.activeElement).toBe(notice)
    expect(notice!.textContent).toContain("El equipo ya tiene otro servicio en ese horario")
    // The draft and its confirmation are intact for an explicit retry.
    expect(s.text()).toContain("Personal capturado")
    expect(s.root().querySelector<HTMLInputElement>("#order-team-confirm")!.checked).toBe(true)
  })

  it("keeps the team editor and the calendar side by side in one desktop row", async () => {
    const s = await setup()
    await s.loaded(availabilityDto([21]))
    await s.click("Ver calendario")
    s.http.expectOne(request => request.url === staffDetailUrl).flush(staffDto(21))
    s.http.expectOne(request => request.url === agendaUrl).flush([agendaDto()])
    await s.settle()
    const workspace = s.root().querySelector<HTMLElement>("[data-team-workspace]")
    expect(workspace, "one workspace row").not.toBeNull()
    const editor = workspace!.querySelector<HTMLElement>("[data-team-editor]")
    const calendar = workspace!.querySelector<HTMLElement>("[data-team-calendar]")
    expect(editor, "team editor region").not.toBeNull()
    expect(calendar, "calendar region").not.toBeNull()
    // Both regions are children of the same row, so neither is behind the whole member list.
    expect(editor!.parentElement).toBe(workspace)
    expect(calendar!.parentElement).toBe(workspace)
    expect(workspace!.className).toContain("lg:grid-cols-")
    expect(workspace!.className).toContain("min-w-0")
    // Mobile stays stacked: one column until the large breakpoint, never two.
    expect(workspace!.className).not.toMatch(/\bgrid-cols-[12]\b/)
    for (const region of [editor!, calendar!]) {
      // Shrinkable regions: the page never gains a horizontal scrollbar of its own.
      expect(region.className).toContain("min-w-0")
      expect(region.className).not.toMatch(/\bw-\[/)
    }
    // The framing each region owns is unchanged: the picker left, the board right.
    expect(editor!.querySelector("#order-team-search")).not.toBeNull()
    expect(calendar!.querySelector("app-agenda-board")).not.toBeNull()
    expect(calendar!.textContent).toContain("Calendario del candidato")
    expect(calendar!.textContent).toContain("Horario semanal registrado")
  })

  it("adds a member from the verified page and sends the whole replacement once", async () => {
    const s = await setup()
    await s.loaded(availabilityDto([21]))
    const trigger = s.root().querySelector<HTMLButtonElement>("#order-team-search")!
    trigger.click()
    await s.settle()
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(item =>
      item.textContent?.includes("Personal 23")
    )
    expect(option, "verified staff option").toBeDefined()
    option!.click()
    await s.settle()
    await s.click("Agregar al equipo")
    const probe = s.availabilityRead()
    expect(probe.request.params.getAll("idPersonal")).toEqual(["21", "23"])
    probe.flush(availabilityDto([21, 23]))
    await s.settle()
    expect(s.text()).toContain("Se agrega: Personal 23")
    await s.chooseRole(23, "APOYO")
    await s.fill("order-team-confirm", true)
    await s.submit()
    const write = s.put()
    expect(write.request.body).toEqual({
      asignaciones: [
        { idPersonal: 21, rol: "RESPONSABLE" },
        { idPersonal: 23, rol: "APOYO" }
      ]
    })
    write.flush(manualDetailDto().orden)
    await s.settle()
    await s.flushDetailReads()
    s.http.expectNone(request => request.method === "PUT")
  })

  it("selects a role with the keyboard on the composed select", async () => {
    const dto = manualDetailDto()
    // A supplied role the frontend does not recognize requires an explicit choice.
    dto.orden.asignados[0].rol = "APOYO_NUEVO"
    const s = await setup({ dto })
    await s.loaded(availabilityDto([21]))
    const trigger = s.root().querySelector<HTMLButtonElement>("#order-team-role-21")!
    expect(trigger, "role trigger").not.toBeNull()
    expect(trigger.textContent).toContain("Elige un rol")
    trigger.focus()
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }))
    await s.settle()
    // The listbox is open in the overlay: the key manager owns the active option.
    expect(document.querySelectorAll("hlm-select-item").length).toBe(2)
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
    await s.settle()
    expect(trigger.textContent).toContain("RESPONSABLE")
    await s.fill("order-team-confirm", true)
    await s.submit()
    const write = s.put()
    expect(write.request.body).toEqual({ asignaciones: [{ idPersonal: 21, rol: "RESPONSABLE" }] })
    write.flush(manualDetailDto().orden)
    await s.settle()
    await s.flushDetailReads()
  })

  it("removes the whole team only with the destructive confirmation", async () => {
    const s = await setup()
    await s.loaded(availabilityDto([21]))
    await s.click("Retirar a Personal capturado")
    expect(s.text()).toContain("TODAS las asignaciones")
    await s.submit()
    s.http.expectNone(request => request.method === "PUT")
    await s.fill("order-team-confirm", true)
    await s.submit()
    const write = s.put()
    expect(write.request.body).toEqual({ asignaciones: [] })
    write.flush(manualDetailDto().orden)
    await s.settle()
    await s.flushDetailReads()
    expect(s.success).toHaveBeenCalledWith("Cambio de equipo confirmado.")
  })

  it("blocks a duplicate submit and cancels the pending write on session replacement", async () => {
    const s = await setup()
    await s.loaded(availabilityDto([21]))
    await s.fill("order-team-confirm", true)
    await s.submit()
    const write = s.put()
    await s.submit()
    s.http.expectNone(request => request.method === "PUT")
    expect(s.button("Cancelar")!.disabled).toBe(true)
    expect(s.button("Guardando…")!.disabled).toBe(true)
    s.session.next(identity(20))
    await s.settle()
    expect(write.cancelled).toBe(true)
    expect(s.success).not.toHaveBeenCalled()
    // The replaced session reads its own owner only: the page re-reads what it needs.
    const answer = async () => {
      s.http
        .match(request => request.url === `${orderDetailApi}/17`)
        .filter(request => !request.cancelled)
        .forEach(request => request.flush(manualDetailDto()))
      s.http
        .match(request => request.url === staffUrl)
        .filter(request => !request.cancelled)
        .forEach(request => request.flush(staffPageDto([23])))
      await s.settle()
    }
    await answer()
    await answer()
    s.http
      .match(request => request.url === availabilityUrl)
      .filter(request => !request.cancelled)
      .forEach(request => request.flush(availabilityDto([21])))
    await s.settle()
  })

  it("cancels a pending write when the owner changes and on destruction", async () => {
    const s = await setup()
    await s.loaded(availabilityDto([21]))
    await s.fill("order-team-confirm", true)
    await s.submit()
    const write = s.put()
    s.harness.fixture.destroy()
    expect(write.cancelled).toBe(true)
    expect(s.success).not.toHaveBeenCalled()
  })

  it.each(["server", "guest"] as const)(
    "dispatches no read, write or calendar work for %s",
    async mode => {
      const s = await setup({ server: mode === "server", guest: mode === "guest" })
      s.http.expectNone(() => true)
      expect(s.root().textContent).not.toContain("Equipo propuesto")
    }
  )

  it("dispatches nothing for a malformed route id", async () => {
    const s = await setup({ url: "/admin/operations/orders/2147483648/team" })
    s.http.expectNone(request => request.url.startsWith(orderDetailApi))
    expect(s.text()).toContain("no es válido")
  })
})
