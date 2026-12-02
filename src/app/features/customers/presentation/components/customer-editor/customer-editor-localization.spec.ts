import { Component, DestroyRef, inject, Signal, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { ActivatedRoute, convertToParamMap, provideRouter } from "@angular/router"
import { BehaviorSubject, of, Subject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { HotToastService } from "@ngxpert/hot-toast"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { Result } from "@/app/shared/utils/result"
import { CreateCustomerParams, UpdateCustomerParams } from "../../../domain/params/customer.params"
import { Customer, CustomerType } from "../../../domain/entities/customer.entity"
import { CustomerError, CustomerErrorCode } from "../../../domain/errors/customer.error"
import { ListCustomersUseCase } from "../../../application/use-cases/list-customers.use-case"
import { CreateCustomerUseCase } from "../../../application/use-cases/create-customer.use-case"
import { UpdateCustomerUseCase } from "../../../application/use-cases/update-customer.use-case"
import { CustomerHistoryStore } from "../../state/customer-history.store"
import { CustomersPage } from "../../pages/customers-page/customers-page"
import { CustomerEditor } from "./customer-editor"

/**
 * T5f/S1: the customer create/edit dialog speaks the language the list that opens it applies, and
 * keeps rendering Spanish when nothing hands a locale over. The payload, the validation rules and
 * the account lifecycle decisions are the ones the existing specs pin; this file only watches copy.
 */
const customer = Customer.create(
  7,
  "Ana",
  11,
  CustomerType.RESIDENTIAL,
  "ana@example.test",
  null,
  null,
  null,
  null,
  true,
  new Date("2026-01-01T00:00:00Z"),
  null,
  null,
  null,
  true
)

/** Consumer that opens the dialog exactly like one written before T5f: no locale in the context. */
@Component({ selector: "app-editor-host", template: "" })
class EditorHost {
  private readonly dialogs = inject(HlmDialogService)
  private readonly destroyRef = inject(DestroyRef)

  open(locale?: Signal<AppLocale>): void {
    this.dialogs.open(CustomerEditor, {
      context: { customer: null, owner: this.destroyRef, onSaved: () => {}, locale },
      showCloseButton: false,
      disableClose: true
    })
  }
}

/**
 * Providers of the host consumer. The dialog is created by the root service, so its own injector is
 * this environment injector: no locale scope is installed here, which is exactly the production
 * situation where the shell's scope is not reachable from the overlay.
 */
function configureHost(): void {
  const authSession = newSession()
  TestBed.configureTestingModule({
    imports: [EditorHost],
    providers: [
      provideRouter([]),
      { provide: AuthStore, useValue: { session: () => authSession.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => authSession } },
      { provide: HotToastService, useValue: { success: vi.fn() } },
      {
        provide: ListCustomersUseCase,
        useValue: {
          execute: () => of(Result.success({ items: [], total: 0, offset: 0, limit: 20 }))
        }
      },
      { provide: CreateCustomerUseCase, useValue: { execute: vi.fn(() => new Subject()) } },
      { provide: UpdateCustomerUseCase, useValue: { execute: vi.fn(() => new Subject()) } },
      { provide: CustomerHistoryStore, useValue: { invalidateCustomer: vi.fn() } }
    ]
  })
}

const newSession = () =>
  new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Test", "identity@example.test", null, Date.now() + 600000, 7)
  )

async function setupWithPage(language?: AppLocale) {
  const response = new Subject<Result<Customer, CustomerError>>()
  const create = vi.fn((_params: CreateCustomerParams) => response)
  const update = vi.fn((_params: UpdateCustomerParams) => response)
  const active = signal<AppLocale>(language ?? "es")
  const authSession = newSession()
  TestBed.configureTestingModule({
    imports: [CustomersPage],
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: of(convertToParamMap({})),
          queryParamMap: of(convertToParamMap({})),
          snapshot: { queryParamMap: convertToParamMap({}) }
        }
      },
      { provide: AuthStore, useValue: { session: () => authSession.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => authSession } },
      { provide: HotToastService, useValue: { success: vi.fn() } },
      {
        provide: ListCustomersUseCase,
        useValue: {
          execute: () => of(Result.success({ items: [customer], total: 1, offset: 0, limit: 20 }))
        }
      },
      { provide: CreateCustomerUseCase, useValue: { execute: create } },
      { provide: UpdateCustomerUseCase, useValue: { execute: update } },
      { provide: CustomerHistoryStore, useValue: { invalidateCustomer: vi.fn() } },
      ...provideLocaleScope(() => () => active())
    ]
  })
  const fixture = TestBed.createComponent(CustomersPage)
  const page = fixture.componentInstance
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const dialog = () => document.querySelector<HTMLElement>("app-customer-editor")!
  const control = <T extends HTMLElement>(selector: string) => dialog().querySelector<T>(selector)!
  const fill = async (selector: string, value: string) => {
    const input = control<HTMLInputElement>(selector)
    input.value = value
    input.dispatchEvent(new Event("input", { bubbles: true }))
    input.dispatchEvent(new Event("blur"))
    await settle()
  }
  const submit = async () => {
    dialog()
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await settle()
  }
  await settle()
  return {
    settle,
    page,
    dialog,
    control,
    fill,
    submit,
    create,
    update,
    response,
    active
  }
}

beforeEach(() => {
  document.querySelectorAll("app-customer-editor").forEach(element => {
    element.closest(".cdk-overlay-container")?.remove()
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
})

describe("T5f customer editor copy", () => {
  it("renders the create dialog in the language the list applies", async () => {
    const s = await setupWithPage("en")
    s.page.edit(null)
    await s.settle()
    expect(s.dialog().textContent).toContain("Create customer")
    expect(s.dialog().textContent).toContain("Name (required)")
    expect(s.dialog().textContent).toContain("Portal account")
    expect(s.dialog().textContent).toContain("Save customer")
    expect(s.dialog().textContent).toContain("Cancel")
    expect(s.dialog().textContent).not.toContain("Crear cliente")
    expect(s.dialog().textContent).not.toContain("Guardar cliente")
    // The documented type codes travel unchanged; only their labels are copy.
    expect(s.control<HTMLSelectElement>("select").value).toBe("residencial")
    expect(s.dialog().textContent).toContain("Residential")
  })

  it("speaks the session language in validation, account copy and pending state", async () => {
    const s = await setupWithPage("en")
    s.page.edit(customer)
    await s.settle()
    expect(s.dialog().textContent).toContain("Edit customer")
    expect(s.dialog().textContent).toContain("Current account state: active.")
    expect(s.control<HTMLInputElement>("#customer-create-account").checked).toBe(true)
    s.control<HTMLInputElement>("#customer-name").value = ""
    s.control<HTMLInputElement>("#customer-name").dispatchEvent(new Event("input"))
    await s.submit()
    expect(s.dialog().textContent).toContain("Enter the name.")
    await s.fill("#customer-name", "Ana")
    await s.submit()
    expect(s.update).toHaveBeenCalledTimes(1)
    expect(s.dialog().textContent).toContain("Saving…")
    expect(s.control('[aria-label="Saving"]')).not.toBeNull()
    expect(s.dialog().textContent).not.toContain("Guardando…")
    s.response.next(Result.success(customer))
    await s.settle()
  })

  it("localizes the account failure it binds to the email input", async () => {
    const s = await setupWithPage("en")
    s.page.edit(null)
    await s.settle()
    await s.fill("#customer-name", "Ana")
    await s.fill("#customer-email", "ana@example.test")
    s.control<HTMLInputElement>("#customer-create-account").click()
    await s.settle()
    await s.fill("#customer-account-password", "Clave1234")
    await s.submit()
    s.response.next(Result.failure(new CustomerError("EMAIL_RESERVED" as CustomerErrorCode)))
    await s.settle()
    expect(s.control("#customer-email-account-error").textContent).toContain(
      "That email already belongs to a portal account"
    )
    expect(s.dialog().querySelector("div[role='alert']")).toBeNull()
  })

  it("re-renders its copy when the applied language changes with the dialog open", async () => {
    const s = await setupWithPage("es")
    s.page.edit(null)
    await s.settle()
    expect(s.dialog().textContent).toContain("Crear cliente")
    s.active.set("en")
    await s.settle()
    expect(s.dialog().textContent).toContain("Create customer")
    expect(s.dialog().textContent).not.toContain("Crear cliente")
  })

  it("honours the locale the consumer hands over even when its own injected scope stays Spanish", async () => {
    configureHost()
    const fixture = TestBed.createComponent(EditorHost)
    fixture.detectChanges()
    const handed = signal<AppLocale>("en")
    fixture.componentInstance.open(handed)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const dialog = document.querySelector<HTMLElement>("app-customer-editor")!
    expect(dialog.textContent).toContain("Create customer")
    // The context signal drives the copy: a later change re-renders without reopening the dialog.
    handed.set("es")
    await fixture.whenStable()
    fixture.detectChanges()
    expect(dialog.textContent).toContain("Crear cliente")
  })

  it("keeps the authored Spanish when no locale is handed over", async () => {
    configureHost()
    const fixture = TestBed.createComponent(EditorHost)
    fixture.detectChanges()
    fixture.componentInstance.open()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const dialog = document.querySelector<HTMLElement>("app-customer-editor")!
    expect(dialog.textContent).toContain("Crear cliente")
    expect(dialog.textContent).toContain("Guardar cliente")
  })
})
