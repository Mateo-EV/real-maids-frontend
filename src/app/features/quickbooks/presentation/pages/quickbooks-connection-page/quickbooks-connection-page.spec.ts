import { signal } from "@angular/core"
import { ComponentFixture, TestBed } from "@angular/core/testing"
import { Subject, of } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { SESSION_LANGUAGE_SOURCE, SessionLanguageReader } from "@/app/core/i18n/locale-scope"
import { Result } from "@/app/shared/utils/result"
import {
  ConnectQuickbooksUseCase,
  DisconnectQuickbooksUseCase,
  GetQuickbooksStatusUseCase
} from "../../../application/use-cases/quickbooks-connection.use-cases"
import {
  ListQuickbooksCustomersUseCase,
  SynchronizeQuickbooksCustomerUseCase
} from "../../../application/use-cases/quickbooks-synchronization.use-cases"
import {
  GetQuickbooksOrderInvoiceUseCase,
  InvoiceQuickbooksOrderUseCase,
  ListQuickbooksOrdersUseCase,
  RefreshQuickbooksOrderPaymentUseCase
} from "../../../application/use-cases/quickbooks-orders.use-cases"
import {
  ListQuickbooksEventsUseCase,
  ListQuickbooksSynchronizationsUseCase,
  RetryQuickbooksSynchronizationUseCase
} from "../../../application/use-cases/quickbooks-history.use-cases"
import { QuickbooksError } from "../../../domain/errors/quickbooks.error"
import { QuickbooksStatus } from "../../../domain/models/quickbooks.models"
import { provideQuickbooksMemory } from "../../../infrastructure/quickbooks-memory.providers"
import {
  connectedStatus,
  disconnectedStatus
} from "../../../infrastructure/source/quickbooks-memory.seed"
import { QuickbooksConnectionPage } from "./quickbooks-connection-page"

/**
 * T2 / S1–S3 owns the connection card: one status read on entry, connected and disconnected
 * states, and connect/disconnect as explicit user actions against the feature-scoped memory
 * document. Nothing here may look like a simulation, offer an OAuth link or dispatch by itself.
 */

const mounted = (fixture: ComponentFixture<unknown>): HTMLElement =>
  fixture.nativeElement as HTMLElement

const text = (root: HTMLElement, selector: string): string | undefined =>
  root.querySelector(selector)?.textContent?.trim()

const statusReads = () => ({
  execute: vi.fn(() => of(Result.success<QuickbooksStatus>(connectedStatus())))
})

const compose = (options: {
  read?: () => unknown
  connect?: () => unknown
  disconnect?: () => unknown
  customers?: () => unknown
  orders?: () => unknown
  /** Verified session language; without it the page renders the Spanish source, as authored. */
  locale?: SessionLanguageReader
}) => {
  TestBed.configureTestingModule({
    imports: [QuickbooksConnectionPage],
    providers: [
      {
        provide: GetQuickbooksStatusUseCase,
        useValue: { execute: options.read ?? statusReads().execute }
      },
      {
        provide: ConnectQuickbooksUseCase,
        useValue: { execute: options.connect ?? (() => of(Result.success(connectedStatus()))) }
      },
      {
        provide: DisconnectQuickbooksUseCase,
        useValue: {
          execute:
            options.disconnect ?? (() => of(Result.success(disconnectedStatus(connectedStatus()))))
        }
      },
      {
        provide: ListQuickbooksCustomersUseCase,
        useValue: { execute: options.customers ?? (() => []) }
      },
      {
        provide: SynchronizeQuickbooksCustomerUseCase,
        useValue: {
          execute: () => of(Result.failure(new QuickbooksError("UNEXPECTED")))
        }
      },
      {
        provide: ListQuickbooksOrdersUseCase,
        useValue: { execute: options.orders ?? (() => []) }
      },
      {
        provide: InvoiceQuickbooksOrderUseCase,
        useValue: { execute: () => of(Result.failure(new QuickbooksError("UNEXPECTED"))) }
      },
      {
        provide: GetQuickbooksOrderInvoiceUseCase,
        useValue: { execute: () => of(Result.failure(new QuickbooksError("UNEXPECTED"))) }
      },
      {
        provide: RefreshQuickbooksOrderPaymentUseCase,
        useValue: { execute: () => of(Result.failure(new QuickbooksError("UNEXPECTED"))) }
      },
      {
        provide: ListQuickbooksSynchronizationsUseCase,
        useValue: {
          execute: () => of(Result.success({ items: [], total: 0, offset: 0, limit: 2 }))
        }
      },
      {
        provide: ListQuickbooksEventsUseCase,
        useValue: {
          execute: () => of(Result.success({ items: [], total: 0, offset: 0, limit: 2 }))
        }
      },
      {
        provide: RetryQuickbooksSynchronizationUseCase,
        useValue: { execute: () => of(Result.failure(new QuickbooksError("UNEXPECTED"))) }
      },
      ...(options.locale ? [{ provide: SESSION_LANGUAGE_SOURCE, useValue: options.locale }] : [])
    ]
  })
  const fixture = TestBed.createComponent(QuickbooksConnectionPage)
  return fixture
}

describe("QuickBooks connection page", () => {
  beforeEach(() => vi.restoreAllMocks())
  afterEach(() => TestBed.resetTestingModule())

  it("reads the status once on entry and never dispatches a connection action by itself", async () => {
    const read = vi.fn(() => of(Result.success<QuickbooksStatus>(connectedStatus())))
    const connect = vi.fn(() => of(Result.success<QuickbooksStatus>(connectedStatus())))
    const disconnect = vi.fn(() =>
      of(Result.success<QuickbooksStatus>(disconnectedStatus(connectedStatus())))
    )
    const fixture = compose({ read, connect, disconnect })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    expect(read).toHaveBeenCalledTimes(1)
    // No automatic connect, disconnect or retry: the card only reads.
    expect(connect).not.toHaveBeenCalled()
    expect(disconnect).not.toHaveBeenCalled()
    expect(root.querySelector('[data-quickbooks-state="connected"]')).not.toBeNull()
    expect(text(root, "[data-quickbooks-company]")).toBe(connectedStatus().companyName)
    expect(text(root, "[data-quickbooks-environment]")).toBe(connectedStatus().environment)
    expect(text(root, "[data-quickbooks-realm]")).toBe(connectedStatus().realmId)
    expect(text(root, "[data-quickbooks-authorized-by]")).toBe(connectedStatus().authorizedByName)
    // Instants are printed as supplied UTC metadata, never shifted by a local zone.
    expect(text(root, "[data-quickbooks-last-connected]")).toBe(
      connectedStatus().lastConnectedAt!.toISOString()
    )
    expect(root.querySelector("[data-quickbooks-connect]")).toBeNull()
    expect(root.querySelector("[data-quickbooks-disconnect]")).not.toBeNull()
  })

  it("shows a loading state until the read settles and then the verified connection", async () => {
    const reads = new Subject<Result<QuickbooksStatus, QuickbooksError>>()
    const fixture = compose({ read: () => reads })
    fixture.detectChanges()
    const root = mounted(fixture)
    expect(root.querySelector("[data-quickbooks-loading]")!.getAttribute("role")).toBe("status")
    expect(root.querySelector("[data-quickbooks-state]")).toBeNull()
    reads.next(Result.success(connectedStatus()))
    reads.complete()
    fixture.detectChanges()
    expect(root.querySelector("[data-quickbooks-loading]")).toBeNull()
    expect(text(root, "[data-quickbooks-state]")).toContain("Conectado")
    expect(root.querySelector('[data-quickbooks-state="connected"]')).not.toBeNull()
  })

  it("renders a disconnected connection with its own state and connect action", async () => {
    const fixture = compose({
      read: () => of(Result.success<QuickbooksStatus>(disconnectedStatus(connectedStatus())))
    })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    const state = root.querySelector('[data-quickbooks-state="disconnected"]')
    expect(state).not.toBeNull()
    expect(state!.textContent).toContain("Desconectado")
    expect(text(root, "[data-quickbooks-connect]")).toBe("Conectar QuickBooks")
    expect(root.querySelector("[data-quickbooks-disconnect]")).toBeNull()
    // A disconnected document keeps its configuration but exposes no company metadata.
    expect(root.querySelector("[data-quickbooks-company]")).toBeNull()
  })

  it("surfaces a read failure with a retry that is the only way to read again", async () => {
    const read = vi
      .fn()
      .mockReturnValueOnce(of(Result.failure(new QuickbooksError("NETWORK"))))
      .mockReturnValueOnce(of(Result.success<QuickbooksStatus>(connectedStatus())))
    const fixture = compose({ read })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    expect(read).toHaveBeenCalledTimes(1)
    const alert = root.querySelector("[data-quickbooks-read-error]")
    expect(alert).not.toBeNull()
    expect(alert!.getAttribute("role")).toBe("alert")
    expect(alert!.textContent).toContain("No se pudo contactar")
    expect(root.querySelector("[data-quickbooks-state]")).toBeNull()
    // Nothing reads again until the user asks for it.
    fixture.detectChanges()
    await fixture.whenStable()
    expect(read).toHaveBeenCalledTimes(1)
    root.querySelector<HTMLButtonElement>("[data-quickbooks-retry]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(read).toHaveBeenCalledTimes(2)
    expect(root.querySelector("[data-quickbooks-read-error]")).toBeNull()
    expect(root.querySelector('[data-quickbooks-state="connected"]')).not.toBeNull()
  })

  it("keeps the verified connection visible while an explicit retry refreshes it", async () => {
    const reads = new Subject<Result<QuickbooksStatus, QuickbooksError>>()
    const read = vi
      .fn()
      .mockReturnValueOnce(of(Result.success<QuickbooksStatus>(connectedStatus())))
      .mockReturnValueOnce(reads)
    const fixture = compose({ read })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    root.querySelector<HTMLButtonElement>("[data-quickbooks-refresh]")!.click()
    fixture.detectChanges()
    const state = root.querySelector('[data-quickbooks-state="connected"]')
    expect(state).not.toBeNull()
    expect(state!.textContent).toContain(connectedStatus().companyName)
    expect(root.querySelector("[data-quickbooks-refreshing]")).not.toBeNull()
    reads.next(Result.failure(new QuickbooksError("NETWORK")))
    reads.complete()
    fixture.detectChanges()
    // A failed revalidation keeps the verified data and its retryable notice.
    expect(root.querySelector('[data-quickbooks-state="connected"]')).not.toBeNull()
    expect(root.querySelector("[data-quickbooks-read-error]")).not.toBeNull()
  })

  it("connects on explicit action, refuses a duplicate while pending and shows the result", async () => {
    const connects = new Subject<Result<QuickbooksStatus, QuickbooksError>>()
    const connect = vi.fn(() => connects)
    const fixture = compose({
      read: () => of(Result.success<QuickbooksStatus>(disconnectedStatus(connectedStatus()))),
      connect
    })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    const button = () => root.querySelector<HTMLButtonElement>("[data-quickbooks-connect]")!
    button().click()
    fixture.detectChanges()
    expect(connect).toHaveBeenCalledTimes(1)
    expect(button().disabled).toBe(true)
    expect(root.querySelector("[data-quickbooks-pending]")?.textContent).toContain(
      "Conectando con QuickBooks"
    )
    expect(root.querySelector("[data-quickbooks-pending]")?.getAttribute("role")).toBe("status")
    // A second activation while pending never dispatches again.
    button().click()
    button().dispatchEvent(new Event("click"))
    fixture.detectChanges()
    expect(connect).toHaveBeenCalledTimes(1)
    connects.next(Result.success(connectedStatus()))
    connects.complete()
    fixture.detectChanges()
    expect(root.querySelector("[data-quickbooks-pending]")).toBeNull()
    expect(root.querySelector('[data-quickbooks-state="connected"]')).not.toBeNull()
    expect(root.querySelector("[data-quickbooks-action-error]")).toBeNull()
  })

  it("keeps the previous state and offers an explicit retry when connecting fails", async () => {
    const fixture = compose({
      read: () => of(Result.success<QuickbooksStatus>(disconnectedStatus(connectedStatus()))),
      connect: () => of(Result.failure(new QuickbooksError("INTEGRATION_REJECTED")))
    })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    root.querySelector<HTMLButtonElement>("[data-quickbooks-connect]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const alert = root.querySelector("[data-quickbooks-action-error]")
    expect(alert).not.toBeNull()
    expect(alert!.textContent).toContain("No se pudo conectar")
    // The verified disconnected state survives and the action stays available for a retry.
    expect(root.querySelector('[data-quickbooks-state="disconnected"]')).not.toBeNull()
    expect(root.querySelector<HTMLButtonElement>("[data-quickbooks-connect]")!.disabled).toBe(false)
  })

  it("disconnects only from the explicit action and shows the disconnected state", async () => {
    const disconnect = vi.fn(() =>
      of(Result.success<QuickbooksStatus>(disconnectedStatus(connectedStatus())))
    )
    const fixture = compose({ disconnect })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    expect(disconnect).not.toHaveBeenCalled()
    root.querySelector<HTMLButtonElement>("[data-quickbooks-disconnect]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(disconnect).toHaveBeenCalledTimes(1)
    expect(root.querySelector('[data-quickbooks-state="disconnected"]')).not.toBeNull()
    expect(root.querySelector("[data-quickbooks-connect]")).not.toBeNull()
  })

  it("uses the real feature composition so the connect and disconnect cycle works in memory", async () => {
    TestBed.configureTestingModule({
      imports: [QuickbooksConnectionPage],
      providers: [provideQuickbooksMemory()]
    })
    const fixture = TestBed.createComponent(QuickbooksConnectionPage)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    expect(root.querySelector('[data-quickbooks-state="connected"]')).not.toBeNull()
    root.querySelector<HTMLButtonElement>("[data-quickbooks-disconnect]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(root.querySelector('[data-quickbooks-state="disconnected"]')).not.toBeNull()
    root.querySelector<HTMLButtonElement>("[data-quickbooks-connect]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(root.querySelector('[data-quickbooks-state="connected"]')).not.toBeNull()
    expect(text(root, "[data-quickbooks-company]")).toBe(connectedStatus().companyName)
  })

  it("mounts the customer synchronization and order invoicing sections only while the connection is active", async () => {
    const rows = {
      execute: () => [
        {
          id: 12,
          name: "Amelia Foster",
          email: "amelia.foster@example.com",
          document: "45872103",
          synchronizationId: "7701",
          synchronization: { status: "SINCRONIZADO", attemptCount: 1 }
        }
      ]
    }
    const fixture = compose({ customers: rows.execute })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    expect(root.querySelector("app-quickbooks-customers")).not.toBeNull()
    expect(root.querySelector("app-quickbooks-orders")).not.toBeNull()
    expect(root.querySelector("app-quickbooks-history")).not.toBeNull()
    expect(
      root.querySelector('[data-quickbooks-customer="12"] [data-quickbooks-customer-state]')
        ?.textContent
    ).toContain("Sincronizado")

    root.querySelector<HTMLButtonElement>("[data-quickbooks-disconnect]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    // A disconnected document offers neither customer synchronization nor invoicing.
    expect(root.querySelector("app-quickbooks-customers")).toBeNull()
    expect(root.querySelector("app-quickbooks-orders")).toBeNull()
    expect(root.querySelector("app-quickbooks-history")).toBeNull()
  })

  it("re-reads the customer section after the history confirms a retry of a shared record", async () => {
    TestBed.configureTestingModule({
      imports: [QuickbooksConnectionPage],
      providers: [provideQuickbooksMemory()]
    })
    const fixture = TestBed.createComponent(QuickbooksConnectionPage)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    const customerRow = (id: number) =>
      root.querySelector<HTMLElement>(`[data-quickbooks-customer="${id}"]`)!
    expect(text(customerRow(18), "[data-quickbooks-customer-state]")).toBe("Con error")

    root
      .querySelector<HTMLButtonElement>(
        '[data-quickbooks-history-sync="7702"] [data-quickbooks-history-retry]'
      )!
      .click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    // The retried record is the one the customer section projects: both show the same stored state.
    expect(text(customerRow(18), "[data-quickbooks-customer-state]")).toBe("Sincronizado")
    expect(text(customerRow(18), "[data-quickbooks-customer-synchronized]")).toContain("Intento 3")
    expect(customerRow(18).querySelector("[data-quickbooks-customer-error]")).toBeNull()
    // No other customer outcome changed and no invoicing or payment state was touched.
    expect(text(customerRow(12), "[data-quickbooks-customer-state]")).toBe("Sincronizado")
    expect(text(customerRow(24), "[data-quickbooks-customer-state]")).toBe("Sin sincronizar")
    expect(text(root, '[data-quickbooks-order="501"] [data-quickbooks-order-state]')).toBe(
      "Sin facturar"
    )
    // A retry is not an invoice read: no invoice card is opened and no payment is consulted.
    expect(root.querySelector("[data-quickbooks-invoice]")).toBeNull()
    expect(root.querySelector("[data-quickbooks-invoice-payment-success]")).toBeNull()
  })

  // S1/T8: the screen renders the copy of an English session from its owned catalog, and a locale
  // change re-renders the same instance instead of remounting or reading the connection again.
  it("renders the connection copy of an English session and re-renders on a locale change", async () => {
    const read = vi.fn(() => of(Result.success<QuickbooksStatus>(connectedStatus())))
    const language = signal<AppLocale | null>("en")
    const fixture = compose({ read, locale: () => language() })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    expect(root.textContent).toContain("The company's QuickBooks connection status.")
    expect(text(root, "[data-quickbooks-state]")).toContain("Connected")
    expect(root.textContent).toContain("Access validity (UTC)")
    expect(root.textContent).toContain("Refresh status")
    expect(text(root, "[data-quickbooks-disconnect]")).toBe("Disconnect QuickBooks")
    // The brand and every supplied backend value stay literal in both locales.
    expect(root.querySelector("h1")?.textContent?.trim()).toBe("QuickBooks")
    expect(text(root, "[data-quickbooks-company]")).toBe(connectedStatus().companyName)
    expect(text(root, "[data-quickbooks-realm]")).toBe(connectedStatus().realmId)
    expect(read).toHaveBeenCalledTimes(1)

    language.set("es")
    fixture.detectChanges()
    expect(root.textContent).toContain("Estado de la conexión de la empresa con QuickBooks.")
    expect(text(root, "[data-quickbooks-state]")).toContain("Conectado")
    expect(read).toHaveBeenCalledTimes(1)
  })

  it("resolves the closed read failure and the stale notice in English", async () => {
    const read = vi
      .fn()
      .mockReturnValueOnce(of(Result.failure(new QuickbooksError("NETWORK"))))
      .mockReturnValueOnce(of(Result.failure(new QuickbooksError("FORBIDDEN"))))
    const fixture = compose({ read, locale: () => "en" })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    const alert = root.querySelector("[data-quickbooks-read-error]")
    expect(alert!.textContent).toContain("The QuickBooks service could not be reached. Try again.")
    expect(alert!.textContent).not.toContain("No se pudo contactar")
    expect(text(root, "[data-quickbooks-retry]")).toBe("Retry")
    // The same retry resolves the second code too: the copy is mapped by code, never frozen.
    root.querySelector<HTMLButtonElement>("[data-quickbooks-retry]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(read).toHaveBeenCalledTimes(2)
    expect(root.querySelector("[data-quickbooks-read-error]")!.textContent).toContain(
      "You do not have permission to view the QuickBooks connection."
    )
  })

  it("renders the disconnected state and its action in English", async () => {
    const fixture = compose({
      read: () => of(Result.success<QuickbooksStatus>(disconnectedStatus(connectedStatus()))),
      locale: () => "en"
    })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    const state = root.querySelector('[data-quickbooks-state="disconnected"]')
    expect(state!.textContent).toContain("Disconnected")
    expect(state!.textContent).toContain("There is no active QuickBooks connection.")
    expect(text(root, "[data-quickbooks-connect]")).toBe("Connect QuickBooks")
  })

  it("renders the pending and failure copy of an explicit action in English", async () => {
    const connects = new Subject<Result<QuickbooksStatus, QuickbooksError>>()
    const fixture = compose({
      read: () => of(Result.success<QuickbooksStatus>(disconnectedStatus(connectedStatus()))),
      connect: () => connects,
      locale: () => "en"
    })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    root.querySelector<HTMLButtonElement>("[data-quickbooks-connect]")!.click()
    fixture.detectChanges()
    expect(root.querySelector("[data-quickbooks-pending]")!.textContent).toContain(
      "Connecting to QuickBooks…"
    )
    connects.next(Result.failure(new QuickbooksError("UNAUTHENTICATED")))
    connects.complete()
    fixture.detectChanges()
    const alert = root.querySelector("[data-quickbooks-action-error]")
    expect(alert!.textContent).toContain("Your session is not available. Sign in again.")
    expect(alert!.textContent).toContain(
      "The connection keeps the state shown; you can try again whenever you want."
    )
    // The verified disconnected state and the explicit retry action stay untouched.
    expect(root.querySelector('[data-quickbooks-state="disconnected"]')).not.toBeNull()
    expect(root.querySelector<HTMLButtonElement>("[data-quickbooks-connect]")!.disabled).toBe(false)
  })

  it("stays an ordinary connection screen: no OAuth destination, no simulation wording, accessible feedback", async () => {
    const fixture = compose({})
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)
    // No fabricated authorization link and no external navigation of any kind.
    expect(root.querySelectorAll("a")).toHaveLength(0)
    expect(root.innerHTML).not.toMatch(/intuit\.com|oauth|authorization_url/i)
    expect(root.textContent).not.toMatch(/simulaci[oó]n|demo|mock|ficticio|falso/i)
    expect(root.querySelector("h1")?.textContent?.trim()).toBe("QuickBooks")
    // Every action is named by its visible text, so no icon-only control hides its meaning.
    const buttons = Array.from(root.querySelectorAll("button"))
    expect(buttons.length).toBeGreaterThan(0)
    for (const button of buttons) {
      expect(button.textContent?.trim().length).toBeGreaterThan(0)
      expect(button.hasAttribute("aria-label")).toBe(false)
    }
    // The connection state is announced by text, never by color alone.
    expect(
      text(root, "[data-quickbooks-state] [hlmBadge], [data-quickbooks-state] span")
    ).toContain("Conectado")
  })
})
