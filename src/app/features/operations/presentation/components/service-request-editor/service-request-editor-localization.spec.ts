import { Component, DestroyRef, inject, Signal, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { BehaviorSubject, EMPTY } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { AppLocale } from "@/app/core/i18n/locale"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { CustomersStore } from "@/app/features/customers/presentation/state/customers.store"
import { CustomerPropertiesStore } from "@/app/features/customers/presentation/state/customer-properties.store"
import { ServiceCatalogStore } from "@/app/features/service-catalog/presentation/state/service-catalog.store"
import { ServiceRequestSummary } from "../../../domain/models/operations-read.models"
import { ServiceRequestsStore } from "../../state/service-requests.store"
import { ServiceRequestEditor, ServiceRequestPrefill } from "./service-request-editor"

/**
 * T7/S1: the request create/edit editor speaks the language the page that opens it applies. It is
 * created by the root `HlmDialogService`, so the `/admin` scope the shell installs is not reachable
 * from its injector: the consumer hands the reactive language over and a consumer that hands nothing
 * keeps the authored Spanish. The catalogs, the payload, the pending gate, the guided re-verification
 * and the owner/session fences are pinned by the existing specs; this file only watches copy.
 */
const request: ServiceRequestSummary = {
  id: 17,
  customerId: 8,
  customerName: "Cliente capturado",
  propertyId: 31,
  propertyName: "Propiedad capturada",
  serviceTypeId: 4,
  serviceTypeName: "Tipo capturado",
  description: "Descripción registrada",
  desiredDate: "2024-02-29",
  status: "registrada",
  registeredByName: "Operadora devuelta",
  registeredAt: new Date("2026-03-02T04:30:00Z"),
  updatedAt: null
}

@Component({ selector: "app-request-editor-host", template: "" })
class EditorHost {
  private readonly dialogs = inject(HlmDialogService)
  private readonly destroyRef = inject(DestroyRef)

  open(options: {
    locale?: Signal<AppLocale>
    request?: ServiceRequestSummary
    prefill?: ServiceRequestPrefill
  }): void {
    this.dialogs.open(ServiceRequestEditor, {
      context: {
        owner: this.destroyRef,
        current: () => true,
        onSaved: () => {},
        request: options.request,
        prefill: options.prefill,
        locale: options.locale
      },
      showCloseButton: false,
      disableClose: true
    })
  }
}

/** Only the read projections the editor consumes; no result array and no HTTP is involved here. */
const emptyQueryEntry = {
  result: undefined,
  loading: false,
  refreshing: false,
  error: undefined,
  expires: 0
}
const emptyOwnerList = {
  data: undefined,
  loaded: false,
  refreshing: false,
  error: undefined,
  expires: 0,
  pendingReads: 0
}

function setup() {
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Caller", "caller@example.test", null, 4102444800000, 19)
  )
  TestBed.configureTestingModule({
    imports: [EditorHost],
    providers: [
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      {
        provide: CustomersStore,
        useValue: {
          selectQuery: () => emptyQueryEntry,
          selectCustomer: () => emptyQueryEntry,
          observeQuery: () => EMPTY,
          observeCustomer: () => EMPTY
        }
      },
      {
        provide: CustomerPropertiesStore,
        useValue: {
          selectProperties: () => emptyOwnerList,
          loadProperties: () => EMPTY
        }
      },
      {
        provide: ServiceCatalogStore,
        useValue: {
          selectActiveServiceTypes: () => emptyOwnerList,
          loadActiveServiceTypes: () => EMPTY
        }
      },
      {
        provide: ServiceRequestsStore,
        useValue: { writing: () => false, createRequest: () => EMPTY, updateRequest: () => EMPTY }
      }
    ]
  })
  const fixture = TestBed.createComponent(EditorHost)
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const open = async (options: {
    locale?: Signal<AppLocale>
    request?: ServiceRequestSummary
    prefill?: ServiceRequestPrefill
  }) => {
    fixture.componentInstance.open(options)
    await settle()
  }
  const dialog = () => document.querySelector<HTMLElement>("app-service-request-editor")!
  const submit = async () => {
    dialog()
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await settle()
  }
  return { settle, open, dialog, submit }
}

beforeEach(() => {
  document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
})
afterEach(() => {
  vi.restoreAllMocks()
  document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
})

describe("T7 request editor copy", () => {
  it("renders the create editor in the language the page hands over, keeping supplied data literal", async () => {
    const s = setup()
    await s.open({ locale: signal<AppLocale>("en") })
    const text = s.dialog().textContent ?? ""
    expect(text).toContain("Create request")
    expect(text).toContain(
      "Select a customer, its active property and a service type from the catalog."
    )
    expect(text).toContain("Customer (required)")
    expect(text).toContain("Property (required)")
    expect(text).toContain("Service type (required)")
    expect(text).toContain("Description (optional)")
    expect(text).toContain("Requested date (optional)")
    expect(text).toContain("Cancel")
    expect(text).not.toContain("Guardar cambios")
    expect(text).not.toContain("Selecciona cliente")
  })

  it("resolves the create validation copy in the applied locale instead of freezing it", async () => {
    const s = setup()
    await s.open({ locale: signal<AppLocale>("en") })
    await s.submit()
    const text = s.dialog().textContent ?? ""
    expect(text).toContain("Select a verified active customer.")
    expect(text).toContain("Select a verified active property of the customer.")
    expect(text).toContain("Select a verified service type.")
    expect(text).not.toContain("Selecciona un cliente activo verificado.")
  })

  it("renders the edit editor in the language the page hands over, keeping the captured request literal", async () => {
    const s = setup()
    const mutable = signal<AppLocale>("en")
    await s.open({ locale: mutable, request })
    const text = s.dialog().textContent ?? ""
    expect(text).toContain("Edit request")
    expect(text).toContain("Request ID 17")
    expect(text).toContain("Cliente capturado")
    expect(text).toContain("The customer does not change.")
    expect(text).toContain("Cancel")
    expect(text).not.toContain("Editar solicitud")
    expect(text).not.toContain("El cliente no cambia.")
    // A confirmed language change re-renders the open editor without a remount or a new read.
    mutable.set("es")
    await s.settle()
    expect(s.dialog().textContent).toContain("Editar solicitud")
    expect(s.dialog().textContent).not.toContain("Edit request")
  })

  it("prints a known captured service type in the handed-over language", async () => {
    const s = setup()
    const mutable = signal<AppLocale>("en")
    await s.open({ locale: mutable, request: { ...request, serviceTypeName: "Limpieza profunda" } })
    // The captured type is the one shared presentation label; the captured id stays an identity.
    expect(s.dialog().textContent).toContain("Deep Cleaning")
    expect(s.dialog().textContent).not.toContain("Limpieza profunda")
    mutable.set("es")
    await s.settle()
    expect(s.dialog().textContent).toContain("Limpieza profunda")
    expect(s.dialog().textContent).not.toContain("Deep Cleaning")
  })

  it("renders the guided capture in the language the page hands over", async () => {
    const s = setup()
    await s.open({
      locale: signal<AppLocale>("en"),
      prefill: { customerId: 8, propertyId: 31, serviceTypeId: 4 }
    })
    const text = s.dialog().textContent ?? ""
    expect(text).toContain("Prospect customer")
    expect(text).toContain("guided from the prospect")
    expect(text).toContain("Another customer cannot be chosen in this request.")
    expect(text).toContain("Verify customer")
    expect(text).not.toContain("Cliente del prospecto")
  })

  it("keeps the authored Spanish when no consumer hands a locale over", async () => {
    const s = setup()
    await s.open({})
    const text = s.dialog().textContent ?? ""
    expect(text).toContain("Crear solicitud")
    expect(text).toContain("Selecciona cliente")
    expect(text).toContain(
      "Selecciona un cliente, su propiedad activa y un tipo de servicio del catálogo."
    )
    expect(text).not.toContain("Create request")
  })

  it("gives the editor pickers' own chrome the handed-over locale", async () => {
    const s = setup()
    const locale = signal<AppLocale>("es")
    await s.open({ locale })
    const id = "request-customerId"
    s.dialog().querySelector<HTMLButtonElement>(`button#${id}`)!.click()
    await s.settle()
    const panel = document
      .getElementById(`${id}-options`)!
      .closest("hlm-combobox-content") as HTMLElement
    const reload = () =>
      [...panel.querySelectorAll("button")]
        .map(button => button.getAttribute("aria-label"))
        .find(label => label === "Reload options" || label === "Recargar opciones")
    // The editor is a root overlay: without the handed-over reading the picker keeps Spanish.
    expect(reload()).toBe("Recargar opciones")
    expect(panel.textContent).toContain("Página 1 de 1")

    locale.set("en")
    await s.settle()
    expect(reload()).toBe("Reload options")
    expect(panel.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe("Option pages")
    expect(panel.textContent).toContain("Page 1 of 1")
    expect(panel.textContent).toContain("Previous")
    // The page-owned labels and the supplied page metadata stay exactly as passed.
    expect(panel.querySelector<HTMLInputElement>('input[type="search"]')!.placeholder).toBe(
      "Search customer…"
    )
    expect(s.dialog().querySelector(`label[for="${id}"]`)?.textContent).toContain(
      "Customer (required)"
    )
  })
})
