import { signal } from "@angular/core"
import { ComponentFixture, TestBed } from "@angular/core/testing"
import { of, Subject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { SESSION_LANGUAGE_SOURCE, SessionLanguageReader } from "@/app/core/i18n/locale-scope"
import { Result } from "@/app/shared/utils/result"
import { QuickbooksCustomerRow } from "../../../application/ports/quickbooks-customers.port"
import {
  ListQuickbooksCustomersUseCase,
  SynchronizeQuickbooksCustomerUseCase
} from "../../../application/use-cases/quickbooks-synchronization.use-cases"
import { QuickbooksError } from "../../../domain/errors/quickbooks.error"
import { SynchronizationSummary } from "../../../domain/models/quickbooks.models"
import { provideQuickbooksMemory } from "../../../infrastructure/quickbooks-memory.providers"
import {
  createQuickbooksMemoryState,
  SYNCHRONIZED_AT
} from "../../../infrastructure/source/quickbooks-memory.seed"
import { QuickbooksCustomersPanel } from "./quickbooks-customers"

/** T3 / S3 «sincronizar clientes»: the synthetic customer list and its explicit,
 * per-record synchronization action. No CRM data, no HTTP, no automatic dispatch. */

const seeds = createQuickbooksMemoryState()

const customerRows = (): QuickbooksCustomerRow[] =>
  seeds.customers.map(customer => ({
    ...customer,
    synchronization:
      seeds.synchronizations.find(item => item.id === customer.synchronizationId) ?? null
  }))

const synchronized = seeds.synchronizations[0]
const failedSync = seeds.synchronizations[1]

const mounted = (fixture: ComponentFixture<unknown>): HTMLElement =>
  fixture.nativeElement as HTMLElement

const row = (root: HTMLElement, id: number): HTMLElement => {
  const element = root.querySelector<HTMLElement>(`[data-quickbooks-customer="${id}"]`)
  if (!element) throw new Error(`Missing customer row ${id}`)
  return element
}

const text = (element: HTMLElement, selector: string): string | undefined =>
  element.querySelector(selector)?.textContent?.trim()

const compose = (options: {
  read?: () => QuickbooksCustomerRow[]
  synchronize?: () => unknown
  /** Verified session language; without it the panel renders the Spanish source, as authored. */
  locale?: SessionLanguageReader
}) => {
  TestBed.configureTestingModule({
    imports: [QuickbooksCustomersPanel],
    providers: [
      {
        provide: ListQuickbooksCustomersUseCase,
        useValue: { execute: options.read ?? customerRows }
      },
      {
        provide: SynchronizeQuickbooksCustomerUseCase,
        useValue: {
          execute:
            options.synchronize ?? (() => of(Result.failure(new QuickbooksError("UNEXPECTED"))))
        }
      },
      ...(options.locale ? [{ provide: SESSION_LANGUAGE_SOURCE, useValue: options.locale }] : [])
    ]
  })
  const fixture = TestBed.createComponent(QuickbooksCustomersPanel)
  fixture.detectChanges()
  return fixture
}

describe("QuickBooks customer synchronization panel", () => {
  beforeEach(() => vi.restoreAllMocks())
  afterEach(() => TestBed.resetTestingModule())

  it("lists the customers once on entry with their supplied state and never synchronizes by itself", async () => {
    const read = vi.fn(customerRows)
    const synchronize = vi.fn(() => of(Result.success(synchronized)))
    const fixture = compose({ read, synchronize })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    expect(read).toHaveBeenCalledTimes(1)
    expect(synchronize).not.toHaveBeenCalled()
    expect(root.querySelectorAll("[data-quickbooks-customer]")).toHaveLength(3)
    expect(text(row(root, 12), "[data-quickbooks-customer-name]")).toBe("Amelia Foster")
    expect(text(row(root, 12), "[data-quickbooks-customer-state]")).toBe("Sincronizado")
    expect(text(row(root, 12), "[data-quickbooks-customer-synchronized]")).toContain(
      synchronized.lastSynchronizedAt!.toISOString()
    )
    expect(text(row(root, 12), "[data-quickbooks-customer-synchronized]")).toContain(
      synchronized.externalId!
    )
    // The failed record keeps the state and the diagnostics the source supplied.
    expect(text(row(root, 18), "[data-quickbooks-customer-state]")).toBe("Con error")
    expect(text(row(root, 18), "[data-quickbooks-customer-error]")).toBe(
      failedSync.lastErrorSummary
    )
    expect(text(row(root, 24), "[data-quickbooks-customer-state]")).toBe("Sin sincronizar")
    expect(text(row(root, 24), "[data-quickbooks-customer-email]")).toBe("Sin correo registrado")
    expect(row(root, 24).querySelector("[data-quickbooks-customer-synchronized]")).toBeNull()
    expect(row(root, 12).querySelector("[data-quickbooks-customer-success]")).toBeNull()
  })

  it("dispatches one synchronization on explicit action and shows the per-record outcome", async () => {
    const writes = new Subject<Result<SynchronizationSummary, QuickbooksError>>()
    const synchronize = vi.fn(() => writes)
    let stored = customerRows()
    const read = vi.fn(() => stored)
    const fixture = compose({ read, synchronize })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    const button = row(root, 24).querySelector<HTMLButtonElement>(
      "[data-quickbooks-customer-sync]"
    )!
    button.click()
    fixture.detectChanges()
    expect(synchronize).toHaveBeenCalledTimes(1)
    expect(synchronize).toHaveBeenCalledWith({ customerId: 24 })
    expect(button.disabled).toBe(true)
    expect(
      row(root, 24).querySelector("[data-quickbooks-customer-pending]")?.textContent
    ).toContain("Sincronizando")
    // A second activation while pending never dispatches again.
    button.click()
    row(root, 12).querySelector<HTMLButtonElement>("[data-quickbooks-customer-sync]")!.click()
    fixture.detectChanges()
    expect(synchronize).toHaveBeenCalledTimes(1)

    const confirmed = { ...synchronized, id: "7704", localId: "24", externalId: "QB-CUS-2401" }
    stored = customerRows().map(item =>
      item.id === 24 ? { ...item, synchronizationId: "7704", synchronization: confirmed } : item
    )
    writes.next(Result.success(confirmed))
    writes.complete()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    // The rows are read again from the source instead of being patched locally.
    expect(read).toHaveBeenCalledTimes(2)
    expect(row(root, 24).querySelector("[data-quickbooks-customer-pending]")).toBeNull()
    expect(text(row(root, 24), "[data-quickbooks-customer-state]")).toBe("Sincronizado")
    expect(
      row(root, 24).querySelector("[data-quickbooks-customer-success]")?.textContent
    ).toContain("Cliente sincronizado")
    // Only the synchronized record reports the confirmation.
    expect(row(root, 12).querySelector("[data-quickbooks-customer-success]")).toBeNull()
  })

  it("keeps the verified rows and a per-record alert when the action fails", async () => {
    const synchronize = vi.fn(() => of(Result.failure(new QuickbooksError("NETWORK"))))
    const fixture = compose({ synchronize })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    row(root, 24).querySelector<HTMLButtonElement>("[data-quickbooks-customer-sync]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    expect(synchronize).toHaveBeenCalledTimes(1)
    const alert = row(root, 24).querySelector("[data-quickbooks-customer-failure]")
    expect(alert).not.toBeNull()
    expect(alert!.getAttribute("role")).toBe("alert")
    expect(alert!.textContent).toContain("No se pudo contactar")
    expect(row(root, 24).querySelector("[data-quickbooks-customer-success]")).toBeNull()
    expect(text(row(root, 24), "[data-quickbooks-customer-state]")).toBe("Sin sincronizar")
    expect(root.querySelectorAll("[data-quickbooks-customer]")).toHaveLength(3)
    // Nothing retries by itself; the record stays actionable for an explicit attempt.
    fixture.detectChanges()
    await fixture.whenStable()
    expect(synchronize).toHaveBeenCalledTimes(1)
    expect(
      row(root, 24).querySelector<HTMLButtonElement>("[data-quickbooks-customer-sync]")!.disabled
    ).toBe(false)
  })

  it("synchronizes against the real feature composition and reports the stored result", async () => {
    TestBed.configureTestingModule({
      imports: [QuickbooksCustomersPanel],
      providers: [provideQuickbooksMemory()]
    })
    const fixture = TestBed.createComponent(QuickbooksCustomersPanel)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    expect(root.querySelectorAll("[data-quickbooks-customer]")).toHaveLength(3)
    expect(text(row(root, 24), "[data-quickbooks-customer-state]")).toBe("Sin sincronizar")
    row(root, 24).querySelector<HTMLButtonElement>("[data-quickbooks-customer-sync]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    expect(text(row(root, 24), "[data-quickbooks-customer-state]")).toBe("Sincronizado")
    const record = text(row(root, 24), "[data-quickbooks-customer-synchronized]")
    expect(record).toContain(SYNCHRONIZED_AT.toISOString())
    expect(record).toContain("QB-CUS-2401")
    expect(record).toContain("Intento 1")
    expect(row(root, 24).querySelector("[data-quickbooks-customer-success]")).not.toBeNull()
  })

  // S1/T8: the panel inherits the locale of the `/admin` scope it is rendered in.
  it("renders the customer list copy of an English session and re-renders on a locale change", async () => {
    const language = signal<AppLocale | null>("en")
    const read = vi.fn(customerRows)
    const fixture = compose({ read, locale: () => language() })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    expect(root.textContent).toContain("Customers")
    expect(root.textContent).toContain(
      "Company customers and their QuickBooks synchronization state."
    )
    expect(text(row(root, 12), "[data-quickbooks-customer-state]")).toBe("Synchronized")
    expect(text(row(root, 18), "[data-quickbooks-customer-state]")).toBe("With error")
    expect(text(row(root, 24), "[data-quickbooks-customer-state]")).toBe("Not synchronized")
    expect(text(row(root, 24), "[data-quickbooks-customer-email]")).toBe("No registered email")
    // Supplied values stay literal; only the authored labels travel through the catalog.
    expect(text(row(root, 12), "[data-quickbooks-customer-name]")).toBe("Amelia Foster")
    expect(text(row(root, 12), "[data-quickbooks-customer-synchronized]")).toContain("Attempt 1")
    expect(text(row(root, 12), "[data-quickbooks-customer-synchronized]")).toContain(
      "Reference QB-CUS-1201"
    )
    const syncButton = text(row(root, 24), "[data-quickbooks-customer-sync]")
    expect(syncButton).toContain("Synchronize")
    expect(syncButton).toContain("with QuickBooks")
    expect(read).toHaveBeenCalledTimes(1)

    language.set("es")
    fixture.detectChanges()
    expect(text(row(root, 12), "[data-quickbooks-customer-state]")).toBe("Sincronizado")
    expect(read).toHaveBeenCalledTimes(1)
  })

  it("resolves the per-record pending, success and failure copy in English", async () => {
    const writes = new Subject<Result<SynchronizationSummary, QuickbooksError>>()
    const synchronize = vi
      .fn()
      .mockReturnValueOnce(writes)
      .mockReturnValueOnce(of(Result.failure(new QuickbooksError("FORBIDDEN"))))
    const fixture = compose({ synchronize, locale: () => "en" })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    const button = () =>
      row(root, 24).querySelector<HTMLButtonElement>("[data-quickbooks-customer-sync]")!
    button().click()
    fixture.detectChanges()
    expect(
      row(root, 24).querySelector("[data-quickbooks-customer-pending]")!.textContent
    ).toContain("Synchronizing customer…")

    writes.next(Result.success({ ...synchronized, id: "7704", externalId: "QB-CUS-2401" }))
    writes.complete()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(
      row(root, 24).querySelector("[data-quickbooks-customer-success]")!.textContent
    ).toContain("Customer synchronized with QuickBooks.")

    // A refused synchronization keeps the record and prints its own mapped copy.
    button().click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(synchronize).toHaveBeenCalledTimes(2)
    expect(
      row(root, 24).querySelector("[data-quickbooks-customer-failure]")!.textContent
    ).toContain("You do not have permission to synchronize customers with QuickBooks.")
  })

  it("stays an ordinary screen: named actions, no external destination, no simulation wording", async () => {
    const fixture = compose({})
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    expect(root.querySelectorAll("a")).toHaveLength(0)
    expect(root.innerHTML).not.toMatch(/intuit\.com|oauth/i)
    expect(root.textContent).not.toMatch(/simulaci[oó]n|demo|mock|ficticio|falso/i)
    // The status is announced by text, never by color alone.
    expect(root.querySelectorAll("[data-quickbooks-customer-state]")).toHaveLength(3)
    for (const button of Array.from(root.querySelectorAll("button"))) {
      expect(button.textContent?.trim().length).toBeGreaterThan(0)
      expect(button.hasAttribute("aria-label")).toBe(false)
    }
  })
})
