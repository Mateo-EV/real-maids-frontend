import { Component, DestroyRef, inject, Signal, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { BehaviorSubject, Subject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { Result } from "@/app/shared/utils/result"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { OperationsError } from "../../../domain/errors/operations.error"
import {
  ReschedulingReasonSummary,
  ServiceOrderSummary
} from "../../../domain/models/operations-read.models"
import { GetActiveReschedulingReasonsUseCase } from "../../../application/use-cases/service-order-read.use-cases"
import { ServiceOrdersStore } from "../../state/service-orders.store"
import { ServiceOrderScheduleDialog } from "./service-order-schedule-dialog"

/**
 * T7d/S1: the schedule dialog speaks the language the order detail that opens it applies. It is
 * created by the root `HlmDialogService`, so the `/admin` scope is not reachable from its injector:
 * the consumer hands the reactive language over and a consumer that hands nothing keeps the authored
 * Spanish. The payload, validation rules and pending fencing are unchanged.
 */
export const order: ServiceOrderSummary = {
  id: 17,
  code: "OS-17",
  status: "PROGRAMADA",
  statusName: "Estado suministrado",
  requestId: 42,
  customerId: 8,
  customerName: "Cliente suministrado",
  propertyId: 31,
  propertyName: "Propiedad suministrada",
  serviceTypeId: 4,
  serviceTypeName: "Servicio suministrado",
  estimatedDurationMinutes: 90,
  estimatedAmount: "0.00",
  observation: null,
  schedule: null,
  assignedStaff: [{ staffId: 21, name: "Ana Suministrada", phone: null, role: "RESPONSABLE" }],
  createdAt: new Date("2026-03-02T09:30:00Z"),
  updatedAt: null
}
const reason: ReschedulingReasonSummary = {
  id: 5,
  name: "Motivo suministrado",
  description: null
}

@Component({ selector: "app-schedule-host", template: "" })
class ScheduleHost {
  private readonly dialogs = inject(HlmDialogService)
  private readonly destroyRef = inject(DestroyRef)
  private readonly ownerChanged = new Subject<void>()
  readonly saved = vi.fn()

  open(locale?: Signal<AppLocale>): void {
    this.dialogs.open(ServiceOrderScheduleDialog, {
      context: {
        order,
        owner: this.destroyRef,
        ownerChanged$: this.ownerChanged.asObservable(),
        current: () => true,
        onSaved: this.saved,
        locale
      },
      showCloseButton: false,
      disableClose: true
    })
  }
}

/** `language === undefined` installs no scope: the root default reports no verified session. */
function setup(language?: AppLocale) {
  const writing = signal(false)
  const reasons = new Subject<Result<readonly ReschedulingReasonSummary[], OperationsError>>()
  const scheduleResponse = new Subject<Result<ServiceOrderSummary, OperationsError>>()
  const scheduleOrder = vi.fn(() => scheduleResponse)
  const newReasons = vi.fn(() => reasons)
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Test", "identity@example.test", null, Date.now() + 600000, 7)
  )
  TestBed.configureTestingModule({
    imports: [ScheduleHost],
    providers: [
      { provide: ServiceOrdersStore, useValue: { writing, scheduleOrder } },
      { provide: GetActiveReschedulingReasonsUseCase, useValue: { execute: newReasons } },
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      ...(language ? provideLocaleScope(() => () => language) : [])
    ]
  })
  const fixture = TestBed.createComponent(ScheduleHost)
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const open = async (locale?: Signal<AppLocale>) => {
    fixture.componentInstance.open(locale)
    await settle()
  }
  const dialog = () => document.querySelector<HTMLElement>("app-service-order-schedule-dialog")
  const text = () => dialog()?.textContent ?? ""
  const submit = async () => {
    dialog()!
      .querySelectorAll<HTMLButtonElement>("button")
      .forEach(button => {
        if (button.type === "submit") button.click()
      })
    await settle()
  }
  return {
    fixture,
    settle,
    open,
    dialog,
    text,
    submit,
    writing,
    reasons,
    scheduleOrder,
    scheduleResponse,
    newReasons,
    saved: fixture.componentInstance.saved
  }
}

beforeEach(() => {
  document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
})
afterEach(() => {
  vi.restoreAllMocks()
  document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
})

describe("T7d order scheduling dialog copy", () => {
  it("speaks the language the order detail hands over and keeps supplied values literal", async () => {
    const s = setup("en")
    await s.open(signal<AppLocale>("en"))
    s.reasons.next(Result.success([reason]))
    await s.settle()
    const text = s.text()
    for (const authored of [
      "Schedule order",
      "Order 17 · OS-17 · Cliente suministrado",
      "Manual scheduling",
      "Date (YYYY-MM-DD)",
      "Start time",
      "Select a civil time. The browser may normalize the displayed value.",
      "End time (optional)",
      "Active reason (optional; the server decides whether it is required)",
      "Not selected",
      "Motivo suministrado",
      "Cancel",
      "Confirm schedule"
    ])
      expect(text).toContain(authored)
    expect(text).not.toContain("Programar orden")
    expect(text).not.toContain("Confirmar programación")
    expect(text).not.toContain("Sin seleccionar")
    expect(s.newReasons).toHaveBeenCalledOnce()
  })

  it("keeps the authored Spanish when no locale is handed over", async () => {
    const s = setup()
    await s.open()
    expect(s.text()).toContain("Programar orden")
    expect(s.text()).toContain("Confirmar programación")
    expect(s.text()).toContain("Sin seleccionar")
  })

  it("resolves validation, reason and pending copy in the applied locale", async () => {
    const s = setup("en")
    await s.open(signal<AppLocale>("en"))
    s.reasons.next(Result.failure(new OperationsError("UNAVAILABLE", "Reasons unavailable")))
    await s.settle()
    expect(s.text()).toContain("The active reasons could not be loaded.")
    expect(s.text()).toContain("Retry reasons")
    await s.submit()
    // The empty date/hours are the same authored rules, now in English.
    expect(s.text()).toContain("Enter a real date YYYY-MM-DD.")
    expect(s.text()).toContain("Enter a time HH:mm, with optional seconds.")
    s.writing.set(true)
    await s.settle()
    expect(s.text()).toContain("Saving…")
    expect(s.dialog()!.querySelector("hlm-spinner")?.getAttribute("aria-label")).toBe(
      "Saving schedule"
    )
    // Cancelling is fenced by the same unchanged pending gate.
    const cancel = [...s.dialog()!.querySelectorAll<HTMLButtonElement>("button")].find(
      button => button.textContent?.trim() === "Cancel"
    )
    expect(cancel?.disabled).toBe(true)
  })

  it("keeps confirmed-success and failure outcomes unchanged", async () => {
    const s = setup("en")
    await s.open(signal<AppLocale>("en"))
    s.reasons.next(Result.success([reason]))
    await s.settle()
    const date = s.dialog()!.querySelector<HTMLInputElement>("#order-schedule-date")!
    date.value = "2026-04-01"
    date.dispatchEvent(new Event("input"))
    const start = s.dialog()!.querySelector<HTMLInputElement>("#order-schedule-start")!
    start.value = "08:15"
    start.dispatchEvent(new Event("input"))
    await s.settle()
    await s.submit()
    expect(s.scheduleOrder).toHaveBeenCalledExactlyOnceWith(
      17,
      { date: "2026-04-01", startTime: "08:15", endTime: null, reasonId: null },
      8
    )
    s.scheduleResponse.next(Result.failure(new OperationsError("FORBIDDEN", "Forbidden backend")))
    await s.settle()
    expect(s.text()).toContain("The schedule was not confirmed")
    expect(s.text()).toContain("You do not have permission to make this change.")
    expect(s.text()).not.toContain("Forbidden backend")
    expect(s.saved).not.toHaveBeenCalled()
  })

  it("re-renders a stored failure and its validation copy after a locale change", async () => {
    const s = setup("en")
    const locale = signal<AppLocale>("en")
    await s.open(locale)
    s.reasons.next(Result.success([reason]))
    await s.settle()
    await s.submit()
    expect(s.text()).toContain("Enter a real date YYYY-MM-DD.")
    locale.set("es")
    await s.settle()
    expect(s.text()).toContain("Escribe una fecha real AAAA-MM-DD.")
    expect(s.text()).not.toContain("Enter a real date YYYY-MM-DD.")
  })
})
