import { PLATFORM_ID } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { firstValueFrom, Observable } from "rxjs"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { Result } from "@/app/shared/utils/result"
import { QUICKBOOKS_CUSTOMERS } from "../application/ports/quickbooks-customers.port"
import { ConnectQuickbooksUseCase } from "../application/use-cases/quickbooks-connection.use-cases"
import {
  ListQuickbooksCustomersUseCase,
  SynchronizeQuickbooksCustomerUseCase
} from "../application/use-cases/quickbooks-synchronization.use-cases"
import { QuickbooksError } from "../domain/errors/quickbooks.error"
import { SynchronizationSummary } from "../domain/models/quickbooks.models"
import { QUICKBOOKS_REPOSITORY } from "../domain/repositories/quickbooks.repository"
import { QuickbooksServerMutationError } from "./errors/quickbooks-server-mutation.error"
import { provideQuickbooksMemory } from "./quickbooks-memory.providers"
import { SYNCHRONIZED_AT } from "./source/quickbooks-memory.seed"

/** Behavior owned here: the customer directory projection and the explicit customer
 * synchronization of T3, including its refusals and its no-mutation guards. */

const compose = (platform: "browser" | "server" = "browser") => {
  TestBed.configureTestingModule({
    providers: [{ provide: PLATFORM_ID, useValue: platform }, provideQuickbooksMemory()]
  })
  return {
    repository: TestBed.inject(QUICKBOOKS_REPOSITORY),
    directory: TestBed.inject(QUICKBOOKS_CUSTOMERS),
    connect: TestBed.inject(ConnectQuickbooksUseCase),
    list: TestBed.inject(ListQuickbooksCustomersUseCase),
    synchronize: TestBed.inject(SynchronizeQuickbooksCustomerUseCase)
  }
}

const synchronize = (
  useCase: SynchronizeQuickbooksCustomerUseCase,
  customerId: number
): Promise<Result<SynchronizationSummary, QuickbooksError>> =>
  firstValueFrom(useCase.execute({ customerId }))

const storedRecords = async (repository: ReturnType<typeof compose>["repository"]) => {
  const result = await firstValueFrom(repository.getSynchronizations({ limit: 50 }))
  if (!result.success) throw result.error
  return result.data
}

describe("QuickBooks customer synchronization", () => {
  beforeEach(() => TestBed.resetTestingModule())
  afterEach(() => {
    TestBed.resetTestingModule()
  })

  it("lists every customer with the synchronization record the document holds", () => {
    const composed = compose()
    const rows = composed.list.execute()

    expect(rows.map(row => row.id)).toEqual([12, 18, 24])
    expect(rows[0]).toMatchObject({
      name: "Amelia Foster",
      email: "amelia.foster@example.com",
      document: "45872103",
      synchronizationId: "7701",
      synchronization: { status: "SINCRONIZADO", externalId: "QB-CUS-1201", attemptCount: 1 }
    })
    // The failing record keeps the supplied diagnostics instead of an inferred state.
    expect(rows[1].synchronization).toMatchObject({
      id: "7702",
      status: "ERROR",
      externalId: null,
      lastSynchronizedAt: null,
      lastErrorSummary: "QuickBooks rejected the customer email."
    })
    expect(rows[2]).toMatchObject({
      name: "Sofía Marín",
      email: null,
      synchronizationId: null,
      synchronization: null
    })

    // Reads hand out copies: a consumer edit never rewrites the document.
    rows[0].name = "tampered"
    rows[0].synchronization!.status = "tampered"
    expect(composed.list.execute()[0]).toMatchObject({
      name: "Amelia Foster",
      synchronization: { status: "SINCRONIZADO" }
    })
  })

  it("synchronizes on an explicit action and stores the record it returns", async () => {
    const composed = compose()
    const summary = await synchronize(composed.synchronize, 24)

    expect(summary.success).toBe(true)
    if (!summary.success) throw summary.error
    expect(summary.data).toEqual({
      id: "7704",
      localEntity: "CLIENTE",
      localId: "24",
      quickbooksEntity: "Customer",
      externalId: "QB-CUS-2401",
      status: "SINCRONIZADO",
      attemptCount: 1,
      lastSynchronizedAt: SYNCHRONIZED_AT,
      lastErrorSummary: null
    })

    // The directory and the synchronization listing read the same stored record.
    const rows = composed.list.execute()
    expect(rows[2]).toMatchObject({
      synchronizationId: "7704",
      synchronization: { status: "SINCRONIZADO", externalId: "QB-CUS-2401" }
    })
    expect((await storedRecords(composed.repository)).items).toContainEqual(summary.data)
    expect(await storedRecords(composed.repository)).toMatchObject({ total: 4 })

    // Confirmed copies: mutating the returned record changes nothing.
    summary.data.externalId = "tampered"
    expect(composed.list.execute()[2].synchronization).toMatchObject({ externalId: "QB-CUS-2401" })
  })

  it("re-synchronizes the existing record of a customer instead of adding another one", async () => {
    const composed = compose()
    const summary = await synchronize(composed.synchronize, 18)

    expect(summary.success).toBe(true)
    if (!summary.success) throw summary.error
    expect(summary.data).toMatchObject({
      id: "7702",
      localId: "18",
      externalId: "QB-CUS-1801",
      status: "SINCRONIZADO",
      attemptCount: 3,
      lastErrorSummary: null
    })
    expect(summary.data.lastSynchronizedAt).toEqual(SYNCHRONIZED_AT)

    const records = await storedRecords(composed.repository)
    expect(records.total).toBe(3)
    expect(records.items.filter(item => item.id === "7702")).toHaveLength(1)
  })

  it("refuses to synchronize a disconnected connection and changes no outcome or history", async () => {
    const composed = compose()
    const disconnected = await firstValueFrom(composed.repository.disconnect())
    expect(disconnected.success).toBe(true)

    const rowsBefore = composed.list.execute()
    const recordsBefore = await storedRecords(composed.repository)
    const eventsBefore = await firstValueFrom(composed.repository.getEvents({ limit: 50 }))
    const statusBefore = await firstValueFrom(composed.repository.getStatus())

    // Customer 18 already carries a failure: a leaked write would advance its attempts.
    const refused = await synchronize(composed.synchronize, 18)
    expect(refused.success).toBe(false)
    if (refused.success) throw new Error("synchronized without a connection")
    expect(refused.error).toBeInstanceOf(QuickbooksError)
    expect(refused.error.code).toBe("UNCONFIGURED")

    expect(composed.list.execute()).toEqual(rowsBefore)
    expect(await storedRecords(composed.repository)).toEqual(recordsBefore)
    expect(await firstValueFrom(composed.repository.getEvents({ limit: 50 }))).toEqual(eventsBefore)
    expect(await firstValueFrom(composed.repository.getStatus())).toEqual(statusBefore)
  })

  it("dispatches again only after the connection is explicitly restored", async () => {
    const composed = compose()
    await firstValueFrom(composed.repository.disconnect())
    expect((await synchronize(composed.synchronize, 24)).success).toBe(false)

    const reconnected = await firstValueFrom(composed.connect.execute())
    expect(reconnected.success).toBe(true)
    const summary = await synchronize(composed.synchronize, 24)
    expect(summary.success).toBe(true)
    expect(composed.list.execute()[2]).toMatchObject({
      synchronizationId: "7704",
      synchronization: { status: "SINCRONIZADO", externalId: "QB-CUS-2401" }
    })
  })

  it("refuses a malformed or unknown customer without touching the document", async () => {
    const composed = compose()
    const before = composed.list.execute()

    const invalid = await synchronize(composed.synchronize, 0)
    expect(invalid).toMatchObject({ success: false, error: { code: "VALIDATION" } })
    const absent = await synchronize(composed.synchronize, 999)
    expect(absent).toMatchObject({ success: false, error: { code: "NOT_FOUND" } })

    expect(composed.list.execute()).toEqual(before)
    expect(await storedRecords(composed.repository)).toMatchObject({ total: 3 })
  })

  it("refuses to synchronize while rendering on the server", async () => {
    const composed = compose("server")
    const before = composed.list.execute()

    const refused = await synchronize(composed.synchronize, 24)
    expect(refused.success).toBe(false)
    if (refused.success) throw new Error("synchronized during server rendering")
    expect(refused.error).toBeInstanceOf(QuickbooksServerMutationError)
    expect(refused.error.code).toBe("UNCONFIGURED")

    expect(composed.list.execute()).toEqual(before)
    expect(await storedRecords(composed.repository)).toMatchObject({ total: 3 })
  })
})
