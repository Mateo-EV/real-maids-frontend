import { PLATFORM_ID } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { firstValueFrom, Observable } from "rxjs"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { Result } from "@/app/shared/utils/result"
import { ConnectQuickbooksUseCase } from "../application/use-cases/quickbooks-connection.use-cases"
import { QuickbooksError } from "../domain/errors/quickbooks.error"
import { IntegrationEventSummary, SynchronizationSummary } from "../domain/models/quickbooks.models"
import { QUICKBOOKS_REPOSITORY } from "../domain/repositories/quickbooks.repository"
import { QuickbooksServerMutationError } from "./errors/quickbooks-server-mutation.error"
import { provideQuickbooksMemory } from "./quickbooks-memory.providers"
import { QuickbooksMemorySource } from "./source/quickbooks-memory.source"
import { RETRIED_AT } from "./source/quickbooks-memory.seed"

/** Behavior owned here: the paged synchronization and event history of the memory document and
 * the explicit retry of one eligible failed record (T6), its typed refusals before any effect and
 * the guarantee that a retry advances exactly one record, one attempt and one event. Paging,
 * re-reading and retrying never touch invoices or payments, so the T4/T5 boundaries stay intact. */

const compose = (platform: "browser" | "server" = "browser") => {
  TestBed.configureTestingModule({
    providers: [{ provide: PLATFORM_ID, useValue: platform }, provideQuickbooksMemory()]
  })
  return {
    repository: TestBed.inject(QUICKBOOKS_REPOSITORY),
    source: TestBed.inject(QuickbooksMemorySource),
    connect: TestBed.inject(ConnectQuickbooksUseCase)
  }
}

const unwrap = async <T>(operation: Observable<Result<T, QuickbooksError>>): Promise<T> => {
  const result = await firstValueFrom(operation)
  if (!result.success) throw result.error
  return result.data
}

const retry = (
  composed: ReturnType<typeof compose>,
  synchronizationId: string
): Promise<Result<SynchronizationSummary, QuickbooksError>> =>
  firstValueFrom(composed.repository.retrySynchronization({ synchronizationId }))

/** Every observable surface of the document, including the customer projection T3 owns. */
const snapshot = async (composed: ReturnType<typeof compose>) => ({
  status: await unwrap(composed.repository.getStatus()),
  customers: composed.source.readCustomers(),
  orders: composed.source.readOrders(),
  synchronizations: await unwrap(composed.repository.getSynchronizations({ limit: 50 })),
  events: await unwrap(composed.repository.getEvents({ limit: 50 })),
  invoiced: await unwrap(composed.repository.getOrderInvoice({ orderId: 499 })),
  notInvoiced: await firstValueFrom(composed.repository.getOrderInvoice({ orderId: 501 }))
})

describe("QuickBooks synchronization and event history", () => {
  beforeEach(() => TestBed.resetTestingModule())
  afterEach(() => TestBed.resetTestingModule())

  it("pages the synchronization history exactly as the document holds it", async () => {
    const composed = compose()

    const first = await unwrap(composed.repository.getSynchronizations({ offset: 0, limit: 2 }))
    expect(first).toMatchObject({ total: 3, offset: 0, limit: 2 })
    expect(first.items.map(item => item.id)).toEqual(["7701", "7702"])

    const second = await unwrap(composed.repository.getSynchronizations({ offset: 2, limit: 2 }))
    expect(second).toMatchObject({ total: 3, offset: 2, limit: 2 })
    expect(second.items.map(item => item.id)).toEqual(["7703"])

    // Malformed paging falls back to the document's defaults instead of slicing at random.
    expect(await unwrap(composed.repository.getSynchronizations({ offset: -3, limit: 0 }))).toEqual(
      expect.objectContaining({ offset: 0, limit: 20, total: 3 })
    )

    // A synchronization row keeps its own contract: attempts, state and diagnostics.
    const record = first.items[1]
    expect(record).toMatchObject({
      id: "7702",
      localEntity: "CLIENTE",
      localId: "18",
      externalId: null,
      status: "ERROR",
      attemptCount: 2,
      lastErrorSummary: "QuickBooks rejected the customer email."
    })
    expect(record).not.toHaveProperty("httpStatus")
    expect(record).not.toHaveProperty("occurredAt")

    record.status = "tampered"
    expect(
      (await unwrap(composed.repository.getSynchronizations({ limit: 2 }))).items[1].status
    ).toBe("ERROR")
  })

  it("pages the event history exactly as the document holds it", async () => {
    const composed = compose()

    const first = await unwrap(composed.repository.getEvents({ offset: 0, limit: 3 }))
    expect(first).toMatchObject({ total: 4, offset: 0, limit: 3 })
    expect(first.items.map(item => item.id)).toEqual(["8801", "8802", "8803"])
    expect(
      (await unwrap(composed.repository.getEvents({ offset: 3, limit: 3 }))).items.map(
        item => item.id
      )
    ).toEqual(["8804"])

    // An event row keeps its own contract: request, result and sanitized diagnostics.
    const event = first.items[1]
    expect(event).toMatchObject({
      id: "8802",
      eventType: "SYNC",
      entity: "CLIENTE",
      localId: "18",
      externalId: null,
      httpMethod: "POST",
      endpoint: "/customers",
      httpStatus: 400,
      requestId: "req-8802",
      result: "ERROR",
      errorSummary: "QuickBooks rejected the customer email."
    })
    expect(event.occurredAt).toBeInstanceOf(Date)
    expect(event).not.toHaveProperty("attemptCount")
    expect(event).not.toHaveProperty("status")

    event.result = "tampered"
    expect((await unwrap(composed.repository.getEvents({ limit: 1 }))).items[0].result).toBe(
      "EXITOSO"
    )
  })

  it("advances the failed record it was asked to retry and records one event", async () => {
    const composed = compose()
    const before = await snapshot(composed)
    const failed = before.synchronizations.items.find(item => item.id === "7702")

    const confirmed = await retry(composed, "7702")
    expect(confirmed.success).toBe(true)
    if (!confirmed.success) throw confirmed.error

    // The same record is advanced: no second record, no new identifier, one more attempt.
    expect(confirmed.data).toMatchObject({
      id: "7702",
      localEntity: "CLIENTE",
      localId: "18",
      externalId: "QB-CUS-1801",
      status: "SINCRONIZADO",
      attemptCount: (failed?.attemptCount ?? 0) + 1,
      lastErrorSummary: null
    })
    expect(confirmed.data.lastSynchronizedAt).toEqual(RETRIED_AT)

    const synchronizations = await unwrap(composed.repository.getSynchronizations({ limit: 50 }))
    expect(synchronizations.total).toBe(3)
    const advanced = synchronizations.items.find(item => item.id === "7702")
    expect(advanced).toEqual(confirmed.data)
    // The records that were not retried keep their supplied attempt count and state.
    expect(synchronizations.items.find(item => item.id === "7701")).toEqual(
      before.synchronizations.items.find(item => item.id === "7701")
    )
    expect(synchronizations.items.find(item => item.id === "7703")).toEqual(
      before.synchronizations.items.find(item => item.id === "7703")
    )

    // Exactly one event was appended for that record, with the retried reference.
    const events = await unwrap(composed.repository.getEvents({ limit: 50 }))
    expect(events.total).toBe(before.events.total + 1)
    expect(events.items.slice(0, before.events.total)).toEqual(before.events.items)
    const appended = events.items[events.items.length - 1]
    expect(appended).toMatchObject({
      eventType: "SYNC",
      entity: "CLIENTE",
      localId: "18",
      externalId: "QB-CUS-1801",
      httpMethod: "POST",
      endpoint: "/customers",
      httpStatus: 200,
      result: "EXITOSO",
      errorSummary: null
    })
    expect(appended.occurredAt).toEqual(RETRIED_AT)

    // The customer projection T3 reads shows the stored record, not a copy of its own.
    expect(composed.source.readCustomers().find(row => row.id === 18)).toMatchObject({
      synchronizationId: "7702",
      synchronization: { status: "SINCRONIZADO", attemptCount: 3 }
    })
    // Nothing about invoicing or payments changed: a retry is not a billing action.
    expect((await snapshot(composed)).invoiced).toEqual(before.invoiced)
    expect((await snapshot(composed)).notInvoiced).toEqual(before.notInvoiced)
    expect((await snapshot(composed)).orders).toEqual(before.orders)
  })

  it("refuses a second retry of the same record without adding an attempt or an event", async () => {
    const composed = compose()
    const first = await retry(composed, "7702")
    expect(first.success).toBe(true)
    const afterFirst = await snapshot(composed)

    const second = await retry(composed, "7702")
    expect(second.success).toBe(false)
    if (second.success) throw new Error("retried an already synchronized record")
    expect(second.error.code).toBe("INTEGRATION_REJECTED")

    const repeated = await retry(composed, "7702")
    expect(repeated.success).toBe(false)
    expect(await snapshot(composed)).toEqual(afterFirst)
    expect(afterFirst.events.total).toBe(5)
    expect(afterFirst.synchronizations.items.find(item => item.id === "7702")?.attemptCount).toBe(3)
  })

  it("refuses resolved, unknown and malformed records without touching the document", async () => {
    const composed = compose()
    const before = await snapshot(composed)

    expect(await retry(composed, "7701")).toMatchObject({
      success: false,
      error: { code: "INTEGRATION_REJECTED" }
    })
    expect(await retry(composed, "7703")).toMatchObject({
      success: false,
      error: { code: "INTEGRATION_REJECTED" }
    })
    expect(await retry(composed, "9999")).toMatchObject({
      success: false,
      error: { code: "NOT_FOUND" }
    })
    for (const malformed of ["", "abc", "0", "-1", "12.5", " 7702"]) {
      expect(await retry(composed, malformed)).toMatchObject({
        success: false,
        error: { code: "VALIDATION" }
      })
    }

    expect(await snapshot(composed)).toEqual(before)
  })

  it("refuses a disconnected connection and retries after an explicit reconnect", async () => {
    const composed = compose()
    expect((await firstValueFrom(composed.repository.disconnect())).success).toBe(true)
    const before = await snapshot(composed)

    const refused = await retry(composed, "7702")
    expect(refused.success).toBe(false)
    if (refused.success) throw new Error("retried without a connection")
    expect(refused.error.code).toBe("UNCONFIGURED")
    expect(await snapshot(composed)).toEqual(before)

    expect((await firstValueFrom(composed.connect.execute())).success).toBe(true)
    const confirmed = await retry(composed, "7702")
    expect(confirmed.success).toBe(true)
    if (!confirmed.success) throw confirmed.error
    expect(confirmed.data).toMatchObject({ status: "SINCRONIZADO", attemptCount: 3 })
  })

  it("refuses to retry while rendering on the server", async () => {
    const composed = compose("server")
    const before = await snapshot(composed)

    const refused = await retry(composed, "7702")
    expect(refused.success).toBe(false)
    if (refused.success) throw new Error("retried during server rendering")
    expect(refused.error).toBeInstanceOf(QuickbooksServerMutationError)
    expect(refused.error.code).toBe("UNCONFIGURED")
    expect(await snapshot(composed)).toEqual(before)
  })

  it("reads and pages the whole history without writing anything", async () => {
    const composed = compose()
    const before = await snapshot(composed)

    for (let offset = 0; offset < before.synchronizations.total; offset += 2) {
      await unwrap(composed.repository.getSynchronizations({ offset, limit: 2 }))
    }
    for (let offset = 0; offset < before.events.total; offset += 2) {
      await unwrap(composed.repository.getEvents({ offset, limit: 2 }))
    }
    await unwrap(composed.repository.getSynchronizations({ status: "ERROR" }))
    await unwrap(composed.repository.getEvents({ result: "ERROR" }))

    // Reading — including reading the same pages again — is never a write.
    expect(await snapshot(composed)).toEqual(before)
    const events: IntegrationEventSummary[] = before.events.items
    expect(events).toHaveLength(4)
  })
})
