import { signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { ActivatedRoute, convertToParamMap, provideRouter } from "@angular/router"
import { BehaviorSubject, of, Subject } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { HotToastService } from "@ngxpert/hot-toast"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { Result } from "@/app/shared/utils/result"
import { customerFixture } from "../../../domain/customer.fixture"
import { Property } from "../../../domain/entities/property.entity"
import { CustomerError } from "../../../domain/errors/customer.error"
import { GetCustomerByIdUseCase } from "../../../application/use-cases/get-customer-by-id.use-case"
import { ListCustomersUseCase } from "../../../application/use-cases/list-customers.use-case"
import {
  CreatePropertyUseCase,
  ListCustomerPropertiesUseCase,
  SetPropertyStatusUseCase,
  UpdatePropertyUseCase
} from "../../../application/use-cases/property.use-cases"
import { CustomerHistoryStore } from "../../state/customer-history.store"
import { CustomerRelationsStore } from "../../state/customer-relations.store"
import { CustomerDetailPage } from "./customer-detail-page"

/**
 * T5/S1: the customer detail surface and the property dialogs it opens speak the language the admin
 * session applies, and keep the authored Spanish when no scope carries a verified session. The read,
 * write and disclosure behaviour is pinned by the existing specs; this file only watches copy.
 */
const customer = customerFixture(7, "Cliente siete")
const property = Property.create(
  3,
  7,
  "Casa",
  "Calle de prueba",
  "Ciudad",
  "Región",
  "12345",
  "123.40",
  2,
  0,
  "Acceso de prueba",
  "Código ficticio",
  true,
  false,
  new Date("2026-01-01T00:00:00Z")
)

/** `language === undefined` installs no scope at all: the root default reports no session. */
async function setup(language?: AppLocale) {
  const response = new Subject<Result<Property, CustomerError>>()
  const create = vi.fn(() => response)
  const update = vi.fn(() => response)
  const status = vi.fn(() => response)
  const active = signal<AppLocale>(language ?? "es")
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Test", "identity@example.test", null, Date.now() + 600000, 7)
  )
  TestBed.configureTestingModule({
    imports: [CustomerDetailPage],
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: of(convertToParamMap({ id: "7" })),
          queryParamMap: of(convertToParamMap({})),
          snapshot: { queryParamMap: convertToParamMap({}) }
        }
      },
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      { provide: HotToastService, useValue: { success: vi.fn() } },
      { provide: CustomerHistoryStore, useValue: { invalidateCustomer: vi.fn() } },
      {
        provide: CustomerRelationsStore,
        useValue: {
          selectContacts: () => ({ data: [], loaded: true, pendingReads: 0 }),
          loadContacts: () => of(Result.success([])),
          pendingContactWrites: () => 0,
          selectPreferences: () => ({ data: [], loaded: true, pendingReads: 0 }),
          loadPreferences: () => of(Result.success([])),
          pendingPreferenceWrites: () => 0
        }
      },
      {
        provide: GetCustomerByIdUseCase,
        useValue: { execute: () => of(Result.success(customer)) }
      },
      {
        provide: ListCustomersUseCase,
        useValue: {
          execute: () => of(Result.success({ items: [], total: 0, offset: 0, limit: 20 }))
        }
      },
      {
        provide: ListCustomerPropertiesUseCase,
        useValue: { execute: () => of(Result.success([property])) }
      },
      { provide: CreatePropertyUseCase, useValue: { execute: create } },
      { provide: UpdatePropertyUseCase, useValue: { execute: update } },
      { provide: SetPropertyStatusUseCase, useValue: { execute: status } },
      ...(language ? provideLocaleScope(() => () => active()) : [])
    ]
  })
  const fixture = TestBed.createComponent(CustomerDetailPage)
  const root = fixture.nativeElement as HTMLElement
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const dialog = (selector: string) => document.querySelector<HTMLElement>(selector)
  const click = async (label: string, within: ParentNode = root) => {
    const button = [...within.querySelectorAll<HTMLButtonElement>("button")].find(
      b => b.textContent?.trim() === label || b.getAttribute("aria-label") === label
    )
    expect(button, label).toBeDefined()
    button!.click()
    await settle()
  }
  await settle()
  return { fixture, root, settle, dialog, click, response, create, update, status, active }
}

afterEach(() => {
  vi.restoreAllMocks()
  document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
})

describe("T5 customer detail flow copy", () => {
  it("renders the detail chrome and the property summary in the applied language", async () => {
    const s = await setup("en")
    const text = s.root.textContent ?? ""
    expect(text).toContain("Customer profile · Read only")
    expect(text).toContain("Back to customers")
    expect(text).toContain("Properties")
    expect(text).toContain("Customer properties, including inactive ones")
    expect(text).toContain("New property")
    expect(text).toContain("Type")
    expect(text).toContain("Residential")
    expect(text).toContain("Active")
    expect(text).toContain("Edit")
    expect(text).toContain("Activate")
    expect(text).toContain("Open a property to see the fields the server returns.")
    expect(text).not.toContain("Perfil del cliente")
    expect(text).not.toContain("Volver a clientes")
    expect(text).not.toContain("Nueva propiedad")
    // A supplied optional field still renders as the authored absence copy, never as `null`.
    expect(text).toContain("Not registered")
  })

  it("localizes the property disclosure labels while keeping the supplied values literal", async () => {
    const s = await setup("en")
    const details = s.root.querySelector("details")!
    details.open = true
    details.dispatchEvent(new Event("toggle"))
    await s.settle()
    for (const label of ["City", "Region", "Postal code", "Area", "Rooms", "Bathrooms", "Pets"])
      expect(details.textContent).toContain(label)
    expect(details.textContent).toContain("123.40 m²")
    expect(details.textContent).toContain("Access instructions")
    expect(details.textContent).toContain("Door code")
    expect(details.textContent).toContain(property.accessInstructions)
    expect(details.textContent).toContain(property.doorCode)
    expect(details.textContent).not.toContain("Instrucciones de acceso")
  })

  it("opens the property editor in the applied language and localizes its validation copy", async () => {
    const s = await setup("en")
    await s.click("New property")
    const editor = s.dialog("app-property-editor")!
    expect(editor.textContent).toContain("New property")
    expect(editor.textContent).toContain("Customer: ")
    expect(editor.textContent).toContain("Address (required)")
    expect(editor.textContent).toContain("Has pets")
    expect(editor.textContent).toContain("Save property")
    expect(editor.textContent).toContain("Cancel")
    expect(editor.textContent).not.toContain("Guardar propiedad")
    // The documented validation rule is resolved in the applied language at render time.
    editor
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await s.settle()
    expect(editor.textContent).toContain("Enter the address.")
    expect(editor.textContent).not.toContain("Ingresa la dirección.")
    expect(s.create).not.toHaveBeenCalled()
  })

  it("opens the property desired-state dialog in the applied language", async () => {
    const s = await setup("en")
    await s.click("Activate property Casa")
    const statusDialog = s.dialog("app-property-status-dialog")!
    expect(statusDialog.textContent).toContain("Activate property")
    expect(statusDialog.textContent).toContain(
      "Confirm the desired state of the selected property."
    )
    expect(statusDialog.textContent).toContain("Inactive → Active")
    expect(statusDialog.textContent).toContain("Confirm activation")
    expect(statusDialog.textContent).not.toContain("Confirmar activación")
    // The supplied property identity and address stay literal in every locale.
    expect(statusDialog.textContent).toContain(property.address)
    expect(s.status).not.toHaveBeenCalled()
  })

  it("re-renders page and open dialog copy when the applied language changes", async () => {
    const s = await setup("es")
    expect(s.root.textContent).toContain("Perfil del cliente · Solo lectura")
    await s.click("Nueva propiedad")
    const editor = s.dialog("app-property-editor")!
    expect(editor.textContent).toContain("Guardar propiedad")
    s.active.set("en")
    await s.settle()
    expect(s.root.textContent).toContain("Customer profile · Read only")
    expect(editor.textContent).toContain("Save property")
    expect(editor.textContent).not.toContain("Guardar propiedad")
  })

  it("keeps the authored Spanish when no scope carries a verified session", async () => {
    const s = await setup()
    expect(s.root.textContent).toContain("Perfil del cliente · Solo lectura")
    expect(s.root.textContent).toContain("Nueva propiedad")
    expect(s.root.textContent).toContain("Volver a clientes")
    await s.click("Nueva propiedad")
    expect(s.dialog("app-property-editor")!.textContent).toContain("Guardar propiedad")
  })
})
