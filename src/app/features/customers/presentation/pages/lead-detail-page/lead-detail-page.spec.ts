import { DialogRef as CdkDialogRef } from "@angular/cdk/dialog"
import { getDebugNode, PLATFORM_ID, signal } from "@angular/core"
import { LeadEditor } from "../../components/lead-editor/lead-editor"
import { HotToastService } from "@ngxpert/hot-toast"
import { BrnDialogRef } from "@spartan-ng/brain/dialog"
import { LeadOrigin } from "../../../domain/entities/lead-origin.entity"
import { FunnelStage } from "../../../domain/entities/funnel-stage.entity"
import { TestBed } from "@angular/core/testing"
import { provideRouter, Router } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { BehaviorSubject, Observable, of, Subject } from "rxjs"
import { CheckLeadEmailParams, LeadEmailCheck } from "../../../domain/params/lead-email.params"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { SESSION_LANGUAGE_SOURCE } from "@/app/core/i18n/locale-scope"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { Result } from "@/app/shared/utils/result"
import { PaginationResponse } from "@/app/shared/pagination/pagination.response"
import { CUSTOMERS_ROUTES } from "../../../customers.routes"
import * as Actions from "../../../application/use-cases/acquisition.use-cases"
import { ListCustomersUseCase } from "../../../application/use-cases/list-customers.use-case"
import { GetCustomerStatisticsUseCase } from "../../../application/use-cases/get-customer-statistics.use-case"
import { Lead, LeadWebQuote } from "../../../domain/entities/lead.entity"
import { CustomerError, CustomerErrorCode } from "../../../domain/errors/customer.error"
import { CustomerAcquisitionStore } from "../../state/customer-acquisition.store"

type DetailResult = Result<Lead, CustomerError>
const lead = (
  id = 7,
  observation: string | null = "<b>Texto literal</b>\nhttps://example.test",
  converted = false
) =>
  Lead.create(
    id,
    11,
    12,
    `Prospecto ${id}`,
    null,
    null,
    null,
    observation,
    converted,
    new Date("2026-06-01T12:30:00Z"),
    null
  )

async function setup(
  url = "/admin/customers/leads/7",
  server = false,
  editing = false,
  emailCheck: (
    params: CheckLeadEmailParams
  ) => Observable<Result<LeadEmailCheck, CustomerError>> = () =>
    of(Result.success({ customerExists: false, leadExists: false })),
  locale?: () => "es" | "en"
) {
  const writeResponse = new Subject<DetailResult>()
  const update = vi.fn(() => writeResponse),
    success = vi.fn()
  const origins = new Subject<Result<readonly LeadOrigin[], CustomerError>>()
  const stages = new Subject<Result<readonly FunnelStage[], CustomerError>>()
  const readOrigins = vi.fn(() => origins),
    readStages = vi.fn(() => stages)
  const requests: Subject<DetailResult>[] = []
  const execute = vi.fn(() => {
    const response = new Subject<DetailResult>()
    requests.push(response)
    return response
  })
  const listRequests: Subject<Result<PaginationResponse<Lead>, CustomerError>>[] = []
  const list = vi.fn(() => {
    const response = new Subject<Result<PaginationResponse<Lead>, CustomerError>>()
    listRequests.push(response)
    return response
  })
  const customers = vi.fn(() => of(Result.success({ items: [], total: 0, offset: 40, limit: 10 })))
  const forbiddenAction = vi.fn(() => {
    throw new Error("Unexpected read/write")
  })
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Test", "identity@example.test", null, Date.now() + 600000, 7)
  )
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        {
          path: "admin/customers",
          children: CUSTOMERS_ROUTES.map(route => ({ ...route, canActivate: [] }))
        }
      ]),
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      { provide: Actions.GetLeadUseCase, useValue: { execute } },
      { provide: Actions.ListLeadsUseCase, useValue: { execute: list } },
      {
        provide: Actions.CheckLeadEmailUseCase,
        useValue: { execute: emailCheck }
      },
      { provide: ListCustomersUseCase, useValue: { execute: customers } },
      // The CRM shell owns both KPI aggregates; keep them stubbed so only the consumer is exercised.
      {
        provide: GetCustomerStatisticsUseCase,
        useValue: { execute: () => of(Result.success({ total: 0, activos: 0, inactivos: 0 })) }
      },
      {
        provide: Actions.GetLeadStatisticsUseCase,
        useValue: { execute: () => of(Result.success({ total: 0, convertidos: 0, pendientes: 0 })) }
      },
      { provide: Actions.ListLeadOriginsUseCase, useValue: { execute: readOrigins } },
      { provide: Actions.ListFunnelStagesUseCase, useValue: { execute: readStages } },
      ...[
        Actions.ListLeadFollowUpsUseCase,
        Actions.ConvertLeadUseCase,
        Actions.CreateLeadUseCase,
        Actions.UpdateLeadUseCase
      ].map(provide => ({ provide, useValue: { execute: forbiddenAction } })),
      ...(editing
        ? [
            { provide: Actions.UpdateLeadUseCase, useValue: { execute: update } },
            { provide: Actions.ListLeadOriginsUseCase, useValue: { execute: readOrigins } },
            { provide: Actions.ListFunnelStagesUseCase, useValue: { execute: readStages } }
          ]
        : []),
      ...(locale ? [{ provide: SESSION_LANGUAGE_SOURCE, useValue: locale }] : []),
      ...(server ? [{ provide: PLATFORM_ID, useValue: "server" }] : [])
    ]
  })
  const harness = await RouterTestingHarness.create(url)
  // The routed parent is the CRM shell (navigation + KPIs), so scope every assertion helper to
  // the routed consumer inside its outlet and read the route-local toast from that consumer.
  const consumer = (selector: string) =>
    harness.routeNativeElement!.querySelector<HTMLElement>(selector)
  const element = () => (consumer("app-lead-detail-page") ?? consumer("app-leads-page"))!
  if (editing)
    vi.spyOn(
      getDebugNode(consumer("app-lead-detail-page")!)!.injector.get(HotToastService),
      "success"
    ).mockImplementation(success)
  const settle = async () => {
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }
  await settle()
  const respond = async (value: DetailResult) => {
    requests.at(-1)!.next(value)
    requests.at(-1)!.complete()
    await settle()
  }
  const click = async (text: string) => {
    const target = Array.from(element().querySelectorAll<HTMLElement>("a, button")).find(
      item => item.textContent?.trim() === text
    )
    expect(target, text).toBeDefined()
    target!.click()
    await settle()
  }
  return {
    harness,
    element,
    execute,
    list,
    listRequests,
    requests,
    session,
    respond,
    click,
    settle,
    forbiddenAction,
    customers,
    update,
    success,
    writeResponse,
    origins,
    stages,
    readOrigins,
    readStages
  }
}
afterEach(() => vi.restoreAllMocks())

describe("Lead read-only detail and independent return context", () => {
  it("loads only the selected lead, shows provided UTC/null/plain text fields without synthetic customer linkage", async () => {
    const s = await setup()
    expect(s.execute).toHaveBeenCalledExactlyOnceWith(7)
    expect(s.readOrigins).not.toHaveBeenCalled()
    expect(s.readStages).not.toHaveBeenCalled()
    expect(s.element().textContent).toContain("Cargando prospecto")
    expect(s.element().textContent).not.toContain("No registrado")
    await s.respond(Result.success(lead()))
    expect(s.element().querySelector("app-catalog-frame")).not.toBeNull()
    for (const text of [
      "Prospecto 7",
      "11",
      "12",
      "No convertido",
      "No registrado",
      "2026-06-01T12:30:00.000Z",
      "<b>Texto literal</b>",
      "https://example.test"
    ])
      expect(s.element().textContent).toContain(text)
    expect(s.element().querySelector("b, a[href='https://example.test'], input, select")).toBeNull()
    expect(s.element().textContent).not.toMatch(/Cliente vinculado|Crear/)
    expect(s.element().querySelector("app-catalog-frame header")?.textContent).toContain(
      "Convertir a cliente"
    )
    expect(s.forbiddenAction).not.toHaveBeenCalled()
    expect(s.list).not.toHaveBeenCalled()
    expect(s.customers).not.toHaveBeenCalled()
    expect(s.element().querySelector("a")?.getAttribute("href")).toBe(
      "/admin/customers/leads?offset=0&limit=20"
    )
  })

  it("preserves converted flag, supplied contacts/address/actor and null observation without inventing values", async () => {
    const s = await setup()
    await s.respond(
      Result.success(
        Lead.create(
          7,
          11,
          12,
          "Nombre",
          "lead@example.test",
          "555",
          "Dirección real",
          null,
          true,
          new Date(0),
          15
        )
      )
    )
    for (const text of [
      "Convertido",
      "lead@example.test",
      "555",
      "Dirección real",
      "15",
      "No registrado",
      "1970-01-01T00:00:00.000Z"
    ])
      expect(s.element().textContent).toContain(text)
    expect(s.forbiddenAction).not.toHaveBeenCalled()
  })

  it.each(["0", "-1", "1.5", "2147483648", "abc", "1e2", "+7", "7x"])(
    "rejects invalid route ID %s before any reads",
    async id => {
      const s = await setup(`/admin/customers/leads/${encodeURIComponent(id)}`)
      expect(s.element().textContent).toContain("Identificador de prospecto inválido")
      expect(s.execute).not.toHaveBeenCalled()
      expect(s.forbiddenAction).not.toHaveBeenCalled()
    }
  )

  it.each([
    ["FORBIDDEN", "No tienes permiso"],
    ["UNAUTHENTICATED", "Vuelve a iniciar sesión"],
    ["NETWORK", "No se pudo cargar"],
    ["UNCONFIGURED", "no está disponible en este entorno"],
    ["INVALID_RESPONSE", "No se pudo cargar"]
  ] as [CustomerErrorCode, string][])(
    "shows safe %s transient failure and explicit retry, never false empty",
    async (code, text) => {
      const s = await setup()
      await s.respond(Result.failure(new CustomerError(code)))
      expect(s.element().querySelector('[role="alert"]')?.textContent).toContain(text)
      expect(s.element().textContent).not.toContain("No registrado")
      expect(s.element().querySelector("[data-lead-unavailable]")).toBeNull()
      await s.click("Reintentar")
      expect(s.execute).toHaveBeenCalledTimes(2)
      await s.respond(Result.success(lead()))
      expect(s.element().textContent).toContain("Prospecto 7")
    }
  )

  it("renders the typed LEAD_NOT_FOUND as the definitive absence with no retry affordance", async () => {
    const s = await setup()
    const labels = () =>
      Array.from(s.element().querySelectorAll("button")).map(b => b.textContent?.trim())
    await s.respond(Result.failure(new CustomerError("LEAD_NOT_FOUND")))
    expect(s.element().textContent).toContain("No se encontró el prospecto")
    expect(s.element().querySelector("[data-lead-unavailable]")).not.toBeNull()
    expect(s.element().textContent).toContain("no cambiará el resultado")
    expect(s.element().textContent).not.toContain("No registrado")
    // Repeating the same GET cannot produce the record, so no retry is offered for this state.
    expect(labels()).not.toContain("Reintentar")
    expect(s.execute).toHaveBeenCalledTimes(1)
    // A transient failure on the next record still offers its retry and its own alert.
    await s.harness.navigateByUrl("/admin/customers/leads/8")
    await s.settle()
    await s.respond(Result.failure(new CustomerError("NETWORK")))
    expect(s.element().querySelector("[data-lead-unavailable]")).toBeNull()
    expect(labels()).toContain("Reintentar")
    expect(s.element().textContent).toContain("No se pudo cargar el prospecto")
    await s.click("Reintentar")
    expect(s.execute).toHaveBeenLastCalledWith(8)
    await s.respond(Result.success(lead(8)))
    expect(s.element().textContent).toContain("Prospecto 8")
  })

  it("treats an empty read as invalid rather than fabricated detail", async () => {
    const s = await setup()
    s.requests[0].complete()
    await s.settle()
    expect(s.element().querySelector('[role="alert"]')).not.toBeNull()
    expect(s.element().textContent).not.toContain("No registrado")
  })

  it("keeps verified same-ID stale data on expired revisit, refresh and failure, but never another ID", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(1000)
    const s = await setup()
    await s.respond(Result.success(lead()))
    await s.harness.navigateByUrl("/admin/customers/leads/8")
    await s.settle()
    expect(s.element().textContent).not.toContain("Prospecto 7")
    await s.respond(Result.success(lead(8)))
    clock.mockReturnValue(31000)
    await s.harness.navigateByUrl("/admin/customers/leads/7")
    await s.settle()
    expect(s.element().textContent).toContain("Prospecto 7")
    expect(s.element().textContent).not.toContain("Prospecto 8")
    expect(s.element().textContent).toContain("Actualizando prospecto")
    await s.respond(Result.failure(new CustomerError("NETWORK")))
    expect(s.element().textContent).toContain("desactualizados")
    expect(s.element().textContent).toContain("Prospecto 7")
    await s.click("Reintentar")
    expect(s.execute).toHaveBeenLastCalledWith(7)
    await s.respond(Result.success(lead(7, null)))
    expect(s.element().textContent).not.toContain("desactualizados")
  })

  it("cancels route-old and destroyed reads, fences late completions", async () => {
    const s = await setup()
    const old = s.requests[0]
    await s.harness.navigateByUrl("/admin/customers/leads/8")
    await s.settle()
    expect(old.observed).toBe(false)
    old.next(Result.success(lead()))
    expect(s.element().textContent).not.toContain("Prospecto 7")
    const pending = s.requests[1]
    s.harness.fixture.destroy()
    expect(pending.observed).toBe(false)
    pending.next(Result.success(lead(8)))
    expect(TestBed.inject(CustomerAcquisitionStore).selectLead(8)().data).toBeUndefined()
  })

  it.each(["logout", "replacement"])(
    "clears and cancels on %s, preserving pending/loaded same-session renewal",
    async change => {
      const s = await setup()
      const current = s.session.value!
      s.session.next(
        AuthSession.create(current.name, current.email, current.role, current.expiresAt, current.id)
      )
      await s.settle()
      expect(s.requests[0].observed).toBe(true)
      await s.respond(Result.success(lead()))
      s.session.next(
        AuthSession.create(current.name, current.email, current.role, current.expiresAt, current.id)
      )
      await s.settle()
      expect(s.element().textContent).toContain("Prospecto 7")
      // Select another ID to exercise pending cancellation as well as cached data clearing.
      await s.harness.navigateByUrl("/admin/customers/leads/8")
      await s.settle()
      const pending = s.requests[1]
      s.session.next(
        change === "logout"
          ? null
          : AuthSession.create("Other", "other@example.test", null, current.expiresAt, 8)
      )
      await s.settle()
      expect(pending.observed).toBe(false)
      pending.next(Result.success(lead(8)))
      await s.settle()
      expect(s.element().textContent).not.toMatch(/Prospecto 7|Prospecto 8/)
      expect(s.execute).toHaveBeenCalledTimes(2)
    }
  )

  it("clears a visible verified detail on session replacement without automatically reading as the new owner", async () => {
    const s = await setup()
    await s.respond(Result.success(lead()))
    s.session.next(AuthSession.create("Other", "other@example.test", null, Date.now() + 600000, 8))
    await s.settle()
    expect(s.element().textContent).not.toContain("Prospecto 7")
    expect(s.element().textContent).not.toContain("Texto literal")
    expect(s.execute).toHaveBeenCalledTimes(1)
  })

  it("shares root detail flights, releasing only the destroyed consumer", async () => {
    const s = await setup()
    const other = TestBed.inject(CustomerAcquisitionStore).observeLead(7).subscribe()
    expect(s.execute).toHaveBeenCalledTimes(1)
    s.harness.fixture.destroy()
    expect(s.requests[0].observed).toBe(true)
    other.unsubscribe()
    expect(s.requests[0].observed).toBe(false)
  })

  it.each([
    [0, 1000],
    [214748364700, 100]
  ])(
    "accepts the documented aligned int32 page/size context %s/%s without imposing a local size cap",
    async (offset, limit) => {
      const s = await setup(`/admin/customers/leads?offset=${offset}&limit=${limit}`)
      expect(s.list).toHaveBeenCalledExactlyOnceWith({ offset, limit })
      await s.harness.navigateByUrl(
        `/admin/customers/leads/2147483647?offset=${offset}&limit=${limit}`
      )
      await s.settle()
      expect(s.execute).toHaveBeenCalledExactlyOnceWith(2147483647)
      expect(s.element().querySelector("a")?.getAttribute("href")).toBe(
        `/admin/customers/leads?offset=${offset}&limit=${limit}`
      )
    }
  )

  it("does not dispatch during SSR", async () => {
    const s = await setup("/admin/customers/leads/7", true)
    expect(s.execute).not.toHaveBeenCalled()
  })

  it.each([
    "",
    "?offset=10",
    "?offset=3&limit=2",
    "?offset=-2&limit=2",
    "?offset=0&limit=0",
    "?offset=0&limit=2147483648",
    "?offset=9007199254740992&limit=1",
    "?offset=2147483648&limit=1",
    "?offset=0&limit=5&limit=10",
    "?offset=0&offset=5&limit=5",
    "?offset=1e2&limit=5"
  ])(
    "defaults malformed/missing context %s before the first list read and in detail back link",
    async suffix => {
      const s = await setup(`/admin/customers/leads${suffix}`)
      expect(s.list).toHaveBeenCalledExactlyOnceWith({ offset: 0, limit: 20 })
      await s.harness.navigateByUrl(`/admin/customers/leads/7${suffix}`)
      await s.settle()
      expect(s.element().querySelector("a")?.getAttribute("href")).toBe(
        "/admin/customers/leads?offset=0&limit=20"
      )
    }
  )

  it("keeps customer and lead URL queries independent without changing customer context", async () => {
    const s = await setup("/admin/customers?offset=40&limit=10")
    expect(s.customers).toHaveBeenCalledExactlyOnceWith({ offset: 40, limit: 10 })
    expect(s.list).not.toHaveBeenCalled()
    await s.harness.navigateByUrl("/admin/customers/leads?offset=10&limit=5")
    await s.settle()
    expect(s.list).toHaveBeenCalledExactlyOnceWith({ offset: 10, limit: 5 })
    await s.harness.navigateByUrl("/admin/customers?offset=40&limit=10")
    await s.settle()
    expect(s.customers).toHaveBeenCalledTimes(1)
    expect(s.list).toHaveBeenCalledTimes(1)
  })

  it("restores URL query before HTTP, links desktop/mobile with actual effective metadata and returns through the real back link", async () => {
    const s = await setup("/admin/customers/leads?offset=20&limit=10")
    expect(s.list).toHaveBeenCalledExactlyOnceWith({ offset: 20, limit: 10 })
    s.listRequests[0].next(Result.success({ items: [lead()], total: 45, offset: 10, limit: 5 }))
    s.listRequests[0].complete()
    await s.settle()
    for (const selector of ["[catalogDesktop]", "[catalogMobile]"]) {
      const link = s.element().querySelector<HTMLAnchorElement>(`${selector} a`)!
      expect(link?.getAttribute("href")).toBe("/admin/customers/leads/7?offset=10&limit=5")
      expect(link?.getAttribute("aria-label")).toBe("Ver detalle de Prospecto 7")
    }
    s.element().querySelector<HTMLAnchorElement>("[catalogDesktop] a")!.click()
    await s.settle()
    expect(s.execute).toHaveBeenCalledExactlyOnceWith(7)
    await s.respond(Result.success(lead()))
    await s.click("Volver a prospectos")
    expect(TestBed.inject(Router).url).toBe("/admin/customers/leads?offset=10&limit=5")
    expect(s.list).toHaveBeenLastCalledWith({ offset: 10, limit: 5 })
    expect(s.list).toHaveBeenCalledTimes(2)
    expect(s.readOrigins).toHaveBeenCalledTimes(2)
    expect(s.readStages).toHaveBeenCalledTimes(2)
    expect(s.forbiddenAction).not.toHaveBeenCalled()
  })
})

async function editSetup(
  server = false,
  record = lead(),
  emailCheck?: (params: CheckLeadEmailParams) => Observable<Result<LeadEmailCheck, CustomerError>>,
  locale?: () => "es" | "en"
) {
  const s = await setup(
    "/admin/customers/leads/7?offset=10&limit=5",
    server,
    true,
    emailCheck,
    locale
  )
  const dialog = () => document.querySelector<HTMLElement>("app-lead-editor")!
  const clickDialog = async (text: string) => {
    const button = [...dialog().querySelectorAll<HTMLButtonElement>("button")].find(
      b => b.textContent?.trim() === text
    )
    expect(button, text).toBeDefined()
    button!.click()
    await s.settle()
  }
  const fill = async (field: string, value: string) => {
    const control = dialog().querySelector<HTMLInputElement | HTMLSelectElement>(`#lead-${field}`)!
    control.value = value
    control.dispatchEvent(
      new Event(control.tagName === "SELECT" ? "change" : "input", { bubbles: true })
    )
    control.dispatchEvent(new Event("blur"))
    await s.settle()
  }
  const submit = async () => {
    dialog()
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await s.settle()
  }
  const catalogs = async (originId = 11, stageId = 12) => {
    s.origins.next(Result.success([LeadOrigin.create(originId, "Origen real", null, false)]))
    s.stages.next(Result.success([FunnelStage.create(stageId, "Etapa real", 9, true)]))
    await s.settle()
  }
  const open = async () => {
    await s.respond(Result.success(record))
    await s.click("Editar prospecto")
  }
  const overlay = () => getDebugNode(dialog())!.injector.get(CdkDialogRef).overlayRef
  return { ...s, dialog, clickDialog, fill, submit, catalogs, open, overlay }
}

describe("WP6 editing a legitimately loaded lead", () => {
  it("offers edit only for verified matching detail; preserves converted records and prefills all writable values", async () => {
    const record = Lead.create(
      7,
      11,
      12,
      "Nombre cargado",
      "lead@example.test",
      "ext. A",
      "Dirección",
      "Observación",
      true,
      new Date(0),
      15
    )
    const s = await editSetup(false, record)
    expect(s.element().textContent).not.toContain("Editar prospecto")
    expect(s.readOrigins).not.toHaveBeenCalled()
    await s.open()
    expect(s.element().querySelector("app-catalog-frame header")?.textContent).toContain(
      "Editar prospecto"
    )
    await s.click("Editar prospecto")
    expect(document.querySelectorAll("app-lead-editor")).toHaveLength(1)
    expect(s.dialog().textContent).toContain("Nombre cargado")
    expect(s.dialog().textContent).toContain("ID 7")
    await s.catalogs()
    for (const [field, value] of Object.entries({
      originId: "11",
      stageId: "12",
      name: record.name,
      email: record.email,
      phone: record.phone,
      referenceAddress: record.referenceAddress,
      observation: record.observation
    }))
      expect(s.dialog().querySelector<HTMLInputElement>(`#lead-${field}`)!.value).toBe(value)
    expect(
      s.dialog().querySelector("#lead-isConverted, #lead-registeredAt, #lead-registeredByUserId")
    ).toBeNull()
    expect(s.update).not.toHaveBeenCalled()
  })

  it("keeps saving an edit that preserves the stored email while blocking a changed duplicate", async () => {
    const record = Lead.create(
      7,
      11,
      12,
      "Nombre cargado",
      "ana@example.test",
      null,
      null,
      null,
      false,
      new Date(0),
      15
    )
    const customerMatch = () => of(Result.success({ customerExists: true, leadExists: false }))
    const s = await editSetup(false, record, customerMatch)
    await s.open()
    await s.click("Editar prospecto")
    await s.catalogs()
    expect(s.dialog().querySelector("#lead-email-conflict")).toBeNull()
    await s.fill("name", "Nombre actualizado")
    await s.submit()
    expect(s.update).toHaveBeenCalledExactlyOnceWith({
      id: 7,
      originId: 11,
      stageId: 12,
      name: "Nombre actualizado",
      email: "ana@example.test",
      phone: null,
      referenceAddress: null,
      observation: null,
      comentarioSeguimiento: null
    })
  })

  it("blocks an edit that changes the email to one already registered", async () => {
    const record = Lead.create(
      7,
      11,
      12,
      "Nombre cargado",
      "ana@example.test",
      null,
      null,
      null,
      false,
      new Date(0),
      15
    )
    const s = await editSetup(false, record, () =>
      of(Result.success({ customerExists: true, leadExists: false }))
    )
    await s.open()
    await s.click("Editar prospecto")
    await s.catalogs()
    await s.fill("email", "otro@example.test")
    expect(s.dialog().querySelector("#lead-email-conflict")?.textContent).toContain(
      "Este correo ya está registrado en un cliente."
    )
    await s.submit()
    expect(s.update).not.toHaveBeenCalled()
  })

  it("captures fixed ID and full trimmed/null replacement; confirmed success alone revalidates active detail/inbox exactly once", async () => {
    const s = await editSetup()
    const inbox = TestBed.inject(CustomerAcquisitionStore)
      .observeLeads({ offset: 10, limit: 5 })
      .subscribe()
    s.listRequests[0].next(Result.success({ items: [lead()], total: 45, offset: 10, limit: 5 }))
    await s.open()
    await s.catalogs()
    for (const [field, value] of Object.entries({
      name: " Nuevo ",
      email: " ",
      phone: " ext. A ",
      referenceAddress: " ",
      observation: " <b>literal</b> "
    }))
      await s.fill(field, value)
    // Refreshing the same detail cannot replace the captured editor draft or target.
    const refresh = TestBed.inject(CustomerAcquisitionStore).loadLead(7, true).subscribe()
    await s.respond(Result.success(lead(7, "Otro")))
    await s.submit()
    await s.submit()
    expect(s.update).toHaveBeenCalledExactlyOnceWith({
      id: 7,
      originId: 11,
      stageId: 12,
      name: "Nuevo",
      email: null,
      phone: "ext. A",
      referenceAddress: null,
      observation: "<b>literal</b>",
      comentarioSeguimiento: null
    })
    expect(s.success).not.toHaveBeenCalled()
    expect(s.execute).toHaveBeenCalledTimes(2)
    s.writeResponse.next(Result.success(lead()))
    await s.settle()
    expect(s.success).toHaveBeenCalledExactlyOnceWith("Prospecto actualizado correctamente.")
    expect(s.execute).toHaveBeenCalledTimes(3)
    expect(s.list).toHaveBeenCalledTimes(2)
    expect(s.list).toHaveBeenLastCalledWith({ offset: 10, limit: 5 })
    await s.respond(Result.failure(new CustomerError("NETWORK")))
    expect(s.element().textContent).toContain("desactualizados")
    expect(s.update).toHaveBeenCalledTimes(1)
    expect(s.element().querySelector("a")?.getAttribute("href")).toBe(
      "/admin/customers/leads?offset=10&limit=5"
    )
    refresh.unsubscribe()
    inbox.unsubscribe()
  })

  it("keeps missing loaded association IDs visible and blocks dispatch until explicit verified choices", async () => {
    const s = await editSetup()
    await s.open()
    // El origen cargado (11) no llega en el catálogo; la etapa actual (12) sí.
    await s.catalogs(21, 12)
    for (const [field, id] of [
      ["originId", "11"],
      ["stageId", "12"]
    ])
      expect(s.dialog().querySelector<HTMLSelectElement>(`#lead-${field}`)!.value).toBe(id)
    expect(s.dialog().textContent).toContain("Origen no disponible")
    await s.submit()
    expect(s.update).not.toHaveBeenCalled()
    await s.fill("originId", "21")
    await s.submit()
    expect(s.update).toHaveBeenCalledOnce()
    expect(s.update.mock.calls[0]).toEqual([
      {
        id: 7,
        originId: 21,
        stageId: 12,
        name: "Prospecto 7",
        email: null,
        phone: null,
        referenceAddress: null,
        observation: "<b>Texto literal</b>\nhttps://example.test",
        comentarioSeguimiento: null
      }
    ])
  })

  it("preserves draft and choices on catalog failure, requires explicit verified retry", async () => {
    const s = await editSetup()
    await s.open()
    await s.catalogs()
    await s.fill("name", "Borrador")
    await s.clickDialog("Actualizar orígenes")
    await s.submit()
    expect(s.update).not.toHaveBeenCalled()
    s.origins.next(Result.failure(new CustomerError("NETWORK")))
    await s.settle()
    await s.submit()
    expect(s.update).not.toHaveBeenCalled()
    expect(s.dialog().querySelector<HTMLInputElement>("#lead-name")!.value).toBe("Borrador")
    expect(s.dialog().querySelector<HTMLSelectElement>("#lead-originId")!.value).toBe("11")
    await s.clickDialog("Reintentar orígenes")
    s.origins.next(Result.success([LeadOrigin.create(11, "Origen real", null, false)]))
    await s.settle()
    await s.submit()
    expect(s.update).toHaveBeenCalledOnce()
  })

  it.each(["FORBIDDEN", "NETWORK", "INVALID_RESPONSE", "CONFLICT"] as const)(
    "keeps safe %s failure inline and retries only explicitly",
    async code => {
      const s = await editSetup()
      await s.open()
      await s.catalogs()
      await s.fill("name", " Borrador ")
      await s.submit()
      s.writeResponse.next(Result.failure(new CustomerError(code)))
      await s.settle()
      expect(s.dialog().querySelector('[role="alert"]')).not.toBeNull()
      expect(s.dialog().querySelector<HTMLInputElement>("#lead-name")!.value).toBe(" Borrador ")
      expect(s.success).not.toHaveBeenCalled()
      expect(s.execute).toHaveBeenCalledTimes(1)
      expect(s.update).toHaveBeenCalledTimes(1)
      await s.submit()
      expect(s.update).toHaveBeenCalledTimes(2)
    }
  )

  it("blocks pending dismissal and duplicates, then permits idle cancellation", async () => {
    const s = await editSetup()
    await s.open()
    await s.catalogs()
    const editor = s.dialog()
    const save = vi.spyOn(getDebugNode(editor)!.componentInstance as LeadEditor, "save")
    await s.submit()
    const pending = save.mock.results[0].value as Promise<boolean>
    const overlay = s.overlay()
    expect(
      [...editor.querySelectorAll<HTMLButtonElement>("button")].find(
        b => b.textContent?.trim() === "Cancelar"
      )!.disabled
    ).toBe(true)
    ;(overlay.keydownEvents() as Subject<KeyboardEvent>).next(
      new KeyboardEvent("keydown", { key: "Escape" })
    )
    ;(overlay.backdropClick() as Subject<MouseEvent>).next(new MouseEvent("click"))
    ;(overlay.outsidePointerEvents() as Subject<MouseEvent>).next(new MouseEvent("click"))
    await s.submit()
    expect(s.dialog()).toBe(editor)
    expect(s.update).toHaveBeenCalledOnce()
    s.writeResponse.next(Result.failure(new CustomerError("NETWORK")))
    await pending
    await s.settle()
    expect(s.dialog().querySelector('[role="alert"]')).not.toBeNull()
    expect(
      [...editor.querySelectorAll<HTMLButtonElement>("button")].find(
        b => b.textContent?.trim() === "Cancelar"
      )!.disabled
    ).toBe(false)
    const dialogRef = getDebugNode(editor)!.injector.get(BrnDialogRef)
    await s.clickDialog("Cancelar")
    expect(dialogRef.open).toBe(false)
    editor
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await s.settle()
    expect(s.update).toHaveBeenCalledTimes(1)
    expect(s.success).not.toHaveBeenCalled()
  })

  it.each(["route", "logout", "replacement", "destruction"])(
    "cancels pending write synchronously and fences feedback on %s",
    async change => {
      const s = await editSetup()
      await s.open()
      await s.catalogs()
      await s.submit()
      expect(s.writeResponse.observed).toBe(true)
      if (change === "route") await s.harness.navigateByUrl("/admin/customers/leads/8")
      else if (change === "destruction") s.harness.fixture.destroy()
      else
        s.session.next(
          change === "logout"
            ? null
            : AuthSession.create("Other", "other@example.test", null, Date.now() + 600000, 8)
        )
      expect(s.writeResponse.observed).toBe(false)
      s.writeResponse.next(Result.success(lead()))
      if (change !== "destruction") await s.settle()
      expect(s.success).not.toHaveBeenCalled()
      expect(s.update).toHaveBeenCalledTimes(1)
      if (change === "route") expect(s.element().textContent).not.toContain("Prospecto 7")
    }
  )

  it("cancels catalog reads on route replacement before the new record is loaded", async () => {
    const s = await editSetup()
    await s.open()
    expect(s.origins.observed).toBe(true)
    await s.harness.navigateByUrl("/admin/customers/leads/8")
    expect(s.origins.observed).toBe(false)
    expect(s.stages.observed).toBe(false)
    await s.settle()
    expect(s.element().textContent).not.toContain("Editar prospecto")
  })

  it("preserves same-session renewal and fences post-Result route changes", async () => {
    const s = await editSetup()
    await s.open()
    await s.catalogs()
    await s.fill("name", "Borrador")
    const current = s.session.value!
    s.session.next(
      AuthSession.create(current.name, current.email, current.role, current.expiresAt, current.id)
    )
    await s.settle()
    expect(s.dialog().querySelector<HTMLInputElement>("#lead-name")!.value).toBe("Borrador")
    await s.submit()
    expect(s.writeResponse.observed).toBe(true)
    s.writeResponse.next(Result.success(lead()))
    s.session.next(null)
    await s.settle()
    expect(s.success).not.toHaveBeenCalled()
  })

  it.each(["escape", "backdrop", "outside"])(
    "fences closing-animation submission after idle %s",
    async dismissal => {
      const s = await editSetup()
      await s.open()
      await s.catalogs()
      const editor = s.dialog(),
        overlay = s.overlay()
      if (dismissal === "escape")
        (overlay.keydownEvents() as Subject<KeyboardEvent>).next(
          new KeyboardEvent("keydown", { key: "Escape" })
        )
      else if (dismissal === "backdrop")
        (overlay.backdropClick() as Subject<MouseEvent>).next(new MouseEvent("click"))
      else (overlay.outsidePointerEvents() as Subject<MouseEvent>).next(new MouseEvent("click"))
      editor
        .querySelector("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
      await s.settle()
      expect(s.update).not.toHaveBeenCalled()
      expect(s.success).not.toHaveBeenCalled()
    }
  )

  it("keeps pending edits through same-session renewal and confirms success normally", async () => {
    const s = await editSetup()
    await s.open()
    await s.catalogs()
    await s.submit()
    const current = s.session.value!
    s.session.next(
      AuthSession.create(current.name, current.email, current.role, current.expiresAt, current.id)
    )
    expect(s.writeResponse.observed).toBe(true)
    s.writeResponse.next(Result.success(lead()))
    await s.settle()
    expect(s.success).toHaveBeenCalledExactlyOnceWith("Prospecto actualizado correctamente.")
    expect(s.execute).toHaveBeenCalledTimes(2)
  })

  it("hides mismatched unverified detail and never offers an editor for it", async () => {
    const s = await editSetup()
    await s.respond(Result.success(lead(8)))
    expect(s.element().textContent).not.toContain("Editar prospecto")
    expect(s.element().textContent).not.toContain("Prospecto 8")
    expect(s.readOrigins).not.toHaveBeenCalled()
    expect(s.update).not.toHaveBeenCalled()
  })

  it("does not expose edit or dispatch catalogs/writes in SSR", async () => {
    const s = await editSetup(true)
    expect(s.element().textContent).not.toContain("Editar prospecto")
    expect(s.update).not.toHaveBeenCalled()
    expect(s.readOrigins).not.toHaveBeenCalled()
    expect(s.readStages).not.toHaveBeenCalled()
  })

  // T5e/S1: the editor is attached outside this injector, so the detail page forwards its live
  // locale through the dialog context; this page and its dialogs speak the same language.
  it("opens the editor with the session locale while its own copy speaks that language", async () => {
    const s = await editSetup(false, lead(), undefined, () => "en")
    await s.respond(Result.success(lead()))
    expect(s.element().textContent).toContain("Edit prospect")
    expect(s.element().textContent).not.toContain("Editar prospecto")
    await s.click("Edit prospect")
    // The stage is a level: an earlier one is a rollback and requires the reason, in English too.
    s.origins.next(Result.success([LeadOrigin.create(11, "Origen real", null, false)]))
    s.stages.next(
      Result.success([
        FunnelStage.create(12, "Etapa real", 2, false),
        FunnelStage.create(40, "Etapa previa", 1, false)
      ])
    )
    await s.settle()
    const editor = s.dialog()
    expect(editor.querySelector("h2")?.textContent).toContain("Edit prospect")
    expect(editor.textContent).toContain("Update the prospect's details.")
    expect(editor.textContent).toContain("Reason for the stage change (optional)")
    expect(editor.textContent).toContain(
      "If the stage changes, this comment is recorded as a prospect follow-up."
    )
    expect(editor.textContent).toContain("Save prospect")
    expect(editor.textContent).toContain("Cancel")
    // Supplied record values stay literal in both locales.
    expect(editor.querySelector<HTMLInputElement>("#lead-name")!.value).toBe(lead().name)
    expect(editor.textContent).not.toContain("Guardar prospecto")
    await s.fill("stageId", "40")
    expect(editor.textContent).toContain("Reason for the stage change (required)")
    expect(editor.textContent).toContain("Stepping back a stage requires the reason")
    expect(editor.textContent).not.toContain("Motivo del cambio de etapa")
  })
})

describe("D2 stage-change reason on the lead edit PUT", () => {
  type Harness = Awaited<ReturnType<typeof editSetup>>
  // El orden es un nivel: la actual (12, orden 2) tiene una hermana y el nivel 3 es el siguiente.
  const catalog = async (s: Harness) => {
    s.origins.next(Result.success([LeadOrigin.create(11, "Origen real", null, false)]))
    s.stages.next(
      Result.success([
        FunnelStage.create(40, "Etapa uno", 1, false),
        FunnelStage.create(12, "Etapa dos", 2, false),
        FunnelStage.create(13, "Etapa dos bis", 2, false),
        FunnelStage.create(31, "Etapa tres", 3, true),
        FunnelStage.create(32, "Etapa cuatro", 4, false)
      ])
    )
    await s.settle()
  }
  it("blocks a stage rollback without a reason and sends the trimmed reason when provided", async () => {
    const s = await editSetup()
    await s.open()
    await catalog(s)
    await s.fill("stageId", "40")
    expect(s.dialog().querySelector('label[for="lead-motivo"]')!.textContent).toContain(
      "Motivo del cambio de etapa (obligatorio)"
    )
    await s.submit()
    expect(s.update).not.toHaveBeenCalled()
    expect(s.dialog().querySelector("#lead-motivo-errors")!.textContent).toContain(
      "Indica el motivo del retroceso: qué error o excepción lo motiva."
    )
    await s.fill("motivo", "  Error de etapa  ")
    await s.submit()
    expect(s.update).toHaveBeenCalledExactlyOnceWith({
      id: 7,
      originId: 11,
      stageId: 40,
      name: "Prospecto 7",
      email: null,
      phone: null,
      referenceAddress: null,
      observation: "<b>Texto literal</b>\nhttps://example.test",
      comentarioSeguimiento: "Error de etapa"
    })
    expect(s.success).not.toHaveBeenCalled()
  })
  it("never demands a reason for a same-level sibling and rejects a level jump", async () => {
    const s = await editSetup()
    await s.open()
    await catalog(s)
    await s.fill("stageId", "13")
    expect(s.dialog().querySelector('label[for="lead-motivo"]')!.textContent).toContain(
      "Motivo del cambio de etapa (opcional)"
    )
    await s.fill("stageId", "32")
    await s.submit()
    expect(s.update).not.toHaveBeenCalled()
    expect(s.dialog().querySelector("#stageId-errors")!.textContent).toContain(
      "Avanza una etapa por vez: elige la etapa inmediatamente siguiente."
    )
    await s.fill("stageId", "31")
    await s.submit()
    expect(s.update).toHaveBeenCalledExactlyOnceWith({
      id: 7,
      originId: 11,
      stageId: 31,
      name: "Prospecto 7",
      email: null,
      phone: null,
      referenceAddress: null,
      observation: "<b>Texto literal</b>\nhttps://example.test",
      comentarioSeguimiento: null
    })
  })
  it("moves to a same-level sibling without a reason and without inventing one", async () => {
    const s = await editSetup()
    await s.open()
    await catalog(s)
    await s.fill("stageId", "13")
    await s.submit()
    expect(s.update).toHaveBeenCalledExactlyOnceWith({
      id: 7,
      originId: 11,
      stageId: 13,
      name: "Prospecto 7",
      email: null,
      phone: null,
      referenceAddress: null,
      observation: "<b>Texto literal</b>\nhttps://example.test",
      comentarioSeguimiento: null
    })
  })
  it("sends no reason when the stage does not change, even with typed text", async () => {
    const s = await editSetup()
    await s.open()
    await catalog(s)
    await s.fill("motivo", "  Sin cambio de etapa  ")
    await s.submit()
    expect(s.update).toHaveBeenCalledExactlyOnceWith({
      id: 7,
      originId: 11,
      stageId: 12,
      name: "Prospecto 7",
      email: null,
      phone: null,
      referenceAddress: null,
      observation: "<b>Texto literal</b>\nhttps://example.test",
      comentarioSeguimiento: null
    })
  })
})

describe("Stage catalog gaps on the lead edit PUT", () => {
  type Harness = Awaited<ReturnType<typeof editSetup>>
  // La etapa capturada del prospecto es la 12; el catálogo entregado no la trae.
  const withoutCurrentStage = async (s: Harness) => {
    s.origins.next(Result.success([LeadOrigin.create(11, "Origen real", null, false)]))
    s.stages.next(
      Result.success([
        FunnelStage.create(31, "Etapa tres", 3, true),
        FunnelStage.create(32, "Etapa cuatro", 4, false)
      ])
    )
    await s.settle()
  }
  it("blocks a stage change whose order cannot be resolved and explains the missing catalog entry", async () => {
    const s = await editSetup()
    await s.open()
    await withoutCurrentStage(s)
    expect(s.dialog().textContent).toContain("Etapa no disponible")
    await s.fill("stageId", "31")
    expect(s.dialog().textContent).toContain(
      "La etapa actual del prospecto no está en el catálogo recibido."
    )
    expect(s.dialog().textContent).toContain("Actualiza las")
    await s.submit()
    expect(s.update).not.toHaveBeenCalled()
  })
  it("still saves the other fields when the unchanged stage is missing from the catalog", async () => {
    const s = await editSetup()
    await s.open()
    await withoutCurrentStage(s)
    // Sin cambio de etapa no hay orden que resolver: editar los demás datos sigue disponible.
    expect(s.dialog().textContent).not.toContain(
      "La etapa actual del prospecto no está en el catálogo recibido."
    )
    await s.fill("name", "Nombre actualizado")
    await s.fill("phone", " ext. B ")
    await s.submit()
    expect(s.update).toHaveBeenCalledExactlyOnceWith({
      id: 7,
      originId: 11,
      stageId: 12,
      name: "Nombre actualizado",
      email: null,
      phone: "ext. B",
      referenceAddress: null,
      observation: "<b>Texto literal</b>\nhttps://example.test",
      comentarioSeguimiento: null
    })
  })
})

/**
 * The structured public-quote capture is a detail-only projection: a record that came from the web
 * form shows its own four labelled fields, and an internal or historical one keeps showing only its
 * stored observation. Nothing here is derived: labels are presentation, values are supplied.
 */
describe("Lead detail structured web quote projection", () => {
  const captured = (webQuote: LeadWebQuote) =>
    Lead.create(
      7,
      11,
      12,
      "Prospecto 7",
      null,
      null,
      null,
      "Nota libre del CRM",
      false,
      new Date("2026-06-01T12:30:00Z"),
      null,
      webQuote
    )
  const captureSection = (element: HTMLElement) =>
    element.querySelector<HTMLElement>("[data-lead-web-quote]")
  const captureValues = (element: HTMLElement) =>
    Array.from(captureSection(element)!.querySelectorAll("dd")).map(item =>
      item.textContent?.trim()
    )
  const captureLabels = (element: HTMLElement) =>
    Array.from(captureSection(element)!.querySelectorAll("dt")).map(item =>
      item.textContent?.trim()
    )

  it("renders the four capture fields above the unchanged observation", async () => {
    const s = await setup()
    await s.respond(
      Result.success(
        captured(
          LeadWebQuote.create(
            9,
            "Limpieza profunda",
            "33602",
            "BETWEEN_2000_AND_3000_SQFT",
            "2027-01-05"
          )
        )
      )
    )
    expect(captureLabels(s.element())).toEqual([
      "Tipo de servicio",
      "Código postal",
      "Tamaño del hogar",
      "Día preferido"
    ])
    expect(captureValues(s.element())).toEqual([
      "Limpieza profunda",
      "33602",
      "Entre 2.000 y 3.000 pies cuadrados",
      "2027-01-05"
    ])
    const text = s.element().textContent!
    expect(text).toContain("Cotización web")
    expect(text).not.toContain("BETWEEN_2000_AND_3000_SQFT")
    expect(text).not.toMatch(/dormitorios|habitaciones|bedrooms/i)
    // The capture is rendered before the observation, which stays untouched.
    expect(text.indexOf("Cotización web")).toBeLessThan(text.indexOf("Observación"))
    expect(text).toContain("Nota libre del CRM")
    expect(s.forbiddenAction).not.toHaveBeenCalled()
  })

  it("prints a known captured service type in the requested language and follows a change", async () => {
    const locale = signal<"es" | "en">("en")
    const s = await setup(undefined, false, false, undefined, () => locale())
    await s.respond(
      Result.success(
        captured(
          LeadWebQuote.create(
            9,
            "Limpieza profunda",
            "33602",
            "BETWEEN_2000_AND_3000_SQFT",
            "2027-01-05"
          )
        )
      )
    )
    // Only the shared bilingual service-type label moves; the other capture values stay supplied.
    expect(captureValues(s.element())[0]).toBe("Deep Cleaning")
    expect(captureValues(s.element())[1]).toBe("33602")
    locale.set("es")
    await s.settle()
    expect(captureValues(s.element())[0]).toBe("Limpieza profunda")
  })

  it.each([
    ["UNDER_1000_SQFT", "Menos de 1.000 pies cuadrados"],
    ["BETWEEN_1000_AND_2000_SQFT", "Entre 1.000 y 2.000 pies cuadrados"],
    ["BETWEEN_2000_AND_3000_SQFT", "Entre 2.000 y 3.000 pies cuadrados"],
    ["OVER_3000_SQFT", "Más de 3.000 pies cuadrados"]
  ])("labels the documented %s home size without bedrooms", async (code, label) => {
    const s = await setup()
    await s.respond(
      Result.success(captured(LeadWebQuote.create(9, "Limpieza", "33602", code, "2027-01-05")))
    )
    expect(captureValues(s.element())[2]).toBe(label)
  })

  it("keeps an internal or historical prospect without a capture section", async () => {
    const s = await setup()
    await s.respond(Result.success(lead()))
    expect(s.element().textContent).not.toContain("Cotización web")
    expect(captureSection(s.element())).toBeNull()
    // The stored observation of an old record is preserved exactly as it was.
    expect(s.element().textContent).toContain("<b>Texto literal</b>")
    expect(s.element().textContent).toContain("https://example.test")
  })

  it("prints supplied nulls as absent and an unknown home size code literally, never guessing", async () => {
    const s = await setup()
    await s.respond(
      Result.success(captured(LeadWebQuote.create(null, null, null, "OVER_9000_SQFT", null)))
    )
    expect(captureValues(s.element())).toEqual([
      "No registrado",
      "No registrado",
      "OVER_9000_SQFT",
      "No registrado"
    ])
    expect(s.element().querySelector("app-catalog-frame")).not.toBeNull()
  })

  it("drops the capture when the route moves to a record that has none", async () => {
    const s = await setup()
    await s.respond(
      Result.success(
        captured(LeadWebQuote.create(9, "Limpieza", "33602", "UNDER_1000_SQFT", "2027-01-05"))
      )
    )
    expect(captureSection(s.element())).not.toBeNull()
    await s.harness.navigateByUrl("/admin/customers/leads/8")
    await s.settle()
    // Another owner never borrows the previous capture, not even while the new record loads.
    expect(captureSection(s.element())).toBeNull()
    await s.respond(Result.success(lead(8)))
    expect(captureSection(s.element())).toBeNull()
    expect(s.element().textContent).not.toContain("Cotización web")
  })

  it("renders supplied capture text as plain text, never as markup or a link", async () => {
    const s = await setup()
    await s.respond(
      Result.success(
        captured(LeadWebQuote.create(9, "<b>Limpieza</b>", "33602", "OVER_3000_SQFT", "2027-01-05"))
      )
    )
    const section = captureSection(s.element())!
    expect(section.textContent).toContain("<b>Limpieza</b>")
    expect(section.querySelector("b, a")).toBeNull()
  })
})

describe("T5 prospect detail copy in the session language", () => {
  // The page inherits the `/admin` locale scope: its own copy follows the confirmed session language
  // while every supplied prospect value stays literal in both locales.
  it("renders its own copy in the session language while the supplied prospect stays literal", async () => {
    const s = await setup("/admin/customers/leads/7", false, false, undefined, () => "en")
    expect(s.execute).toHaveBeenCalledExactlyOnceWith(7)
    expect(s.element().textContent).toContain("Loading prospect…")
    await s.respond(Result.success(lead()))
    expect(s.element().textContent).toContain("Back to prospects")
    const frame = s.element().querySelector("app-catalog-frame")!
    expect(frame.querySelector("h1#lead-detail-title")?.textContent).toContain("Prospecto 7")
    expect(frame.textContent).toContain("Registered prospect information")
    expect(s.element().textContent).toContain("Edit prospect")
    expect(s.element().textContent).toContain("Convert to customer")
    expect(s.element().textContent).toContain("Not converted")
    expect(s.element().textContent).toContain("Origin (ID)")
    expect(s.element().textContent).toContain("Registered (UTC)")
    expect(s.element().textContent).toContain("Observation")
    expect(s.element().textContent).toContain("Follow-ups · Open review")
    // Supplied values and nulls stay literal; no invented content appears.
    expect(s.element().textContent).toContain("2026-06-01T12:30:00.000Z")
    expect(s.element().textContent).toContain("<b>Texto literal</b>")
    expect(s.element().textContent).toContain("Not registered")
    expect(s.element().textContent).not.toContain("No convertido")
    expect(s.element().textContent).not.toContain("Editar prospecto")
    expect(s.element().textContent).not.toContain("No registrado")
    expect(s.element().textContent).not.toContain("Cotización web")
    expect(s.execute).toHaveBeenCalledTimes(1)
  })

  it("maps read failures and the definitive absence to its own copy in the session language", async () => {
    const s = await setup("/admin/customers/leads/7", false, false, undefined, () => "en")
    await s.respond(Result.failure(new CustomerError("FORBIDDEN")))
    expect(s.element().querySelector('[role="alert"]')?.textContent).toContain(
      "You do not have permission to view this prospect."
    )
    expect(
      Array.from(s.element().querySelectorAll("button")).some(
        b => b.textContent?.trim() === "Retry"
      )
    ).toBe(true)
    await s.click("Retry")
    await s.respond(Result.failure(new CustomerError("LEAD_NOT_FOUND")))
    expect(s.element().textContent).toContain("The prospect was not found.")
    expect(s.element().textContent).toContain(
      "The prospect is not available for this session or no longer exists."
    )
    expect(
      Array.from(s.element().querySelectorAll("button")).some(
        b => b.textContent?.trim() === "Retry"
      )
    ).toBe(false)
  })
})
