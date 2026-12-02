import { Component, signal } from "@angular/core"
import { ComponentFixture, TestBed } from "@angular/core/testing"
import { of, Subject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { SESSION_LANGUAGE_SOURCE, SessionLanguageReader } from "@/app/core/i18n/locale-scope"
import { Result } from "@/app/shared/utils/result"
import {
  ListQuickbooksEventsUseCase,
  ListQuickbooksSynchronizationsUseCase,
  RetryQuickbooksSynchronizationUseCase
} from "../../../application/use-cases/quickbooks-history.use-cases"
import { QuickbooksError } from "../../../domain/errors/quickbooks.error"
import { SynchronizationSummary } from "../../../domain/models/quickbooks.models"
import { provideQuickbooksMemory } from "../../../infrastructure/quickbooks-memory.providers"
import {
  createQuickbooksMemoryState,
  RETRIED_AT
} from "../../../infrastructure/source/quickbooks-memory.seed"
import { QuickbooksHistoryPanel } from "./quickbooks-history"

/** T6 / S3 «ver historial con errores y reintento explícito»: the paged synchronization and event
 * history, the explicit retry of one failed synchronization and an explicit read retry that only
 * reads. Nothing here pages, retries or writes by itself. */

const seeds = createQuickbooksMemoryState()
const allSynchronizations = seeds.synchronizations
const allEvents = seeds.events
const failedSync = seeds.synchronizations[1]

type SyncPage = { offset?: number; limit?: number }

const syncPage = (query: SyncPage = {}) => {
  const offset = query.offset ?? 0
  const limit = query.limit ?? 2
  return Result.success({
    items: allSynchronizations.slice(offset, offset + limit),
    total: allSynchronizations.length,
    offset,
    limit
  })
}

const eventPage = (query: SyncPage = {}) => {
  const offset = query.offset ?? 0
  const limit = query.limit ?? 2
  return Result.success({
    items: allEvents.slice(offset, offset + limit),
    total: allEvents.length,
    offset,
    limit
  })
}

const mounted = (fixture: ComponentFixture<unknown>): HTMLElement =>
  fixture.nativeElement as HTMLElement

const text = (element: HTMLElement, selector: string): string | undefined =>
  element.querySelector(selector)?.textContent?.trim()

const syncRow = (root: HTMLElement, id: string): HTMLElement => {
  const element = root.querySelector<HTMLElement>(`[data-quickbooks-history-sync="${id}"]`)
  if (!element) throw new Error(`Missing synchronization row ${id}`)
  return element
}

interface Options {
  synchronizations?: (query: SyncPage) => unknown
  events?: (query: SyncPage) => unknown
  retry?: () => unknown
  /** Verified session language; without it the panel renders the Spanish source, as authored. */
  locale?: SessionLanguageReader
}

const compose = (options: Options = {}) => {
  const listSynchronizations = vi.fn(
    options.synchronizations ?? ((query: SyncPage) => of(syncPage(query)))
  )
  const listEvents = vi.fn(options.events ?? ((query: SyncPage) => of(eventPage(query))))
  const retrySynchronization = vi.fn(
    options.retry ?? (() => of(Result.failure(new QuickbooksError("UNEXPECTED"))))
  )
  TestBed.configureTestingModule({
    imports: [QuickbooksHistoryPanel],
    providers: [
      {
        provide: ListQuickbooksSynchronizationsUseCase,
        useValue: { execute: listSynchronizations }
      },
      { provide: ListQuickbooksEventsUseCase, useValue: { execute: listEvents } },
      {
        provide: RetryQuickbooksSynchronizationUseCase,
        useValue: { execute: retrySynchronization }
      },
      ...(options.locale ? [{ provide: SESSION_LANGUAGE_SOURCE, useValue: options.locale }] : [])
    ]
  })
  const fixture = TestBed.createComponent(QuickbooksHistoryPanel)
  return { fixture, listSynchronizations, listEvents, retrySynchronization }
}

describe("QuickBooks history panel", () => {
  beforeEach(() => vi.restoreAllMocks())
  afterEach(() => TestBed.resetTestingModule())

  it("reads one page of each contract on entry and never retries or writes by itself", async () => {
    const { fixture, listSynchronizations, listEvents, retrySynchronization } = compose()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    expect(listSynchronizations).toHaveBeenCalledTimes(1)
    expect(listSynchronizations).toHaveBeenCalledWith({ offset: 0, limit: 2 })
    expect(listEvents).toHaveBeenCalledTimes(1)
    expect(listEvents).toHaveBeenCalledWith({ offset: 0, limit: 2 })
    expect(retrySynchronization).not.toHaveBeenCalled()

    // The supplied synchronization page and its own projection.
    expect(root.querySelectorAll("[data-quickbooks-history-sync]")).toHaveLength(2)
    expect(text(syncRow(root, "7702"), "[data-quickbooks-history-state]")).toBe("Con error")
    expect(text(syncRow(root, "7702"), "[data-quickbooks-history-attempts]")).toContain("2")
    expect(text(syncRow(root, "7702"), "[data-quickbooks-history-sync-error]")).toBe(
      failedSync.lastErrorSummary
    )
    expect(text(syncRow(root, "7702"), "[data-quickbooks-history-synchronized]")).toContain(
      "Sin sincronización registrada"
    )
    expect(text(root, "[data-quickbooks-history-range]")).toBe("Mostrando 1–2 de 3")

    // The supplied event page keeps its distinct request/result contract.
    expect(root.querySelectorAll("[data-quickbooks-event]")).toHaveLength(2)
    const event = root.querySelector<HTMLElement>('[data-quickbooks-event="8802"]')!
    expect(text(event, "[data-quickbooks-event-result]")).toBe("ERROR")
    expect(text(event, "[data-quickbooks-event-request]")).toContain("POST")
    expect(text(event, "[data-quickbooks-event-request]")).toContain("/customers")
    expect(text(event, "[data-quickbooks-event-request]")).toContain("400")
    expect(text(event, "[data-quickbooks-event-occurred]")).toBe(
      allEvents[1].occurredAt.toISOString()
    )
    expect(text(event, "[data-quickbooks-event-error]")).toBe(allEvents[1].errorSummary)

    // Nothing is confirmed or pending before the user acts.
    expect(root.querySelector("[data-quickbooks-history-confirmed]")).toBeNull()
    expect(root.querySelector("[data-quickbooks-history-pending]")).toBeNull()
  })

  it("pages both lists only on explicit action, adopting the returned effective size", async () => {
    const { fixture, listSynchronizations, listEvents, retrySynchronization } = compose()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    // Page one is the first page: going back is not offered.
    const previous = () => root.querySelector<HTMLButtonElement>("[data-quickbooks-history-prev]")!
    expect(previous().disabled).toBe(true)

    root.querySelector<HTMLButtonElement>("[data-quickbooks-history-next]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(listSynchronizations).toHaveBeenCalledTimes(2)
    expect(listSynchronizations).toHaveBeenLastCalledWith({ offset: 2, limit: 2 })
    expect(root.querySelectorAll("[data-quickbooks-history-sync]")).toHaveLength(1)
    expect(text(syncRow(root, "7703"), "[data-quickbooks-history-state]")).toBe("Sincronizado")
    expect(text(root, "[data-quickbooks-history-range]")).toBe("Mostrando 3–3 de 3")
    root.querySelector<HTMLButtonElement>("[data-quickbooks-history-next]")!.click()
    fixture.detectChanges()
    expect(listSynchronizations).toHaveBeenCalledTimes(2)

    previous().click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(listSynchronizations).toHaveBeenLastCalledWith({ offset: 0, limit: 2 })
    expect(root.querySelectorAll("[data-quickbooks-history-sync]")).toHaveLength(2)

    // The event list pages on its own action and keeps its own metadata.
    root.querySelector<HTMLButtonElement>("[data-quickbooks-events-next]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(listEvents).toHaveBeenCalledTimes(2)
    expect(listEvents).toHaveBeenLastCalledWith({ offset: 2, limit: 2 })
    expect(root.querySelectorAll("[data-quickbooks-event]")).toHaveLength(2)
    expect(text(root, "[data-quickbooks-events-range]")).toBe("Mostrando 3–4 de 4")

    // Paging never writes: no synchronization was retried by a read.
    expect(retrySynchronization).not.toHaveBeenCalled()
  })

  it("retries one failed record on explicit action and refuses a duplicate while pending", async () => {
    const writes = new Subject<Result<SynchronizationSummary, QuickbooksError>>()
    const retry = vi.fn(() => writes)
    const { fixture, listSynchronizations, listEvents, retrySynchronization } = compose({
      retry
    })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    // Only the failed record offers the action; a synchronized one does not.
    expect(syncRow(root, "7701").querySelector("[data-quickbooks-history-retry]")).toBeNull()
    const button = syncRow(root, "7702").querySelector<HTMLButtonElement>(
      "[data-quickbooks-history-retry]"
    )!
    button.click()
    fixture.detectChanges()
    expect(retrySynchronization).toHaveBeenCalledTimes(1)
    expect(retrySynchronization).toHaveBeenCalledWith({ synchronizationId: "7702" })
    expect(button.disabled).toBe(true)
    expect(text(syncRow(root, "7702"), "[data-quickbooks-history-pending]")).toContain(
      "Reintentando la sincronización"
    )

    // A second activation while pending never dispatches again.
    button.click()
    button.dispatchEvent(new Event("click"))
    fixture.detectChanges()
    expect(retrySynchronization).toHaveBeenCalledTimes(1)

    writes.next(Result.success({ ...failedSync, status: "SINCRONIZADO", attemptCount: 3 }))
    writes.complete()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    // Both pages are read again from the source instead of being patched locally.
    expect(listSynchronizations).toHaveBeenCalledTimes(2)
    expect(listEvents).toHaveBeenCalledTimes(2)
    expect(listSynchronizations).toHaveBeenLastCalledWith({ offset: 0, limit: 2 })
    expect(listEvents).toHaveBeenLastCalledWith({ offset: 0, limit: 2 })
    expect(root.querySelector("[data-quickbooks-history-pending]")).toBeNull()
    expect(
      syncRow(root, "7702").querySelector("[data-quickbooks-history-confirmed]")?.textContent
    ).toContain("Sincronización resuelta")
  })

  it("keeps the verified rows and an alert when the retry is refused", async () => {
    const { fixture } = compose({
      retry: () => of(Result.failure(new QuickbooksError("INTEGRATION_REJECTED")))
    })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    syncRow(root, "7702")
      .querySelector<HTMLButtonElement>("[data-quickbooks-history-retry]")!
      .click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    const alert = syncRow(root, "7702").querySelector("[data-quickbooks-history-failure]")
    expect(alert).not.toBeNull()
    expect(alert!.getAttribute("role")).toBe("alert")
    expect(alert!.textContent).toContain("ya está resuelta")
    expect(root.querySelectorAll("[data-quickbooks-history-sync]")).toHaveLength(2)
    expect(root.querySelector("[data-quickbooks-history-confirmed]")).toBeNull()
    // Nothing retries by itself; the record stays available for an explicit attempt.
    await fixture.whenStable()
    expect(
      syncRow(root, "7702").querySelector<HTMLButtonElement>("[data-quickbooks-history-retry]")!
        .disabled
    ).toBe(false)
  })

  it("keeps verified rows on a failed page read and re-reads only on the explicit retry", async () => {
    const { fixture, listSynchronizations, listEvents, retrySynchronization } = compose({
      synchronizations: () => of(Result.failure(new QuickbooksError("NETWORK")))
    })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    // A first read that failed has no verified data: the failure is visible and retryable.
    const alert = root.querySelector("[data-quickbooks-history-error]")
    expect(alert).not.toBeNull()
    expect(alert!.getAttribute("role")).toBe("alert")
    expect(alert!.textContent).toContain("No se pudo contactar")
    expect(root.querySelector("[data-quickbooks-history-empty]")).toBeNull()
    expect(listSynchronizations).toHaveBeenCalledTimes(1)
    // The event list is a separate contract and its own read settled.
    expect(root.querySelectorAll("[data-quickbooks-event]")).toHaveLength(2)
    expect(listEvents).toHaveBeenCalledTimes(1)

    root.querySelector<HTMLButtonElement>("[data-quickbooks-history-read-retry]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(listSynchronizations).toHaveBeenCalledTimes(2)
    // An explicit read retry is a read: no synchronization is retried and nothing else is read.
    expect(retrySynchronization).not.toHaveBeenCalled()
    expect(listEvents).toHaveBeenCalledTimes(1)
  })

  it("keeps the verified page visible when a later page read fails", async () => {
    const { fixture, listSynchronizations } = compose({
      synchronizations: (query: SyncPage) =>
        (query.offset ?? 0) === 0
          ? of(syncPage(query))
          : of(Result.failure(new QuickbooksError("NETWORK")))
    })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    root.querySelector<HTMLButtonElement>("[data-quickbooks-history-next]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    expect(listSynchronizations).toHaveBeenCalledTimes(2)
    // The verified rows survive the failed paging read, with a retryable notice.
    expect(root.querySelectorAll("[data-quickbooks-history-sync]")).toHaveLength(2)
    expect(text(syncRow(root, "7701"), "[data-quickbooks-history-state]")).toBe("Sincronizado")
    expect(root.querySelector("[data-quickbooks-history-error]")).not.toBeNull()
  })

  it("retries against the real composition and stores exactly one more attempt and event", async () => {
    TestBed.configureTestingModule({
      imports: [QuickbooksHistoryPanel],
      providers: [provideQuickbooksMemory()]
    })
    const fixture = TestBed.createComponent(QuickbooksHistoryPanel)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    syncRow(root, "7702")
      .querySelector<HTMLButtonElement>("[data-quickbooks-history-retry]")!
      .click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    expect(text(syncRow(root, "7702"), "[data-quickbooks-history-state]")).toBe("Sincronizado")
    expect(text(syncRow(root, "7702"), "[data-quickbooks-history-attempts]")).toContain("3")
    expect(text(syncRow(root, "7702"), "[data-quickbooks-history-synchronized]")).toContain(
      RETRIED_AT.toISOString()
    )
    expect(syncRow(root, "7702").querySelector("[data-quickbooks-history-retry]")).toBeNull()
    expect(text(root, "[data-quickbooks-events-range]")).toBe("Mostrando 1–2 de 5")
  })

  // S1/T8: the panel inherits the locale of the `/admin` scope it is rendered in.
  it("renders the history copy and both ranges of an English session", async () => {
    const language = signal<AppLocale | null>("en")
    const { fixture } = compose({ locale: () => language() })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    expect(root.textContent).toContain("Synchronizations")
    expect(root.textContent).toContain("Record of the company synchronizations with QuickBooks.")
    expect(text(syncRow(root, "7702"), "[data-quickbooks-history-state]")).toBe("With error")
    expect(text(syncRow(root, "7701"), "[data-quickbooks-history-state]")).toBe("Synchronized")
    expect(text(syncRow(root, "7702"), "[data-quickbooks-history-synchronized]")).toContain(
      "No synchronization recorded"
    )
    expect(text(syncRow(root, "7702"), "[data-quickbooks-history-attempts]")).toContain("Attempt 2")
    // Supplied ids, entities and the stored error stay literal.
    expect(text(syncRow(root, "7702"), "[data-quickbooks-history-sync-error]")).toBe(
      failedSync.lastErrorSummary
    )
    expect(text(root, "[data-quickbooks-history-range]")).toBe("Showing 1–2 of 3")
    expect(text(root, "[data-quickbooks-history-prev]")).toBe("Previous")
    expect(text(root, "[data-quickbooks-history-next]")).toBe("Next")
    expect(text(root, "[data-quickbooks-events-range]")).toBe("Showing 1–2 of 4")
    expect(root.textContent).toContain("Events")

    language.set("es")
    fixture.detectChanges()
    expect(text(root, "[data-quickbooks-history-range]")).toBe("Mostrando 1–2 de 3")
    expect(text(root, "[data-quickbooks-history-prev]")).toBe("Anterior")
  })

  it("resolves the read and retry failures in English", async () => {
    let attempt = 0
    const { fixture } = compose({
      // The first page read is denied, so the panel has no verified rows and offers only the read
      // retry; the explicit retry re-reads and the verified page then exposes the record retry.
      synchronizations: (query: SyncPage) => {
        attempt += 1
        return attempt === 1
          ? of(Result.failure(new QuickbooksError("FORBIDDEN")))
          : of(syncPage(query))
      },
      retry: () => of(Result.failure(new QuickbooksError("INTEGRATION_REJECTED"))),
      locale: () => "en"
    })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    const alert = root.querySelector("[data-quickbooks-history-error]")
    expect(alert!.textContent).toContain(
      "You do not have permission to view the QuickBooks history."
    )
    expect(text(root, "[data-quickbooks-history-read-retry]")).toBe("Retry")
    expect(root.querySelector("[data-quickbooks-history-sync]")).toBeNull()

    root.querySelector<HTMLButtonElement>("[data-quickbooks-history-read-retry]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(root.querySelector("[data-quickbooks-history-error]")).toBeNull()

    // The retry of a failed record is a separate contract with its own mapped copy.
    syncRow(root, "7702")
      .querySelector<HTMLButtonElement>("[data-quickbooks-history-retry]")!
      .click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(
      syncRow(root, "7702").querySelector("[data-quickbooks-history-failure]")!.textContent
    ).toContain("The synchronization is already resolved in QuickBooks.")
  })

  it("stays an ordinary screen: named actions, no external destination, no simulation wording", async () => {
    const { fixture } = compose()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    expect(root.querySelectorAll("a")).toHaveLength(0)
    expect(root.innerHTML).not.toMatch(/intuit\.com|oauth/i)
    expect(root.textContent).not.toMatch(/simulaci[oó]n|demo|mock|ficticio|falso/i)
    for (const button of Array.from(root.querySelectorAll("button"))) {
      expect(button.textContent?.trim().length).toBeGreaterThan(0)
      expect(button.hasAttribute("aria-label")).toBe(false)
    }
    // The supplied state is announced by text, never by color alone.
    expect(root.querySelectorAll("[data-quickbooks-history-state]")).toHaveLength(2)
    expect(root.querySelectorAll("[data-quickbooks-event-result]")).toHaveLength(2)
  })
})

/** Host-level check: the panel reports a confirmed retry once, so the page can refresh siblings. */
@Component({
  imports: [QuickbooksHistoryPanel],
  template: `<app-quickbooks-history (synchronizationRetried)="retries.set(retries() + 1)" />`
})
class HistoryHost {
  readonly retries = signal(0)
}

describe("QuickBooks history panel confirmation output", () => {
  afterEach(() => TestBed.resetTestingModule())

  it("announces a confirmed retry exactly once", async () => {
    TestBed.configureTestingModule({
      imports: [HistoryHost],
      providers: [
        {
          provide: ListQuickbooksSynchronizationsUseCase,
          useValue: { execute: (query: SyncPage) => of(syncPage(query)) }
        },
        {
          provide: ListQuickbooksEventsUseCase,
          useValue: { execute: (query: SyncPage) => of(eventPage(query)) }
        },
        {
          provide: RetryQuickbooksSynchronizationUseCase,
          useValue: {
            execute: () =>
              of(Result.success<SynchronizationSummary>({ ...failedSync, status: "SINCRONIZADO" }))
          }
        }
      ]
    })
    const fixture = TestBed.createComponent(HistoryHost)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    expect(fixture.componentInstance.retries()).toBe(0)
    syncRow(root, "7702")
      .querySelector<HTMLButtonElement>("[data-quickbooks-history-retry]")!
      .click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(fixture.componentInstance.retries()).toBe(1)
  })
})
