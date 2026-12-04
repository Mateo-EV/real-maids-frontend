import { Component, DestroyRef, inject, Signal, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { BehaviorSubject, of, Subject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { PaginationResponse } from "@/app/shared/pagination/pagination.response"
import { Result } from "@/app/shared/utils/result"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { FieldOperationsError } from "@/app/features/field-operations/domain/errors/field-operations.error"
import { FieldStaffSummary } from "@/app/features/field-operations/domain/models/field-staff-summary"
import { FieldStaffStore } from "@/app/features/field-operations/presentation/state/field-staff.store"
import { OperationsError } from "../../../domain/errors/operations.error"
import { ServiceOrderSummary } from "../../../domain/models/operations-read.models"
import { ServiceOrdersStore } from "../../state/service-orders.store"
import { ServiceOrderTeamDialog } from "./service-order-team-dialog"

/**
 * T7d/S1: the team replacement dialog speaks the language the order detail that opens it applies.
 * It is created by the root `HlmDialogService`, so the consumer hands the reactive language over
 * through the existing context; a consumer that hands nothing keeps the authored Spanish. The
 * replace-everything payload, the empty-team confirmation and the pending fencing are unchanged.
 */
const staff: FieldStaffSummary = {
  id: 21,
  name: "Ana Suministrada",
  document: "555-0100",
  phone: null,
  email: null,
  language: "es",
  joinedOn: null,
  isActive: true,
  userId: null,
  accountEmail: null,
  availability: [],
  createdAt: new Date("2026-01-01T00:00:00Z")
}
const page: PaginationResponse<FieldStaffSummary> = {
  items: [staff],
  total: 21,
  offset: 0,
  limit: 20
}
const order = (assigned: ServiceOrderSummary["assignedStaff"]): ServiceOrderSummary => ({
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
  assignedStaff: assigned,
  createdAt: new Date("2026-03-02T09:30:00Z"),
  updatedAt: null
})

@Component({ selector: "app-team-host", template: "" })
class TeamHost {
  private readonly dialogs = inject(HlmDialogService)
  private readonly destroyRef = inject(DestroyRef)
  private readonly ownerChanged = new Subject<void>()
  readonly saved = vi.fn()

  open(locale?: Signal<AppLocale>, assigned: ServiceOrderSummary["assignedStaff"] = []): void {
    this.dialogs.open(ServiceOrderTeamDialog, {
      context: {
        order: order(assigned),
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
function setup(language?: AppLocale, readFails = false) {
  const writing = signal(false)
  const replaceResponse = new Subject<Result<ServiceOrderSummary, OperationsError>>()
  const replaceAssignments = vi.fn(() => replaceResponse)
  const entry = {
    result: page,
    loading: false,
    refreshing: false,
    error: undefined,
    expires: Date.now() + 60000
  }
  const readStaff = vi.fn(() =>
    readFails
      ? of(Result.failure(new FieldOperationsError("UNAVAILABLE", "Staff read failed")))
      : of(Result.success(page))
  )
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Test", "identity@example.test", null, Date.now() + 600000, 7)
  )
  TestBed.configureTestingModule({
    imports: [TeamHost],
    providers: [
      { provide: ServiceOrdersStore, useValue: { writing, replaceAssignments } },
      {
        provide: FieldStaffStore,
        useValue: { selectStaff: () => entry, readStaff }
      },
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      ...(language ? provideLocaleScope(() => () => language) : [])
    ]
  })
  const fixture = TestBed.createComponent(TeamHost)
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const open = async (
    locale?: Signal<AppLocale>,
    assigned: ServiceOrderSummary["assignedStaff"] = []
  ) => {
    fixture.componentInstance.open(locale, assigned)
    await settle()
  }
  const dialog = () => document.querySelector<HTMLElement>("app-service-order-team-dialog")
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
    readStaff,
    replaceAssignments,
    replaceResponse,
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

describe("T7d order team replacement dialog copy", () => {
  it("speaks the language the order detail hands over and keeps supplied values literal", async () => {
    const s = setup("en")
    await s.open(signal<AppLocale>("en"), [
      { staffId: 21, name: "Ana Suministrada", phone: null, role: "RESPONSABLE" },
      { staffId: 22, name: "Luis Suministrado", phone: null, role: "APOYO_NUEVO" }
    ])
    const text = s.text()
    for (const authored of [
      "Replace team",
      "Order 17 · OS-17 · Cliente suministrado",
      "The WHOLE current team will be replaced. Omitted people will be removed.",
      "Captured original team (2)",
      "Ana Suministrada · Staff ID 21 · RESPONSABLE",
      "Luis Suministrado · Staff ID 22 · APOYO_NUEVO",
      "Team that will replace the current one",
      "Up to 20 unique people.",
      "Supplied role: APOYO_NUEVO",
      "Role for Ana Suministrada",
      "Choose a role",
      "Remove",
      "Add to draft",
      "21 results · 0 of 21 · size 20",
      "I confirm the full replacement with the people and roles shown.",
      "Review the whole team before confirming.",
      "Cancel",
      "Confirm full replacement"
    ])
      expect(text).toContain(authored)
    const remove = s
      .dialog()!
      .querySelector<HTMLButtonElement>('button[aria-label="Remove Ana Suministrada"]')
    expect(remove, "Accessible remove label").not.toBeNull()
    expect(text).not.toContain("Reemplazar equipo")
    expect(text).not.toContain("Confirmar reemplazo completo")
    expect(text).not.toContain("Personal ID")
  })

  it("keeps the authored Spanish when no locale is handed over", async () => {
    const s = setup()
    await s.open(undefined, [
      { staffId: 21, name: "Ana Suministrada", phone: null, role: "RESPONSABLE" }
    ])
    expect(s.text()).toContain("Reemplazar equipo")
    expect(s.text()).toContain("Confirmar reemplazo completo")
    expect(s.text()).toContain("Personal ID 21")
  })

  it("keeps the explicitly confirmed empty-team removal in English", async () => {
    const s = setup("en")
    await s.open(signal<AppLocale>("en"), [])
    expect(s.text()).toContain("No assignments were supplied.")
    expect(s.text()).toContain("No members: confirming will remove ALL assignments from the order.")
    expect(s.text()).toContain("I confirm deleting ALL assignments of this order.")
    expect(s.text()).toContain("Confirm full replacement")
  })

  it("resolves the visible team validation, staff-read and pending copy in the applied locale", async () => {
    const s = setup("en", true)
    // One recognized role plus one unrecognized supplied role: the team rule itself is unchanged.
    await s.open(signal<AppLocale>("en"), [
      { staffId: 21, name: "Ana Suministrada", phone: null, role: "RESPONSABLE" },
      { staffId: 22, name: "Luis Suministrado", phone: null, role: "APOYO_NUEVO" }
    ])
    expect(s.text()).toContain("The staff could not be loaded. Previous data may be out of date.")
    expect(s.text()).toContain("Retry staff")
    expect(s.text()).toContain(
      "Up to 20 unique people; choose exactly one RESPONSABLE and APOYO for the rest."
    )
    s.writing.set(true)
    await s.settle()
    expect(s.text()).toContain("Saving…")
    expect(s.dialog()!.querySelector("hlm-spinner")?.getAttribute("aria-label")).toBe(
      "Replacing team"
    )
    const cancel = [...s.dialog()!.querySelectorAll<HTMLButtonElement>("button")].find(
      button => button.textContent?.trim() === "Cancel"
    )
    expect(cancel?.disabled).toBe(true)
  })

  it("keeps the unchanged replace-everything payload, confirmation rule and failure copy", async () => {
    const s = setup("en")
    await s.open(signal<AppLocale>("en"), [
      { staffId: 21, name: "Ana Suministrada", phone: null, role: "RESPONSABLE" }
    ])
    // The explicit confirmation is still required before anything is dispatched.
    await s.submit()
    expect(s.replaceAssignments).not.toHaveBeenCalled()
    const confirm = s.dialog()!.querySelector<HTMLInputElement>("#order-team-confirm")!
    confirm.click()
    await s.settle()
    await s.submit()
    expect(s.replaceAssignments).toHaveBeenCalledExactlyOnceWith(
      17,
      { assignments: [{ staffId: 21, role: "RESPONSABLE" }] },
      8
    )
    s.replaceResponse.next(Result.failure(new OperationsError("CONFLICT", "Conflict backend")))
    await s.settle()
    expect(s.text()).toContain("The replacement was not confirmed")
    expect(s.text()).toContain(
      "The order or availability changed. Check its state before retrying."
    )
    expect(s.text()).not.toContain("Conflict backend")
    expect(s.saved).not.toHaveBeenCalled()
  })

  it("re-renders the visible validation copy after a locale change", async () => {
    const s = setup("en")
    const locale = signal<AppLocale>("en")
    await s.open(locale, [
      { staffId: 22, name: "Luis Suministrado", phone: null, role: "APOYO_NUEVO" }
    ])
    expect(s.text()).toContain(
      "Up to 20 unique people; choose exactly one RESPONSABLE and APOYO for the rest."
    )
    locale.set("es")
    await s.settle()
    expect(s.text()).toContain(
      "Máximo 20 personas únicas; elige exactamente un RESPONSABLE y APOYO para los demás."
    )
    expect(s.text()).not.toContain(
      "Up to 20 unique people; choose exactly one RESPONSABLE and APOYO for the rest."
    )
  })

  // T2/S1,S4,S7 — the same documented marker scheduling reads also explains an assignment refusal,
  // rendered here in the applied locale as project copy and never as the backend sentence.
  describe("documented agenda refusals", () => {
    const captured = () => [
      { staffId: 21, name: "Ana Suministrada", phone: null, role: "RESPONSABLE" }
    ]

    /** Dispatches the unchanged replace-everything write and answers it with `error`. */
    async function refuse(s: ReturnType<typeof setup>, error: OperationsError, backend: string) {
      const confirm = s.dialog()!.querySelector<HTMLInputElement>("#order-team-confirm")!
      confirm.click()
      await s.settle()
      await s.submit()
      expect(s.replaceAssignments).toHaveBeenCalledExactlyOnceWith(
        17,
        { assignments: [{ staffId: 21, role: "RESPONSABLE" }] },
        8
      )
      s.replaceResponse.next(Result.failure(error))
      await s.settle()
      expect(s.text()).toContain("The replacement was not confirmed")
      // The backend sentence is never rendered, whatever the locale.
      expect(s.text()).not.toContain(backend)
      expect(s.saved).not.toHaveBeenCalled()
    }

    it("renders the approved-absence refusal instead of the generic conflict copy", async () => {
      const s = setup("en")
      await s.open(signal<AppLocale>("en"), captured())
      const backend =
        "El colaborador Ana Suministrada tiene una ausencia aprobada del 2026-04-01 al 2026-04-01"
      await refuse(s, new OperationsError("CONFLICT", backend, "AUSENCIA_APROBADA"), backend)
      expect(s.text()).toContain(
        "Someone on the team has an approved absence on that date. Reassign the service to someone else or schedule another date."
      )
      expect(s.text()).not.toContain("The order or availability changed.")
      // The draft survives the refusal and nothing was replayed.
      expect(s.replaceAssignments).toHaveBeenCalledOnce()
      expect(s.dialog()!.querySelector<HTMLInputElement>("#order-team-confirm")!.checked).toBe(true)
    })

    it("renders the overlapping-service refusal in the applied locale", async () => {
      const s = setup("en")
      await s.open(signal<AppLocale>("en"), captured())
      const backend =
        "Choque de horario: Ana Suministrada ya tiene la orden OS-9 el 2026-04-01 en ese horario"
      await refuse(s, new OperationsError("INVALID_DATA", backend, "CHOQUE_DE_HORARIO"), backend)
      expect(s.text()).toContain(
        "Someone on the team already has another active service at that time. Pick another time or change that person before confirming."
      )
      expect(s.text()).not.toContain("Check the data and the current state of the order.")
      expect(s.text()).not.toContain("OS-9")
    })

    it("renders the weekly-hours refusal in the authored Spanish", async () => {
      const s = setup()
      await s.open(undefined, captured())
      s.dialog()!.querySelector<HTMLInputElement>("#order-team-confirm")!.click()
      await s.settle()
      await s.submit()
      expect(s.replaceAssignments).toHaveBeenCalledOnce()
      s.replaceResponse.next(
        Result.failure(
          new OperationsError(
            "INVALID_DATA",
            "El horario 17:00-20:00 del VIERNES está fuera de la disponibilidad de Adriana Vega",
            "FUERA_DE_DISPONIBILIDAD"
          )
        )
      )
      await s.settle()
      expect(s.text()).toContain("No se confirmó el reemplazo")
      expect(s.text()).toContain(
        "El horario elegido queda fuera del horario laboral de parte del equipo. Elige otro horario o cambia a esa persona antes de confirmar."
      )
      expect(s.text()).not.toContain("Revisa los datos y el estado actual de la orden.")
      expect(s.text()).not.toContain("Adriana Vega")
    })

    it("keeps the unchanged copy when the refusal carries no documented marker", async () => {
      const s = setup("en")
      await s.open(signal<AppLocale>("en"), captured())
      await refuse(s, new OperationsError("CONFLICT", "Conflict backend"), "Conflict backend")
      expect(s.text()).toContain(
        "The order or availability changed. Check its state before retrying."
      )
      expect(s.text()).not.toContain("has an approved absence")
    })
  })
})
