import { Component, DestroyRef, inject, Signal, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { BehaviorSubject, of, Subject } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { AppLocale } from "@/app/core/i18n/locale"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { CustomersStore } from "@/app/features/customers/presentation/state/customers.store"
import { Result } from "@/app/shared/utils/result"
import { CustomerSupportError } from "../../domain/errors/customer-support.error"
import { SupportRequestView } from "../../domain/models/support-views"
import { SupportRequestsStore } from "../state/support-requests.store"
import { SupportMessageDialog } from "./support-message-dialog/support-message-dialog"
import { SupportRequestCreateDialog } from "./support-request-create-dialog/support-request-create-dialog"
import { SupportStateDialog } from "./support-state-dialog/support-state-dialog"

/**
 * T8/S1: the three staff overlays speak the language the page that opens them applies. They are
 * created by the root `HlmDialogService`, so the `/admin` scope the shell installs is not reachable
 * from their injector: each consumer hands its reactive read over through the existing context, and
 * a consumer that hands nothing keeps the authored Spanish. Payloads, pending gates, dismissal
 * guards and the lifecycle stay pinned by the existing specs; this file only watches copy.
 */
const request: SupportRequestView = {
  id: 17,
  customerId: 8,
  customerName: "Cliente autorizado",
  orderId: null,
  orderCode: null,
  requestTypeId: 4,
  requestTypeName: "Consulta",
  requiresResponse: true,
  state: "RECIBIDA",
  stateName: "Recibida",
  subject: "No puedo ver mi factura",
  description: "Descripción literal",
  registeredAt: new Date("2026-03-02T04:30:00Z"),
  closedAt: null
}

/** Types entry the create dialog reads: verified-empty, so its empty state is copy too. */
const typesEntry = {
  result: [] as readonly { id: number; name: string; requiresResponse: boolean }[],
  loading: false,
  refreshing: false,
  error: undefined,
  expires: Date.now() + 60000
}
const customersEntry = {
  result: {
    items: [{ id: 8, name: "Cliente autorizado", isActive: true }],
    offset: 0,
    limit: 20,
    total: 1
  },
  loading: false,
  refreshing: false,
  error: undefined,
  expires: Date.now() + 60000
}

/** Write outcomes stay caller-owned so each case observes exactly one documented answer. */
const replyOutcome = signal<Result<unknown, CustomerSupportError> | null>(null)
const createWrites: string[] = []
/** Read counter of the customer page: a confirmed locale change must not add a store read. */
const customerReads = { count: 0 }

@Component({ selector: "app-support-dialogs-host", template: "" })
class DialogsHost {
  private readonly dialogs = inject(HlmDialogService)
  private readonly destroyRef = inject(DestroyRef)

  openCreate(locale?: Signal<AppLocale>): void {
    this.dialogs.open(SupportRequestCreateDialog, {
      context: {
        owner: this.destroyRef,
        current: () => true,
        onCreated: () => {},
        locale
      },
      showCloseButton: false,
      disableClose: true
    })
  }

  openReply(locale?: Signal<AppLocale>): void {
    this.dialogs.open(SupportMessageDialog, {
      context: {
        request,
        owner: this.destroyRef,
        ownerChanged$: new Subject<void>(),
        current: () => true,
        onSaved: () => {},
        locale
      },
      showCloseButton: false,
      disableClose: true
    })
  }

  openState(locale?: Signal<AppLocale>): void {
    this.dialogs.open(SupportStateDialog, {
      context: {
        request,
        owner: this.destroyRef,
        ownerChanged$: new Subject<void>(),
        current: () => true,
        onSaved: () => {},
        locale
      },
      showCloseButton: false,
      disableClose: true
    })
  }
}

function setup() {
  replyOutcome.set(null)
  createWrites.splice(0)
  customerReads.count = 0
  // The session fence of the shared dialog lifecycle reads the root auth state.
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Caller", "caller@example.test", null, 4102444800000, 19)
  )
  TestBed.configureTestingModule({
    imports: [DialogsHost],
    providers: [
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session.asObservable() } },
      {
        provide: SupportRequestsStore,
        useValue: {
          writing: () => false,
          selectRequestTypes: () => typesEntry,
          observeRequestTypes: () => new Subject().asObservable(),
          createRequest: (params: unknown) => {
            createWrites.push(JSON.stringify(params))
            return new Subject().asObservable()
          },
          addMessage: () => {
            const outcome = replyOutcome()
            return outcome ? of(outcome) : new Subject().asObservable()
          },
          changeState: () => new Subject().asObservable()
        }
      },
      {
        provide: CustomersStore,
        useValue: {
          selectQuery: () => customersEntry,
          observeQuery: () => {
            customerReads.count++
            return new Subject().asObservable()
          }
        }
      }
    ]
  })
  const fixture = TestBed.createComponent(DialogsHost)
  const host = fixture.componentInstance
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const open = async (kind: "create" | "reply" | "state", locale?: Signal<AppLocale>) => {
    if (kind === "create") host.openCreate(locale)
    else if (kind === "reply") host.openReply(locale)
    else host.openState(locale)
    await settle()
  }
  const dialog = (selector: string) => {
    const element = document.querySelector<HTMLElement>(selector)
    expect(element, `${selector} must be mounted`).not.toBeNull()
    return element!
  }
  const submit = async (element: HTMLElement) => {
    const form = element.querySelector("form")
    expect(form, "Signal Form exposed through DOM").not.toBeNull()
    form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await settle()
  }
  return { fixture, open, settle, dialog, submit }
}

afterEach(() => {
  vi.restoreAllMocks()
  document.querySelectorAll(".cdk-overlay-container").forEach(node => node.remove())
})

describe("Support staff dialogs in the English locale", () => {
  it("renders the create overlay's copy in English and keeps the supplied catalogs literal", async () => {
    const s = setup()
    await s.open("create", signal<AppLocale>("en"))
    const element = s.dialog("app-support-request-create-dialog")
    const text = element.textContent!

    expect(element.querySelector("h2")?.textContent?.trim()).toBe("Create case")
    expect(text).toContain(
      "Register a support case for a customer. The server validates the creation and the permissions."
    )
    expect(text).toContain("Case details")
    expect(text).toContain("Customer (required)")
    expect(text).toContain("Case type (required)")
    expect(text).toContain("Subject (required)")
    expect(text).toContain("Description (required)")
    // The documented limits travel as placeholders, not as frozen sentences.
    expect(text).toContain("Up to 150 characters. Leading and trailing spaces are trimmed.")
    expect(text).toContain("Up to 4000 characters. Leading and trailing spaces are trimmed.")
    // The verified-empty type catalog is page copy, so it is translated too.
    expect(text).toContain("There are no case types in the received catalog.")
    expect(element.querySelector('button[type="submit"]')?.textContent?.trim()).toBe("Create case")
    expect(element.querySelector("#support-create-cancel")?.textContent?.trim()).toBe("Cancel")
    expect(text).not.toMatch(/Crear atención|Tipo de atención|Asunto|Descripción|Cancelar|Cargando/)
  })

  it("keeps the create overlay in Spanish when the opening consumer hands no locale over", async () => {
    const s = setup()
    await s.open("create")
    const element = s.dialog("app-support-request-create-dialog")
    expect(element.querySelector("h2")?.textContent?.trim()).toBe("Crear atención")
    expect(element.textContent).toContain("Datos de la atención")
    expect(element.querySelector('button[type="submit"]')?.textContent?.trim()).toBe(
      "Crear atención"
    )
  })

  it("renders the reply overlay in English and reports its validation and its refusal", async () => {
    const s = setup()
    await s.open("reply", signal<AppLocale>("en"))
    const element = s.dialog("app-support-message-dialog")
    const text = element.textContent!

    expect(element.querySelector("h2")?.textContent?.trim()).toBe("Add message")
    // Supplied id and subject stay exactly as the backend sent them.
    expect(text).toContain("Case #17")
    expect(text).toContain("No puedo ver mi factura")
    expect(text).toContain(
      "The server records the author and the date, and decides whether the message moves the status."
    )
    expect(text).toContain("Follow-up message")
    expect(text).toContain("Message (required)")
    expect(text).toContain("Up to 4000 characters. Leading and trailing spaces are trimmed.")
    expect(element.querySelector('button[type="submit"]')?.textContent?.trim()).toBe("Add message")
    expect(element.querySelector("#support-message-cancel")?.textContent?.trim()).toBe("Cancel")

    // Validation copy is resolved when the template renders, not frozen by the validator.
    await s.submit(element)
    expect(element.querySelector("#support-message-text-errors")?.textContent).toContain(
      "The message is required."
    )

    // A documented refusal is its own copy key; the server text is never printed.
    replyOutcome.set(Result.failure(new CustomerSupportError("FORBIDDEN")))
    const textarea = element.querySelector<HTMLTextAreaElement>("#support-message-text")!
    textarea.value = "Revisamos tu factura"
    textarea.dispatchEvent(new Event("input", { bubbles: true }))
    textarea.dispatchEvent(new Event("blur"))
    await s.settle()
    await s.submit(element)
    const alert = element.querySelector('[role="alert"]')
    expect(alert?.textContent).toContain("The message was not added")
    expect(alert?.textContent).toContain("You do not have permission to reply to this case.")
    expect(alert?.textContent).not.toContain("FORBIDDEN")
    expect(textarea.value).toBe("Revisamos tu factura")
  })

  it("renders the state overlay in English with the offered codes and a supplied current state", async () => {
    const s = setup()
    await s.open("state", signal<AppLocale>("en"))
    const element = s.dialog("app-support-state-dialog")
    const text = element.textContent!

    expect(element.querySelector("h2")?.textContent?.trim()).toBe("Change status")
    expect(text).toContain("Case #17")
    expect(text).toContain("No puedo ver mi factura")
    // The current state code and its supplied name are backend values, printed literally.
    expect(text).toContain("Current status: RECIBIDA · Recibida")
    expect(text).toContain("Status change")
    expect(text).toContain("Target status (required)")
    expect(text).toContain("Message (optional)")
    expect(text).toContain(
      "Up to 4000 characters. Some changes require replying to the customer; the server validates it."
    )
    expect(element.querySelector('button[type="submit"]')?.textContent?.trim()).toBe(
      "Change status"
    )
    // The offered vocabulary is the backend's closed set, minus the current state.
    const targets = Array.from(
      element.querySelector<HTMLSelectElement>("#support-state-target")!.options
    ).map(option => [option.value, option.textContent?.trim()])
    expect(targets).toEqual([
      ["", "Select a target status"],
      ["EN_REVISION", "EN_REVISION"],
      ["RESUELTA", "RESUELTA"],
      ["CERRADA", "CERRADA"]
    ])
    expect(text).not.toMatch(/Cambiar estado|Estado destino|Cancelar/)
  })

  it("re-renders the open overlay on a confirmed locale change without a new read", async () => {
    const s = setup()
    const locale = signal<AppLocale>("es")
    await s.open("state", locale)
    const element = s.dialog("app-support-state-dialog")
    expect(element.querySelector("h2")?.textContent?.trim()).toBe("Cambiar estado")
    locale.set("en")
    await s.settle()
    expect(element.querySelector("h2")?.textContent?.trim()).toBe("Change status")
    expect(element.textContent).toContain("Target status (required)")
    expect(element.textContent).toContain("Recibida")
  })

  it("gives the create picker's own chrome the handed-over locale without a new read", async () => {
    const s = setup()
    const locale = signal<AppLocale>("es")
    await s.open("create", locale)
    const element = s.dialog("app-support-request-create-dialog")
    const id = "support-create-customerId"
    element.querySelector<HTMLButtonElement>(`button#${id}`)!.click()
    await s.settle()
    const panel = document
      .getElementById(`${id}-options`)!
      .closest("hlm-combobox-content") as HTMLElement
    const reload = () =>
      [...panel.querySelectorAll("button")]
        .map(button => button.getAttribute("aria-label"))
        .find(label => label === "Reload options" || label === "Recargar opciones")
    // The dialog is created by the root service, so its own scope is Spanish until it is handed
    // the page's locale; the picker follows the same handed-over reading.
    expect(reload()).toBe("Recargar opciones")
    expect(panel.textContent).toContain("Página 1 de 1")
    const reads = customerReads.count

    locale.set("en")
    await s.settle()
    expect(reload()).toBe("Reload options")
    expect(panel.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe("Option pages")
    expect(panel.textContent).toContain("Page 1 of 1")
    expect(panel.textContent).toContain("Previous")
    expect(panel.textContent).toContain("Next")
    // Page-owned copy keeps traveling from the page catalog, not from the picker.
    expect(panel.querySelector<HTMLInputElement>('input[type="search"]')!.placeholder).toBe(
      "Search customer…"
    )
    // A confirmed locale change re-renders copy; it never dispatches another customer read.
    expect(customerReads.count).toBe(reads)
  })
})
