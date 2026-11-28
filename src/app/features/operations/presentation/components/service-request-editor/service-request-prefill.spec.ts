import { DialogRef as CdkDialogRef } from "@angular/cdk/dialog"
import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import {
  Component,
  DestroyRef,
  getDebugNode,
  inject,
  InjectionToken,
  PLATFORM_ID
} from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { BrnDialogRef } from "@spartan-ng/brain/dialog"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { HotToastService } from "@ngxpert/hot-toast"
import { BehaviorSubject } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { CUSTOMER_REPOSITORY } from "@/app/features/customers/domain/repositories/customer.repository"
import { PROPERTY_REPOSITORY } from "@/app/features/customers/domain/repositories/property.repository"
import { CustomerRepositoryImpl } from "@/app/features/customers/infrastructure/repositories/customer.repository-impl"
import { PropertyRepositoryImpl } from "@/app/features/customers/infrastructure/repositories/property.repository-impl"
import { CustomerHistoryStore } from "@/app/features/customers/presentation/state/customer-history.store"
import { provideServiceCatalogReads } from "@/app/features/service-catalog/service-catalog.providers"
import { provideOperationsRequestReads } from "../../../operations.providers"
import { ServiceRequestEditor, ServiceRequestPrefill } from "./service-request-editor"

const origin = "https://api.example.test"
const requests = `${origin}/api/solicitudes`
const customers = `${origin}/api/clientes`
const types = `${origin}/api/catalogos/tipos-servicio`
const proposedDate = "2024-02-29"
type ChoiceKey = "propertyId" | "serviceTypeId"
const caller = (id = 19, name = "Caller") =>
  AuthSession.create(name, `caller${id}@example.test`, null, 4102444800000, id)
const customerDto = (id = 8, active = true) => ({
  idCliente: id,
  nombre: `Cliente ${id}`,
  tipo: "residencial",
  correo: null,
  telefono: null,
  activo: active,
  idUsuario: null,
  fechaCreacion: "2026-01-01T00:00:00Z",
  fechaActualizacion: null,
  idProspecto: null,
  identificacionFiscal: null,
  sistemaOrigen: null,
  idExterno: null,
  usuarioRegistro: 19
})
const propertyDto = (id = 31, owner = 8, active = true) => ({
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
  instruccionesAcceso: "SYNTHETIC-ACCESS",
  codigoPuerta: "SYNTHETIC-CODE",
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
  idCliente: 8,
  cliente: "Cliente 8",
  idPropiedad: 31,
  propiedad: "Propiedad 31",
  idTipoServicio: 4,
  tipoServicio: "Tipo 4",
  descripcion: null,
  fechaDeseada: proposedDate,
  estado: "registrada",
  registradoPor: "Operador devuelto",
  fechaRegistro: "2026-03-02T04:30:00Z",
  fechaActualizacion: null
})

/** Holder so each test decides the guided seed set before the host opens the dialog. */
const PREFILL = new InjectionToken<{ prefill?: ServiceRequestPrefill }>("TEST_PREFILL")
/** Stands in for the future CRM launcher: it only supplies an in-memory context. */
@Component({
  selector: "app-test-guided-host",
  template: `<button type="button" (click)="open()">Abrir solicitud guiada</button>`
})
class GuidedHost {
  private readonly dialogs = inject(HlmDialogService)
  private readonly destroyRef = inject(DestroyRef)
  private readonly toast = inject(HotToastService)
  readonly holder = inject(PREFILL)
  private identity: object | null = null
  private dialog?: BrnDialogRef<unknown>
  open(): void {
    if (this.dialog?.open) return
    const identity = {}
    this.identity = identity
    const current = () =>
      !this.destroyRef.destroyed && this.identity === identity && !!this.dialog?.open
    this.dialog = this.dialogs.open(ServiceRequestEditor, {
      context: {
        owner: this.destroyRef,
        current,
        onSaved: () => {
          if (current()) this.toast.success("Solicitud creada correctamente.")
        },
        prefill: this.holder.prefill
      },
      disableClose: true,
      showCloseButton: false,
      contentClass: "sm:max-w-xl max-h-[90dvh] overflow-y-auto"
    })
  }
}

// Real root stores, use cases, repositories and HTTP validators. Only the session identity,
// route-local feedback and the guided context holder are replaced.
async function setup(options: { server?: boolean } = {}) {
  const session = new BehaviorSubject<AuthSession | null>(caller())
  const success = vi.fn()
  const holder: { prefill?: ServiceRequestPrefill } = { prefill: undefined }
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideOperationsRequestReads(),
      provideServiceCatalogReads(),
      { provide: CUSTOMER_REPOSITORY, useExisting: CustomerRepositoryImpl },
      { provide: PROPERTY_REPOSITORY, useExisting: PropertyRepositoryImpl },
      { provide: CustomerHistoryStore, useValue: { invalidateCustomer: vi.fn() } },
      { provide: API_URL, useValue: origin },
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      { provide: PLATFORM_ID, useValue: options.server ? "server" : "browser" },
      { provide: PREFILL, useValue: holder },
      provideRouter([
        {
          path: "guided",
          component: GuidedHost,
          providers: [{ provide: HotToastService, useValue: { success } }]
        }
      ])
    ]
  })
  const harness = await RouterTestingHarness.create("guided")
  const http = TestBed.inject(HttpTestingController)
  const settle = async () => {
    // A post-await write continuation is not tracked by whenStable, so let the
    // macrotask/microtask queues drain before the dialog overlay is re-rendered.
    await new Promise(resolve => setTimeout(resolve, 0))
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }
  const dialog = () => {
    const element = document.querySelector<HTMLElement>("app-service-request-editor")
    expect(element, "Guided service-request editor must be mounted").not.toBeNull()
    return element!
  }
  const click = async (label: string, within: ParentNode = harness.routeNativeElement!) => {
    const control = [...within.querySelectorAll<HTMLButtonElement>("button")].find(
      b => b.getAttribute("aria-label") === label || b.textContent?.trim() === label
    )
    expect(control, label).toBeDefined()
    expect(control!.disabled, label).toBe(false)
    control!.click()
    await settle()
  }
  const field = (key: "description" | "desiredDate") => {
    const control = dialog().querySelector<HTMLInputElement | HTMLTextAreaElement>(
      `#request-${key}`
    )
    expect(control, `Labeled public field ${key}`).not.toBeNull()
    return control!
  }
  const fill = async (key: "description" | "desiredDate", value: string) => {
    const control = field(key)
    control.value = value
    control.dispatchEvent(new Event("input", { bubbles: true }))
    control.dispatchEvent(new Event("blur"))
    await settle()
  }
  const submit = async () => {
    const form = dialog().querySelector("form")
    expect(form, "Signal Form exposed through DOM").not.toBeNull()
    form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await settle()
  }
  const trigger = (key: ChoiceKey) => {
    const control = dialog().querySelector<HTMLButtonElement>(`button#request-${key}`)
    expect(control, `Catalog picker ${key}`).not.toBeNull()
    return control!
  }
  /** What the closed picker reports as the current choice; never a copied result array. */
  const label = (key: ChoiceKey) => trigger(key).textContent?.trim() ?? ""
  const picker = async (key: ChoiceKey) => {
    const id = `request-${key}`
    const find = () =>
      document
        .getElementById(`${id}-options`)
        ?.closest("hlm-combobox-content") as HTMLElement | null
    let panel = find()
    if (!panel) {
      for (const open of document.querySelectorAll<HTMLElement>("hlm-combobox-content")) {
        open.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
        await settle()
      }
      trigger(key).click()
      await settle()
      panel = find()
    }
    expect(panel, `${id} panel`).not.toBeNull()
    const options = () => Array.from(panel!.querySelectorAll<HTMLElement>('[role="option"]'))
    return {
      panel: panel!,
      options,
      values: () => options().map(o => [o.getAttribute("data-value"), o.textContent?.trim()])
    }
  }
  const closePicker = async (choice: Awaited<ReturnType<typeof picker>>) => {
    choice.panel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
    await settle()
  }
  const choose = async (key: ChoiceKey, value: string) => {
    const choice = await picker(key)
    const option = choice.options().find(o => o.getAttribute("data-value") === value)
    expect(option, `${key} option ${value}`).toBeDefined()
    option!.scrollIntoView = vi.fn()
    option!.click()
    await settle()
    return choice
  }
  const guidedName = () =>
    dialog().querySelector<HTMLInputElement>("#request-guided-customer")?.value ?? ""
  const open = async () => {
    await click("Abrir solicitud guiada")
    dialog()
  }
  const readDetail = (id = 8) =>
    http.expectOne(r => r.url === `${customers}/${id}` && r.method === "GET")
  const readProperties = (owner = 8) =>
    http.expectOne(r => r.url === `${customers}/${owner}/propiedades` && r.method === "GET")
  const readTypes = () => http.expectOne(r => r.url === types && r.method === "GET")
  const post = () => http.expectOne(r => r.url === requests && r.method === "POST")
  const overlay = () => getDebugNode(dialog())!.injector.get(CdkDialogRef).overlayRef
  await settle()
  return {
    holder,
    session,
    success,
    harness,
    http,
    settle,
    dialog,
    click,
    field,
    fill,
    submit,
    trigger,
    label,
    picker,
    closePicker,
    choose,
    guidedName,
    open,
    readDetail,
    readProperties,
    readTypes,
    post,
    overlay
  }
}

afterEach(() => {
  try {
    TestBed.inject(HttpTestingController).verify()
  } finally {
    vi.restoreAllMocks()
  }
})

describe("quote → lead handoff prefill (CREATE-only guided capture)", () => {
  it("verifies the fixed customer through its detail read, seeds editable choices and sends one request", async () => {
    const s = await setup()
    s.holder.prefill = {
      customerId: 8,
      propertyId: 31,
      serviceTypeId: 4,
      desiredDate: proposedDate
    }
    await s.open()
    // The identity is verified through the profile read: no customer catalogue page is read.
    const detail = s.readDetail()
    const typeRead = s.readTypes()
    s.http.expectNone(r => r.url === customers)
    expect(s.guidedName()).toBe("")
    expect(s.dialog().textContent).toMatch(/Verificando el cliente/)
    // The guided owner cannot be swapped for another customer in this dialog.
    expect(s.dialog().querySelector("button#request-customerId")).toBeNull()
    expect(s.dialog().querySelectorAll("app-catalog-combobox")).toHaveLength(2)
    typeRead.flush([typeDto()])
    detail.flush(customerDto())
    await s.settle()
    // The property list follows the verified owner only.
    s.readProperties().flush([propertyDto(), propertyDto(32, 8, false)])
    await s.settle()
    expect(s.guidedName()).toBe("Cliente 8")
    expect(s.dialog().textContent).toContain("Cliente 8 · ID 8")
    expect(s.label("propertyId")).toBe("Propiedad 31 · Dirección 31")
    expect(s.label("serviceTypeId")).toBe("Tipo 4")
    // The preferred day stays a literal calendar day, with no browser clock involved.
    expect((s.field("desiredDate") as HTMLInputElement).value).toBe(proposedDate)
    expect(s.field("desiredDate").getAttribute("min")).toBeNull()
    expect(s.dialog().textContent).not.toMatch(/SYNTHETIC-ACCESS|SYNTHETIC-CODE|Propiedad 32/)
    s.http.expectNone(r => r.url === customers)
    await s.submit()
    const post = s.post()
    expect(post.request.body).toEqual({
      idCliente: 8,
      idPropiedad: 31,
      idTipoServicio: 4,
      descripcion: null,
      fechaDeseada: proposedDate
    })
    expect(post.request.transferCache).toBe(false)
    post.flush(requestDto())
    await s.settle()
    expect(s.success).toHaveBeenCalledExactlyOnceWith("Solicitud creada correctamente.")
    s.http.expectNone(() => true)
  })

  it("blocks a denied profile read, keeps the draft and re-verifies only on explicit retry", async () => {
    const s = await setup()
    s.holder.prefill = { customerId: 8, propertyId: 31, serviceTypeId: 4 }
    await s.open()
    s.readTypes().flush([typeDto()])
    s.readDetail().flush({ mensaje: "RAW INTERNAL" }, { status: 403, statusText: "Forbidden" })
    await s.settle()
    expect(s.dialog().textContent).toMatch(/No se pudo verificar el cliente del prospecto/)
    expect(s.dialog().textContent).not.toContain("RAW INTERNAL")
    expect(s.guidedName()).toBe("")
    // No verified owner, so neither its properties nor a request are dispatched.
    s.http.expectNone(r => r.url.includes("propiedades"))
    await s.fill("description", "Borrador conservado")
    await s.submit()
    s.http.expectNone(r => r.method === "POST")
    expect(s.field("description").value).toBe("Borrador conservado")
    expect(s.dialog().textContent).toMatch(/Vuelve a verificar el cliente/)
    // The seed is retained as an identity but never given a name it has not loaded.
    expect(s.label("propertyId")).toBe("Propiedad no disponible en el catálogo actual")
    await s.click("Verificar cliente", s.dialog())
    const retry = s.readDetail()
    expect(retry.request.transferCache).toBe(false)
    retry.flush(customerDto())
    await s.settle()
    s.readProperties().flush([propertyDto()])
    await s.settle()
    expect(s.guidedName()).toBe("Cliente 8")
    await s.submit()
    const post = s.post()
    expect(post.request.body).toEqual({
      idCliente: 8,
      idPropiedad: 31,
      idTipoServicio: 4,
      descripcion: "Borrador conservado",
      fechaDeseada: null
    })
    post.flush({}, { status: 403, statusText: "Forbidden" })
    await s.settle()
    expect(s.success).not.toHaveBeenCalled()
    expect(s.dialog().querySelector('[role="alert"]')?.textContent).toMatch(/permiso/i)
  })

  it("never dispatches against an inactive customer profile", async () => {
    const s = await setup()
    s.holder.prefill = { customerId: 8, propertyId: 31, serviceTypeId: 4 }
    await s.open()
    s.readTypes().flush([typeDto()])
    s.readDetail().flush(customerDto(8, false))
    await s.settle()
    expect(s.dialog().textContent).toMatch(/El cliente del prospecto no está activo/)
    expect(s.guidedName()).toBe("")
    s.http.expectNone(r => r.url.includes("propiedades"))
    await s.submit()
    s.http.expectNone(r => r.method === "POST")
    expect(s.success).not.toHaveBeenCalled()
  })

  it("treats expired profile verification as unverified until an explicit re-verification", async () => {
    const start = Date.now()
    const clock = vi.spyOn(Date, "now").mockReturnValue(start)
    const s = await setup()
    s.holder.prefill = { customerId: 8, propertyId: 31, serviceTypeId: 4 }
    await s.open()
    s.readTypes().flush([typeDto()])
    s.readDetail().flush(customerDto())
    await s.settle()
    s.readProperties().flush([propertyDto()])
    await s.settle()
    // Refresh the other two resources so only the profile freshness expires.
    clock.mockReturnValue(start + 60000)
    await s.click("Recargar opciones", (await s.picker("propertyId")).panel)
    s.readProperties().flush([propertyDto()])
    await s.settle()
    await s.click("Recargar opciones", (await s.picker("serviceTypeId")).panel)
    s.readTypes().flush([typeDto()])
    await s.settle()
    clock.mockReturnValue(start + 120000)
    await s.submit()
    s.http.expectNone(() => true)
    expect(s.dialog().textContent).toMatch(/Vuelve a verificar el cliente/)
    // The loaded projection is retained for display, never treated as authority.
    expect(s.guidedName()).toBe("Cliente 8")
    expect(s.label("propertyId")).toBe("Propiedad 31 · Dirección 31")
    expect(s.success).not.toHaveBeenCalled()
    await s.click("Verificar cliente", s.dialog())
    s.readDetail().flush(customerDto())
    await s.settle()
    s.http.expectNone(() => true)
    await s.submit()
    s.post().flush({}, { status: 403, statusText: "Forbidden" })
    await s.settle()
    expect(s.success).not.toHaveBeenCalled()
    s.http.expectNone(() => true)
  })

  it("never turns an unusable supplied identity into a read or a write", async () => {
    const s = await setup()
    s.holder.prefill = { customerId: 0, propertyId: 31, serviceTypeId: 4 }
    await s.open()
    s.readTypes().flush([typeDto()])
    await s.settle()
    // Neither the profile nor its properties are read for an identity that cannot be an int32.
    s.http.expectNone(r => r.url.includes("/api/clientes"))
    expect(s.dialog().textContent).toMatch(/El cliente del prospecto no es válido/)
    expect(s.dialog().querySelector("button#request-customerId")).toBeNull()
    const verify = [...s.dialog().querySelectorAll("button")].find(
      b => b.textContent?.trim() === "Verificar cliente"
    )
    expect(verify).toBeUndefined()
    await s.submit()
    s.http.expectNone(r => r.method === "POST")
    expect(s.success).not.toHaveBeenCalled()
  })

  it("keeps unusable seed ids as unavailable labels, allows clearing the property and dispatches only verified choices", async () => {
    const s = await setup()
    s.holder.prefill = {
      customerId: 8,
      propertyId: 99,
      serviceTypeId: 7,
      desiredDate: proposedDate
    }
    await s.open()
    s.readTypes().flush([typeDto()])
    s.readDetail().flush(customerDto())
    await s.settle()
    s.readProperties().flush([propertyDto()])
    await s.settle()
    expect(s.label("propertyId")).toBe("Propiedad no disponible en el catálogo actual")
    expect(s.label("serviceTypeId")).toBe("Tipo de servicio no disponible en el catálogo actual")
    await s.submit()
    s.http.expectNone(r => r.method === "POST")
    expect(s.dialog().textContent).toMatch(/propiedad activa verificada/)
    expect(s.dialog().textContent).toMatch(/tipo de servicio verificado/)
    expect((s.field("desiredDate") as HTMLInputElement).value).toBe(proposedDate)
    // The seeded property is optional context: the operator may drop it and choose again.
    await s.click("Quitar propiedad preseleccionada", s.dialog())
    expect(s.label("propertyId")).toBe("Selecciona propiedad")
    expect(s.label("serviceTypeId")).toBe("Tipo de servicio no disponible en el catálogo actual")
    expect((s.field("desiredDate") as HTMLInputElement).value).toBe(proposedDate)
    await s.closePicker(await s.picker("propertyId"))
    await s.choose("propertyId", "31")
    await s.choose("serviceTypeId", "4")
    await s.submit()
    const post = s.post()
    expect(post.request.body).toEqual({
      idCliente: 8,
      idPropiedad: 31,
      idTipoServicio: 4,
      descripcion: null,
      fechaDeseada: proposedDate
    })
    post.flush(requestDto())
    await s.settle()
    expect(s.success).toHaveBeenCalledTimes(1)
  })

  it.each(["renewal", "replacement"] as const)(
    "keeps the guided work on same-session %s boundaries",
    async action => {
      const s = await setup()
      s.holder.prefill = { customerId: 8, propertyId: 31, serviceTypeId: 4 }
      await s.open()
      s.readTypes().flush([typeDto()])
      s.readDetail().flush(customerDto())
      await s.settle()
      s.readProperties().flush([propertyDto()])
      await s.settle()
      s.session.next(caller(19, "Renewed"))
      await s.settle()
      if (action === "replacement") s.session.next(caller(20))
      await s.settle()
      await s.submit()
      if (action === "renewal") {
        const post = s.post()
        post.flush({}, { status: 403, statusText: "Forbidden" })
        await s.settle()
        expect(s.success).not.toHaveBeenCalled()
        expect(s.dialog().querySelector('[role="alert"]')?.textContent).toMatch(/permiso/i)
        return
      }
      // A replaced session clears the verified profile: nothing can be dispatched.
      expect(s.guidedName()).toBe("")
      s.http.expectNone(() => true)
      expect(s.success).not.toHaveBeenCalled()
    }
  )

  it("dispatches no read or write on the server platform", async () => {
    const s = await setup({ server: true })
    s.holder.prefill = { customerId: 8, propertyId: 31, serviceTypeId: 4 }
    await s.open()
    s.http.expectNone(() => true)
    expect(s.guidedName()).toBe("")
    await s.submit()
    s.http.expectNone(() => true)
    expect(s.success).not.toHaveBeenCalled()
  })
})
