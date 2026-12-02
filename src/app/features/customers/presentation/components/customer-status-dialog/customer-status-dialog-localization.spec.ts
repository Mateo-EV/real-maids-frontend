import { Component, DestroyRef, inject, Signal, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { Subject, BehaviorSubject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { Result } from "@/app/shared/utils/result"
import { customerFixture } from "../../../domain/customer.fixture"
import { Customer, CustomerType } from "../../../domain/entities/customer.entity"
import { CustomerError } from "../../../domain/errors/customer.error"
import { CustomersStore } from "../../state/customers.store"
import { CustomerStatusDialog } from "./customer-status-dialog"

/**
 * T5/S1: the deactivation dialog speaks the language the list that opens it applies. It is created
 * by the root `HlmDialogService`, so the shell's locale scope is not reachable from its injector:
 * the consumer hands the reactive language over, and a consumer that hands nothing keeps the
 * authored Spanish. The payload and the confirmation lifecycle are pinned by the existing specs.
 */
const customer = customerFixture(7, "Cliente siete")
const deactivated = Customer.create(
  7,
  "Cliente siete",
  null,
  CustomerType.RESIDENTIAL,
  null,
  null,
  null,
  null,
  null,
  false,
  new Date("2026-01-01T00:00:00Z"),
  null,
  null,
  null
)

@Component({ selector: "app-status-host", template: "" })
class StatusHost {
  private readonly dialogs = inject(HlmDialogService)
  private readonly destroyRef = inject(DestroyRef)
  readonly changed = vi.fn()

  open(locale?: Signal<AppLocale>): void {
    this.dialogs.open(CustomerStatusDialog, {
      context: { customer, owner: this.destroyRef, onChanged: this.changed, locale },
      showCloseButton: false,
      disableClose: true
    })
  }
}

/** `language === undefined` installs no scope at all: the root default reports no session. */
function setup(language?: AppLocale) {
  const response = new Subject<Result<Customer, CustomerError>>()
  const setCustomerStatus = vi.fn(() => response)
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Test", "identity@example.test", null, Date.now() + 600000, 7)
  )
  TestBed.configureTestingModule({
    imports: [StatusHost],
    providers: [
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      {
        provide: CustomersStore,
        useValue: { writePending: () => false, setCustomerStatus }
      },
      ...(language ? provideLocaleScope(() => () => language) : [])
    ]
  })
  const fixture = TestBed.createComponent(StatusHost)
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const open = async (locale?: Signal<AppLocale>) => {
    fixture.componentInstance.open(locale)
    await settle()
  }
  const dialog = () => document.querySelector<HTMLElement>("app-customer-status-dialog")
  const confirm = async () => {
    dialog()!.querySelectorAll<HTMLButtonElement>("button")[1].click()
    await settle()
  }
  return {
    settle,
    open,
    dialog,
    confirm,
    setCustomerStatus,
    response,
    changed: fixture.componentInstance.changed
  }
}

beforeEach(() => {
  document.querySelectorAll("app-customer-status-dialog").forEach(element => {
    element.closest(".cdk-overlay-container")?.remove()
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
})

describe("T5 customer deactivation dialog copy", () => {
  it("speaks the language the list hands over and keeps the payload and feedback unchanged", async () => {
    const s = setup("en")
    await s.open(signal<AppLocale>("en"))
    const text = s.dialog()!.textContent ?? ""
    expect(text).toContain("Deactivate customer")
    expect(text).toContain("Confirm the state change of the selected customer.")
    expect(text).toContain("Active → Inactive")
    expect(text).toContain("Cancel")
    expect(text).toContain("Confirm deactivation")
    expect(text).toContain("Email not registered")
    expect(text).not.toContain("Desactivar cliente")
    expect(text).not.toContain("Correo no registrado")
    await s.confirm()
    expect(s.setCustomerStatus).toHaveBeenCalledExactlyOnceWith({
      customerId: 7,
      isActive: false
    })
    s.response.next(Result.success(deactivated))
    await s.settle()
    expect(s.changed).toHaveBeenCalledOnce()
  })

  it("keeps the authored Spanish when no locale is handed over", async () => {
    const s = setup()
    await s.open()
    const text = s.dialog()!.textContent ?? ""
    expect(text).toContain("Desactivar cliente")
    expect(text).toContain("Confirmar desactivación")
    expect(text).toContain("Correo no registrado")
  })
})
