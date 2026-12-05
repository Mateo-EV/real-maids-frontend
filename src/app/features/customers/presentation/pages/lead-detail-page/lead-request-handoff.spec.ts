import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { getDebugNode, PLATFORM_ID, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter, Router } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { HotToastService } from "@ngxpert/hot-toast"
import { BehaviorSubject, of, Subject } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { SESSION_LANGUAGE_SOURCE } from "@/app/core/i18n/locale-scope"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { CUSTOMER_REPOSITORY } from "@/app/features/customers/domain/repositories/customer.repository"
import { PROPERTY_REPOSITORY } from "@/app/features/customers/domain/repositories/property.repository"
import { CustomerRepositoryImpl } from "@/app/features/customers/infrastructure/repositories/customer.repository-impl"
import { PropertyRepositoryImpl } from "@/app/features/customers/infrastructure/repositories/property.repository-impl"
import { CustomerHistoryStore } from "@/app/features/customers/presentation/state/customer-history.store"
import { provideOperationsRequestReads } from "@/app/features/operations/operations.providers"
import { provideServiceCatalogReads } from "@/app/features/service-catalog/service-catalog.providers"
import { Result } from "@/app/shared/utils/result"
import { CUSTOMERS_ROUTES } from "../../../customers.routes"
import * as Actions from "../../../application/use-cases/acquisition.use-cases"
import { ACQUISITION_REPOSITORY } from "../../../domain/repositories/acquisition.repository"
import { AcquisitionRepositoryImpl } from "../../../infrastructure/repositories/acquisition.repository-impl"
import { CustomerType } from "../../../domain/entities/customer.entity"
import { Lead, LeadWebQuote } from "../../../domain/entities/lead.entity"
import { CustomerError } from "../../../domain/errors/customer.error"
import { GetCustomerStatisticsUseCase } from "../../../application/use-cases/get-customer-statistics.use-case"

const origin = "https://api.example.test"
const customersUrl = `${origin}/api/clientes`
const leadsUrl = `${origin}/api/prospectos`
const propertiesUrl = `${origin}/api/clientes/9/propiedades`
const typesUrl = `${origin}/api/catalogos/tipos-servicio`
const requestsUrl = `${origin}/api/solicitudes`
const preferredDay = "2027-01-05"

const capture = LeadWebQuote.create(
  4,
  "Limpieza profunda",
  "33602",
  "UNDER_1000_SQFT",
  preferredDay
)
const lead = (
  options: { id?: number; converted?: boolean; linked?: number; capture?: LeadWebQuote } = {}
) => {
  const id = options.id ?? 7
  return Lead.create(
    id,
    11,
    12,
    `Prospecto ${id}`,
    "lead@example.test",
    "555",
    null,
    null,
    options.converted ?? false,
    new Date(0),
    null,
    options.capture ?? capture,
    options.linked
  )
}
const customerDto = (id = 9, active = true) => ({
  idCliente: id,
  nombre: `Cliente ${id}`,
  tipo: "residencial",
  correo: null,
  telefono: null,
  activo: active,
  idUsuario: null,
  fechaCreacion: "2026-01-01T00:00:00Z",
  fechaActualizacion: null,
  idProspecto: 7,
  identificacionFiscal: null,
  sistemaOrigen: null,
  idExterno: null,
  usuarioRegistro: 19
})
const propertyDto = (id = 31, owner = 9, active = true) => ({
  idPropiedad: id,
  idCliente: owner,
  alias: `Propiedad ${id}`,
  direccion: `Dirección ${id}`,
  ciudad: null,
  estadoRegion: null,
  codigoPostal: null,
  areaM2: null,
  numeroAmbientes: null,
  numeroBanos: null,
  instruccionesAcceso: null,
  codigoPuerta: null,
  tieneMascotas: false,
  activo: active,
  fechaCreacion: "2026-01-01T00:00:00Z"
})
const typeDto = (id = 4) => ({
  idTipoServicio: id,
  nombre: `Tipo ${id}`,
  descripcion: null,
  duracionEstimadaMinutos: 90,
  idCategoria: 2,
  categoria: "Categoría"
})
const requestDto = (id = 18) => ({
  idSolicitud: id,
  idCliente: 9,
  cliente: "Cliente 9",
  idPropiedad: 31,
  propiedad: "Propiedad 31",
  idTipoServicio: 4,
  tipoServicio: "Tipo 4",
  descripcion: null,
  fechaDeseada: preferredDay,
  estado: "registrada",
  registradoPor: "Operador devuelto",
  fechaRegistro: "2026-03-02T04:30:00Z",
  fechaActualizacion: null
})

async function setup(server = false, locale?: () => "es" | "en") {
  const requests: Subject<Result<Lead, CustomerError>>[] = []
  const read = vi.fn(() => {
    const response = new Subject<Result<Lead, CustomerError>>()
    requests.push(response)
    return response
  })
  const list = vi.fn(() => of(Result.success({ items: [lead()], total: 1, offset: 0, limit: 20 })))
  const forbidden = vi.fn(() => {
    throw new Error("Unexpected action")
  })
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Test", "identity@example.test", null, Date.now() + 600000, 19)
  )
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        {
          path: "admin/customers",
          children: CUSTOMERS_ROUTES.map(route => ({ ...route, canActivate: [] }))
        }
      ]),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideOperationsRequestReads(),
      provideServiceCatalogReads(),
      { provide: API_URL, useValue: origin },
      { provide: ACQUISITION_REPOSITORY, useExisting: AcquisitionRepositoryImpl },
      { provide: CUSTOMER_REPOSITORY, useExisting: CustomerRepositoryImpl },
      { provide: PROPERTY_REPOSITORY, useExisting: PropertyRepositoryImpl },
      { provide: CustomerHistoryStore, useValue: { invalidateCustomer: vi.fn() } },
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      { provide: Actions.GetLeadUseCase, useValue: { execute: read } },
      { provide: Actions.ListLeadsUseCase, useValue: { execute: list } },
      // The CRM shell owns both KPI aggregates: stub them so no unrelated GET is dispatched.
      {
        provide: GetCustomerStatisticsUseCase,
        useValue: { execute: () => of(Result.success({ total: 0, activos: 0, inactivos: 0 })) }
      },
      {
        provide: Actions.GetLeadStatisticsUseCase,
        useValue: { execute: () => of(Result.success({ total: 0, convertidos: 0, pendientes: 0 })) }
      },
      ...[
        Actions.CreateLeadUseCase,
        Actions.UpdateLeadUseCase,
        Actions.DeleteLeadUseCase,
        Actions.ListLeadOriginsUseCase,
        Actions.ListFunnelStagesUseCase,
        Actions.ListLeadFollowUpsUseCase,
        Actions.AddLeadFollowUpUseCase
      ].map(provide => ({ provide, useValue: { execute: forbidden } })),
      ...(locale ? [{ provide: SESSION_LANGUAGE_SOURCE, useValue: locale }] : []),
      ...(server ? [{ provide: PLATFORM_ID, useValue: "server" }] : [])
    ]
  })
  const harness = await RouterTestingHarness.create("/admin/customers/leads/7")
  const element = () =>
    harness.routeNativeElement!.querySelector<HTMLElement>("app-lead-detail-page")!
  const success = vi
    .spyOn(getDebugNode(element())!.injector.get(HotToastService), "success")
    .mockImplementation(vi.fn())
  const http = TestBed.inject(HttpTestingController)
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }
  const handoff = () => document.querySelector<HTMLElement>("app-lead-request-handoff")
  const conversion = () => document.querySelector<HTMLElement>("app-lead-conversion-dialog")
  const requestEditor = () => document.querySelector<HTMLElement>("app-service-request-editor")
  const propertyEditor = () => document.querySelector<HTMLElement>("app-property-editor")
  const click = async (text: string, root: ParentNode | null = element()) => {
    const control = [...(root ?? element()).querySelectorAll<HTMLButtonElement>("button")].find(
      b => b.textContent?.trim() === text
    )
    expect(control, text).toBeDefined()
    expect(control!.disabled, `${text} disabled`).toBe(false)
    control!.click()
    await settle()
  }
  const respond = async (value: Result<Lead, CustomerError> = Result.success(lead())) => {
    requests.at(-1)!.next(value)
    requests.at(-1)!.complete()
    await settle()
  }
  const readCustomer = (id = 9) =>
    http.expectOne(r => r.url === `${customersUrl}/${id}` && r.method === "GET")
  const readProperties = (owner = 9) =>
    http.expectOne(r => r.url === `${customersUrl}/${owner}/propiedades` && r.method === "GET")
  const readTypes = () => http.expectOne(r => r.url === typesUrl && r.method === "GET")
  const conversionPost = () =>
    http.expectOne(r => r.url === `${leadsUrl}/7/conversion` && r.method === "POST")
  const propertyPost = () => http.expectOne(r => r.url === propertiesUrl && r.method === "POST")
  const requestPost = () => http.expectOne(r => r.url === requestsUrl && r.method === "POST")
  const guidedName = () =>
    requestEditor()?.querySelector<HTMLInputElement>("#request-guided-customer")?.value ?? ""
  const desiredDay = () =>
    requestEditor()?.querySelector<HTMLInputElement>("#request-desiredDate")?.value ?? ""
  const typeLabel = () =>
    requestEditor()?.querySelector<HTMLButtonElement>("button#request-serviceTypeId")?.textContent
  const chooseProperty = async (value: string) => {
    const panel = async () => {
      const open = document.getElementById("request-propertyId-options")
      return (open?.closest("hlm-combobox-content") as HTMLElement | null) ?? null
    }
    let content = await panel()
    if (!content) {
      requestEditor()!.querySelector<HTMLButtonElement>("button#request-propertyId")!.click()
      await settle()
      content = await panel()
    }
    expect(content, "property picker panel").not.toBeNull()
    const option = [...content!.querySelectorAll<HTMLElement>('[role="option"]')].find(
      o => o.getAttribute("data-value") === value
    )
    expect(option, `property option ${value}`).toBeDefined()
    option!.scrollIntoView = vi.fn()
    option!.click()
    await settle()
  }
  const submit = async (root: HTMLElement | null, selector = "form") => {
    const form = root!.querySelector(selector)
    expect(form).not.toBeNull()
    form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await settle()
  }
  await settle()
  return {
    harness,
    http,
    read,
    forbidden,
    requests,
    session,
    success,
    settle,
    element,
    handoff,
    conversion,
    requestEditor,
    propertyEditor,
    click,
    respond,
    readCustomer,
    readProperties,
    readTypes,
    conversionPost,
    propertyPost,
    requestPost,
    guidedName,
    desiredDay,
    typeLabel,
    chooseProperty,
    submit
  }
}
afterEach(() => {
  TestBed.inject(HttpTestingController).verify({ ignoreCancelled: true })
  vi.restoreAllMocks()
})

describe("T4c guided prospect → request handoff", () => {
  it("uses the real linked customer without converting and dispatches the request only on explicit submit", async () => {
    const s = await setup()
    await s.respond(Result.success(lead({ converted: true, linked: 9 })))
    await s.click("Crear solicitud")
    expect(s.handoff(), "guided handoff dialog").not.toBeNull()
    expect(s.conversion()).toBeNull()
    s.http.expectNone(r => r.url.includes("/conversion"))
    // The link is verified through the existing customer detail read, never through a conversion.
    const detail = s.readCustomer(9)
    expect(s.handoff()!.textContent).toMatch(/Verificando el cliente/)
    const propertyAction = () =>
      [...s.handoff()!.querySelectorAll<HTMLButtonElement>("button")].find(
        b => b.textContent?.trim() === "Agregar propiedad"
      )!
    expect(propertyAction().disabled).toBe(true)
    detail.flush(customerDto(9))
    await s.settle()
    expect(s.handoff()!.textContent).toContain("Cliente 9")
    expect(s.handoff()!.textContent).toContain("Limpieza profunda")
    expect(s.handoff()!.textContent).toContain(preferredDay)
    expect(propertyAction().disabled).toBe(false)
    s.http.expectNone(r => r.method === "POST")
    // The captured identity/contact data stays in memory: nothing is serialized into the route.
    expect(TestBed.inject(Router).url).toBe("/admin/customers/leads/7")
    expect(s.forbidden).not.toHaveBeenCalled()
    await s.click("Continuar a la solicitud", s.handoff())
    expect(s.requestEditor(), "existing request editor").not.toBeNull()
    s.http.expectNone(r => r.url === `${customersUrl}/9`)
    s.readTypes().flush([typeDto()])
    s.readProperties().flush([propertyDto()])
    await s.settle()
    expect(s.guidedName()).toBe("Cliente 9")
    expect(s.desiredDay()).toBe(preferredDay)
    expect(s.typeLabel()).toContain("Tipo 4")
    // No property was invented for the operator: the requirement is still validated here.
    await s.submit(s.requestEditor())
    s.http.expectNone(r => r.method === "POST")
    expect(s.success).not.toHaveBeenCalled()
    await s.chooseProperty("31")
    await s.submit(s.requestEditor())
    const post = s.requestPost()
    expect(post.request.body).toEqual({
      idCliente: 9,
      idPropiedad: 31,
      idTipoServicio: 4,
      descripcion: null,
      fechaDeseada: preferredDay
    })
    post.flush(requestDto())
    await s.settle()
    expect(s.success).toHaveBeenCalledExactlyOnceWith("Solicitud creada correctamente.")
    s.http.expectNone(r => r.url.includes("/conversion"))
    expect(s.read).toHaveBeenCalledTimes(1)
  })

  it("converts an unconverted prospect only through the explicit dialog and resumes the guide after it closes", async () => {
    const s = await setup()
    await s.respond(Result.success(lead({ converted: false })))
    await s.click("Crear solicitud")
    expect(s.conversion(), "existing conversion dialog").not.toBeNull()
    expect(s.handoff()).toBeNull()
    // Blank real type choice: the operator confirms it, nothing is preselected or inferred.
    const select = s.conversion()!.querySelector<HTMLSelectElement>("select")!
    expect(select.value).toBe("")
    s.http.expectNone(r => r.url.startsWith(customersUrl))
    select.value = CustomerType.RESIDENTIAL
    select.dispatchEvent(new Event("change", { bubbles: true }))
    select.dispatchEvent(new Event("blur"))
    await s.settle()
    await s.submit(s.conversion())
    const post = s.conversionPost()
    post.flush(customerDto(9))
    await s.settle()
    // The guide resumes only after the confirmation dialog is safely closed.
    expect(s.handoff(), "guide resumed").not.toBeNull()
    s.readCustomer(9).flush(customerDto(9))
    await s.settle()
    expect(s.handoff()!.textContent).toContain("Cliente 9")
    await s.click("Continuar a la solicitud", s.handoff())
    s.readTypes().flush([typeDto()])
    s.readProperties().flush([propertyDto()])
    await s.settle()
    expect(s.guidedName()).toBe("Cliente 9")
    s.http.expectNone(r => r.url === requestsUrl)
  })

  it("explains a converted prospect without a usable link and lets the operator refresh the source", async () => {
    const s = await setup()
    await s.respond(Result.success(lead({ converted: true })))
    await s.click("Crear solicitud")
    expect(s.handoff()).toBeNull()
    expect(s.conversion()).toBeNull()
    const notice = s.element().querySelector<HTMLElement>("[data-handoff-notice]")
    expect(notice).not.toBeNull()
    expect(notice!.textContent).toMatch(/convertido/i)
    expect(notice!.textContent).toMatch(/no se deduce del correo/i)
    s.http.expectNone(r => r.method === "POST")
    s.http.expectNone(r => r.url.startsWith(customersUrl))
    await s.click("Actualizar prospecto")
    expect(s.read).toHaveBeenCalledTimes(2)
  })

  it("creates the property for the same verified customer and resumes with the freshly loaded list", async () => {
    const s = await setup()
    await s.respond(Result.success(lead({ converted: true, linked: 9 })))
    await s.click("Crear solicitud")
    // A denied profile read is authoritative: no property editor is offered for it.
    s.readCustomer(9).flush({ mensaje: "RAW INTERNAL" }, { status: 403, statusText: "Forbidden" })
    await s.settle()
    expect(s.handoff()!.textContent).toMatch(/No se pudo verificar el cliente/)
    expect(s.handoff()!.textContent).not.toContain("RAW INTERNAL")
    expect(
      [...s.handoff()!.querySelectorAll<HTMLButtonElement>("button")].find(
        b => b.textContent?.trim() === "Agregar propiedad"
      )!.disabled
    ).toBe(true)
    await s.click("Reintentar", s.handoff())
    s.readCustomer(9).flush(customerDto(9))
    await s.settle()
    await s.click("Agregar propiedad", s.handoff())
    expect(s.propertyEditor(), "existing property editor").not.toBeNull()
    expect(s.handoff()).toBeNull()
    s.http.expectNone(r => r.url.includes("/propiedades"))
    const address = s
      .propertyEditor()!
      .querySelector<HTMLTextAreaElement | HTMLInputElement>("#property-address")
    expect(address, "address field").not.toBeNull()
    address!.value = "Calle real 123"
    address!.dispatchEvent(new Event("input", { bubbles: true }))
    address!.dispatchEvent(new Event("blur"))
    await s.settle()
    await s.submit(s.propertyEditor())
    const created = s.propertyPost()
    expect(created.request.body).toMatchObject({ direccion: "Calle real 123" })
    created.flush(propertyDto(31, 9))
    await s.settle()
    expect(s.success).toHaveBeenCalledExactlyOnceWith("Propiedad creada correctamente.")
    // The guide resumes with the same customer and reads the owner properties again.
    expect(s.requestEditor(), "request editor resumed").not.toBeNull()
    s.readTypes().flush([typeDto()])
    s.readProperties().flush([propertyDto(31, 9)])
    await s.settle()
    expect(s.guidedName()).toBe("Cliente 9")
    await s.chooseProperty("31")
    await s.submit(s.requestEditor())
    expect(s.requestPost().request.body).toMatchObject({
      idCliente: 9,
      idPropiedad: 31,
      idTipoServicio: 4,
      fechaDeseada: preferredDay
    })
  })

  it("seeds only what the capture really supplied and keeps the rest as operator choices", async () => {
    const s = await setup()
    await s.respond(
      Result.success(
        lead({
          converted: true,
          linked: 9,
          // A public capture may carry only the postal code: nothing else is invented for it.
          capture: LeadWebQuote.create(null, null, "33602", null, null)
        })
      )
    )
    await s.click("Crear solicitud")
    s.readCustomer(9).flush(customerDto(9))
    await s.settle()
    expect(s.handoff()!.querySelector("[data-handoff-seeds]")).toBeNull()
    await s.click("Continuar a la solicitud", s.handoff())
    s.readTypes().flush([typeDto()])
    s.readProperties().flush([propertyDto()])
    await s.settle()
    expect(s.guidedName()).toBe("Cliente 9")
    expect(s.desiredDay()).toBe("")
    // Not seeded: the picker keeps its own empty-selection label instead of a capture value.
    expect(s.typeLabel()).toBe("Selecciona tipo de servicio")
    // Without the operator's own choices there is nothing to dispatch.
    await s.submit(s.requestEditor())
    s.http.expectNone(r => r.method === "POST")
    expect(s.success).not.toHaveBeenCalled()
  })

  it("never offers the guided actions for an inactive linked customer", async () => {
    const s = await setup()
    await s.respond(Result.success(lead({ converted: true, linked: 9 })))
    await s.click("Crear solicitud")
    s.readCustomer(9).flush(customerDto(9, false))
    await s.settle()
    expect(s.handoff()!.textContent).toMatch(/está inactivo/)
    const action = (text: string) =>
      [...s.handoff()!.querySelectorAll<HTMLButtonElement>("button")].find(
        b => b.textContent?.trim() === text
      )!
    expect(action("Agregar propiedad").disabled).toBe(true)
    expect(action("Continuar a la solicitud").disabled).toBe(true)
    s.http.expectNone(r => r.method === "POST")
    // An explicit re-check can reveal an activation; nothing is assumed meanwhile.
    await s.click("Reintentar", s.handoff())
    s.readCustomer(9).flush(customerDto(9, true))
    await s.settle()
    expect(s.handoff()!.textContent).toContain("Cliente 9")
    expect(action("Continuar a la solicitud").disabled).toBe(false)
  })

  it("closes the guide on cancel, route change and session replacement without late work", async () => {
    const s = await setup()
    await s.respond(Result.success(lead({ converted: true, linked: 9 })))
    const openRead = async () => {
      const detail = s.http.match(r => r.url === `${customersUrl}/9` && r.method === "GET")[0]
      expect(detail, "captured customer read").toBeDefined()
      return detail
    }
    await s.click("Crear solicitud")
    const cancelled = await openRead()
    await s.click("Cancelar", s.handoff())
    expect(s.handoff()).toBeNull()
    // Closing the step releases its caller-owned observation instead of leaving work behind.
    expect(cancelled.cancelled).toBe(true)
    await s.settle()
    expect(s.handoff()).toBeNull()
    s.http.expectNone(r => r.method === "POST")

    // Route replacement closes the step and releases its read as well.
    await s.click("Crear solicitud")
    const abandoned = await openRead()
    await s.harness.navigateByUrl("/admin/customers/leads/8")
    await s.settle()
    expect(s.handoff()).toBeNull()
    expect(abandoned.cancelled).toBe(true)
    s.http.expectNone(r => r.method === "POST")
    await s.respond(Result.success(lead({ id: 8, converted: true, linked: 9 })))

    // Session replacement closes the step through the shared session scope.
    await s.click("Crear solicitud")
    const onReplacement = await openRead()
    s.session.next(
      AuthSession.create("Test", "identity@example.test", null, Date.now() + 900000, 20)
    )
    await s.settle()
    expect(s.handoff()).toBeNull()
    expect(onReplacement.cancelled).toBe(true)
    s.http.expectNone(r => r.method === "POST")
  })

  it("renders the handoff copy in the session language and follows a confirmed change while open", async () => {
    // The dialog is attached from the root injector, so the opening page hands its reactive language
    // reader over through the context; the prospect and the supplied capture stay literal.
    const language = signal<"es" | "en">("en")
    const s = await setup(false, () => language())
    await s.respond(Result.success(lead({ converted: true, linked: 9 })))
    await s.click("Create request")
    expect(s.handoff(), "guided handoff dialog").not.toBeNull()
    expect(s.handoff()!.textContent).toContain("Create a request from the prospect")
    expect(s.handoff()!.textContent).toContain("Linked customer")
    expect(s.handoff()!.textContent).toContain("Verifying the customer…")
    expect(s.handoff()!.textContent).not.toContain("Verificando el cliente")
    expect(s.handoff()!.querySelector("hlm-spinner")!.getAttribute("aria-label")).toBe("Verifying")
    s.readCustomer(9).flush(customerDto(9))
    await s.settle()
    expect(s.handoff()!.textContent).toContain("Customer Cliente 9 · ID 9")
    expect(s.handoff()!.textContent).toContain("Web quote details")
    expect(s.handoff()!.textContent).toContain("Service type")
    expect(s.handoff()!.textContent).toContain("Preferred day")
    // Backend values stay literal in both locales; the one exception is the shared bilingual
    // service-type label, which prints the capture's language instead of the stored Spanish name.
    expect(s.handoff()!.textContent).toContain("Deep Cleaning")
    expect(s.handoff()!.textContent).not.toContain("Limpieza profunda")
    expect(s.handoff()!.textContent).toContain(preferredDay)
    expect(s.handoff()!.textContent).toContain("Prospecto 7")
    expect(s.handoff()!.textContent).not.toContain("Crear solicitud desde el prospecto")
    expect(s.handoff()!.textContent).not.toContain("Tipo de servicio")
    const actions = [...s.handoff()!.querySelectorAll<HTMLButtonElement>("button")].map(b =>
      b.textContent?.trim()
    )
    expect(actions).toEqual(["Cancel", "Add property", "Continue to request"])
    // A confirmed session change re-renders the open dialog without a remount or a new read.
    language.set("es")
    await s.settle()
    expect(s.handoff()!.textContent).toContain("Crear solicitud desde el prospecto")
    expect(s.handoff()!.textContent).toContain("Cliente vinculado")
    expect(s.handoff()!.textContent).toContain("Tipo de servicio")
    expect(s.handoff()!.textContent).toContain("Limpieza profunda")
    expect(s.handoff()!.textContent).not.toContain("Create a request from the prospect")
    s.http.expectNone(r => r.method === "POST")
    expect(s.read).toHaveBeenCalledTimes(1)
  })

  it("hands the reactive session language to the guided request editor it opens", async () => {
    const language = signal<"es" | "en">("en")
    const s = await setup(false, () => language())
    await s.respond(Result.success(lead({ converted: true, linked: 9 })))
    await s.click("Create request")
    s.readCustomer(9).flush(customerDto(9))
    await s.settle()
    await s.click("Continue to request", s.handoff())
    expect(s.requestEditor(), "existing request editor").not.toBeNull()
    s.readTypes().flush([typeDto()])
    s.readProperties().flush([propertyDto()])
    await s.settle()
    const text = s.requestEditor()!.textContent ?? ""
    // Guided capture copy is owned by the request editor, which is attached from the root injector.
    expect(text).toContain("Create request")
    expect(text).toContain("Prospect customer")
    expect(text).toContain("Verify customer")
    expect(text).not.toContain("Cliente del prospecto")
    // A confirmed language change re-renders the open editor without a remount or another read.
    language.set("es")
    await s.settle()
    expect(s.requestEditor()!.textContent).toContain("Cliente del prospecto")
    s.http.expectNone(r => r.method === "POST")
  })
})
