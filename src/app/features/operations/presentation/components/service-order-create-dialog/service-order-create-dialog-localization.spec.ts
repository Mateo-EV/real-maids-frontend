import { Component, DestroyRef, inject, Signal, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { BehaviorSubject, Subject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { AppLocale } from "@/app/core/i18n/locale"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { Result } from "@/app/shared/utils/result"
import { OperationsError } from "../../../domain/errors/operations.error"
import { ServiceOrderDetail } from "../../../domain/models/operations-read.models"
import { ServiceOrdersStore } from "../../state/service-orders.store"
import { ServiceOrderCreateDialog } from "./service-order-create-dialog"

/**
 * T7/S1: the order-creation confirmation speaks the language the request detail page that opens it
 * applies. The dialog is created by the root `HlmDialogService`, so the `/admin` scope the shell
 * installs is not reachable from its injector: the consumer hands the reactive language over and a
 * consumer that hands nothing keeps the authored Spanish. The captured payload, the pending gate
 * and the lifecycle are pinned by the existing specs; this file only watches copy.
 */
const created = { order: { id: 44 } } as unknown as ServiceOrderDetail

@Component({ selector: "app-order-create-host", template: "" })
class OrderCreateHost {
  private readonly dialogs = inject(HlmDialogService)
  private readonly destroyRef = inject(DestroyRef)

  open(locale?: Signal<AppLocale>): void {
    this.dialogs.open(ServiceOrderCreateDialog, {
      context: {
        requestId: 17,
        customerId: 8,
        customerName: "Cliente capturado",
        owner: this.destroyRef,
        ownerChanged$: new Subject<void>(),
        current: () => true,
        onCreated: () => {},
        locale
      },
      showCloseButton: false,
      disableClose: true
    })
  }
}

function setup(create: () => Subject<Result<ServiceOrderDetail, OperationsError>>) {
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Caller", "caller@example.test", null, 4102444800000, 19)
  )
  TestBed.configureTestingModule({
    imports: [OrderCreateHost],
    providers: [
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      { provide: ServiceOrdersStore, useValue: { writing: () => false, createOrder: create } }
    ]
  })
  const fixture = TestBed.createComponent(OrderCreateHost)
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const open = async (locale?: Signal<AppLocale>) => {
    fixture.componentInstance.open(locale)
    await settle()
  }
  const dialog = () => document.querySelector<HTMLElement>("app-service-order-create-dialog")
  const field = (key: "estimatedAmount" | "observation") =>
    dialog()!.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      `#order-create-${key === "estimatedAmount" ? "amount" : "observation"}`
    ) as HTMLInputElement | HTMLTextAreaElement
  const fill = async (key: "estimatedAmount" | "observation", value: string) => {
    const control = field(key)
    control.value = value
    control.dispatchEvent(new Event("input", { bubbles: true }))
    control.dispatchEvent(new Event("blur"))
    await settle()
  }
  const submit = async () => {
    dialog()!
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await settle()
  }
  return { settle, open, dialog, field, fill, submit }
}

beforeEach(() => {
  document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
})
afterEach(() => {
  vi.restoreAllMocks()
  document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
})

describe("T7 order creation confirmation copy", () => {
  it("speaks the language the detail page hands over and keeps the confirmation unchanged", async () => {
    const s = setup(() => new Subject())
    await s.open(signal<AppLocale>("en"))
    const text = s.dialog()!.textContent ?? ""
    expect(text).toContain("Create order")
    expect(text).toContain("Request 17")
    expect(text).toContain("Cliente capturado")
    expect(text).toContain("Customer ID")
    expect(text).toContain("This action is irreversible")
    expect(text).toContain("Estimated amount (optional)")
    expect(text).toContain("Observation (optional)")
    expect(text).toContain("Confirm creation")
    expect(text).not.toContain("Crear orden")
  })

  it("resolves validation and write failures in the applied locale instead of freezing them", async () => {
    const create = vi.fn(() => new Subject<Result<ServiceOrderDetail, OperationsError>>())
    const s = setup(create)
    await s.open(signal<AppLocale>("en"))
    await s.fill("estimatedAmount", "10.999")
    await s.submit()
    expect(s.dialog()!.textContent).toContain(
      "Use an amount from 0 to 99999999.99, with a dot and up to two decimals."
    )
    expect(create).not.toHaveBeenCalled()
    await s.fill("estimatedAmount", "1200.50")
    await s.submit()
    expect(create).toHaveBeenCalledExactlyOnceWith(
      { requestId: 17, estimatedAmount: "1200.50", observation: null },
      8
    )
    const pending = create.mock.results[0].value as Subject<
      Result<ServiceOrderDetail, OperationsError>
    >
    pending.next(Result.failure(new OperationsError("CONFLICT", "RAW INTERNAL")))
    pending.complete()
    await s.settle()
    const text = s.dialog()!.textContent ?? ""
    expect(text).toContain("The request changed or was already attended.")
    expect(text).not.toContain("RAW INTERNAL")
    expect(text).not.toContain("La solicitud cambió")
  })

  it("keeps the authored Spanish when no consumer hands a locale over", async () => {
    const s = setup(() => new Subject())
    await s.open()
    const text = s.dialog()!.textContent ?? ""
    expect(text).toContain("Crear orden")
    expect(text).toContain("Importe estimado (opcional)")
    expect(text).toContain("Confirmar creación")
    expect(text).not.toContain("Create order")
  })
})
