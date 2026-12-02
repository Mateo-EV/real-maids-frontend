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
import { ServiceRequestSummary } from "../../../domain/models/operations-read.models"
import { ServiceRequestsStore } from "../../state/service-requests.store"
import { ServiceRequestCancelDialog } from "./service-request-cancel-dialog"

/**
 * T7/S1: the cancellation confirmation speaks the language the detail page that opens it applies.
 * The dialog is created by the root `HlmDialogService`, so the `/admin` scope the shell installs is
 * not reachable from its injector: the consumer hands the reactive language over and a consumer
 * that hands nothing keeps the authored Spanish. The payload, the pending gate and the lifecycle
 * are pinned by the existing specs; this file only watches copy.
 */
const request: ServiceRequestSummary = {
  id: 17,
  customerId: 8,
  customerName: "Cliente capturado",
  propertyId: 31,
  propertyName: "Propiedad capturada",
  serviceTypeId: 4,
  serviceTypeName: "Tipo capturado",
  description: null,
  desiredDate: null,
  status: "registrada",
  registeredByName: "Operadora devuelta",
  registeredAt: new Date("2026-03-02T04:30:00Z"),
  updatedAt: null
}

@Component({ selector: "app-cancel-host", template: "" })
class CancelHost {
  private readonly dialogs = inject(HlmDialogService)
  private readonly destroyRef = inject(DestroyRef)

  open(locale?: Signal<AppLocale>): void {
    this.dialogs.open(ServiceRequestCancelDialog, {
      context: {
        request,
        owner: this.destroyRef,
        ownerChanged$: new Subject<void>(),
        current: () => true,
        onCancelled: () => {},
        locale
      },
      showCloseButton: false,
      disableClose: true
    })
  }
}

function setup(cancel: () => Subject<Result<unknown, OperationsError>>) {
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Caller", "caller@example.test", null, 4102444800000, 19)
  )
  TestBed.configureTestingModule({
    imports: [CancelHost],
    providers: [
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      { provide: ServiceRequestsStore, useValue: { writing: () => false, cancelRequest: cancel } }
    ]
  })
  const fixture = TestBed.createComponent(CancelHost)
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
  const dialog = () => document.querySelector<HTMLElement>("app-service-request-cancel-dialog")
  const field = () =>
    dialog()!.querySelector<HTMLTextAreaElement>("#request-cancel-reason") as HTMLTextAreaElement
  const submit = async () => {
    dialog()!
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await settle()
  }
  return { settle, open, dialog, field, submit }
}

beforeEach(() => {
  document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
})
afterEach(() => {
  vi.restoreAllMocks()
  document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
})

describe("T7 request cancellation confirmation copy", () => {
  it("speaks the language the detail page hands over and keeps the confirmation unchanged", async () => {
    const s = setup(() => new Subject())
    await s.open(signal<AppLocale>("en"))
    const text = s.dialog()!.textContent ?? ""
    expect(text).toContain("Cancel request")
    expect(text).toContain("Request 17")
    expect(text).toContain("Cliente capturado")
    expect(text).toContain("Customer ID")
    expect(text).toContain("This action is irreversible. The request will be cancelled.")
    expect(text).toContain("Reason (required)")
    expect(text).toContain("Between 1 and 250 characters.")
    expect(text).toContain("Confirm cancellation")
    expect(text).not.toContain("Cancelar solicitud")
    expect(s.dialog()!.querySelector("hlm-spinner")).toBeNull()
  })

  it("resolves validation and write failures in the applied locale instead of freezing them", async () => {
    const cancel = vi.fn(() => new Subject<Result<unknown, OperationsError>>())
    const s = setup(cancel)
    await s.open(signal<AppLocale>("en"))
    await s.submit()
    expect(s.dialog()!.textContent).toContain("Write a reason between 1 and 250 characters.")
    expect(cancel).not.toHaveBeenCalled()
    const field = s.field()
    field.value = "Motivo válido"
    field.dispatchEvent(new Event("input", { bubbles: true }))
    field.dispatchEvent(new Event("blur"))
    await s.settle()
    await s.submit()
    expect(cancel).toHaveBeenCalledExactlyOnceWith(17, { reason: "Motivo válido" }, 8)
    const pending = cancel.mock.results[0].value as Subject<Result<unknown, OperationsError>>
    pending.next(Result.failure(new OperationsError("FORBIDDEN", "RAW INTERNAL")))
    pending.complete()
    await s.settle()
    const text = s.dialog()!.textContent ?? ""
    expect(text).toContain("You do not have permission to cancel this request.")
    expect(text).not.toContain("RAW INTERNAL")
    expect(text).not.toContain("No tienes permiso")
  })

  it("keeps the authored Spanish when no consumer hands a locale over", async () => {
    const s = setup(() => new Subject())
    await s.open()
    const text = s.dialog()!.textContent ?? ""
    expect(text).toContain("Cancelar solicitud")
    expect(text).toContain("Motivo (obligatorio)")
    expect(text).toContain("Confirmar cancelación")
    expect(text).not.toContain("Cancel request")
  })
})
