/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { PLATFORM_ID } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { firstValueFrom, Observable } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Result } from "@/app/shared/utils/result"
import { QUICKBOOKS_CONNECTION } from "../application/ports/quickbooks-connection.port"
import { QUICKBOOKS_CUSTOMERS } from "../application/ports/quickbooks-customers.port"
import { QUICKBOOKS_ORDERS } from "../application/ports/quickbooks-orders.port"
import {
  ConnectQuickbooksUseCase,
  DisconnectQuickbooksUseCase,
  GetQuickbooksStatusUseCase
} from "../application/use-cases/quickbooks-connection.use-cases"
import { QuickbooksError } from "../domain/errors/quickbooks.error"
import { QuickbooksStatus } from "../domain/models/quickbooks.models"
import { QUICKBOOKS_REPOSITORY } from "../domain/repositories/quickbooks.repository"
import { QuickbooksPendingActionError } from "./errors/quickbooks-pending-action.error"
import { QuickbooksServerMutationError } from "./errors/quickbooks-server-mutation.error"
import { provideQuickbooksMemory } from "./quickbooks-memory.providers"
import { QuickbooksRepositoryImpl } from "./repositories/quickbooks.repository-impl"
import { QuickbooksMemorySource } from "./source/quickbooks-memory.source"

/** Behavior owned here: the token/adapter contract, per-document isolation and the
 * server-platform no-mutation guarantee of the in-memory QuickBooks composition. */

const HTTP_IMPORT = /@angular\/common\/http|\bfetch\(|intuit|quickbooks\.api/i

const authoredFiles = (directory: string): string[] =>
  readdirSync(directory, { recursive: true, encoding: "utf8" })
    .filter(name => name.endsWith(".ts") && !name.endsWith(".spec.ts"))
    .map(name => join(directory, name))

const compose = (platform: "browser" | "server" = "browser") => {
  TestBed.configureTestingModule({
    providers: [{ provide: PLATFORM_ID, useValue: platform }, provideQuickbooksMemory()]
  })
  return {
    repository: TestBed.inject(QUICKBOOKS_REPOSITORY),
    connection: TestBed.inject(QUICKBOOKS_CONNECTION),
    source: TestBed.inject(QuickbooksMemorySource),
    implementation: TestBed.inject(QuickbooksRepositoryImpl),
    status: TestBed.inject(GetQuickbooksStatusUseCase),
    connect: TestBed.inject(ConnectQuickbooksUseCase),
    disconnect: TestBed.inject(DisconnectQuickbooksUseCase)
  }
}

const unwrap = async <T>(operation: Observable<Result<T, QuickbooksError>>): Promise<T> => {
  const result = await firstValueFrom(operation)
  if (!result.success) throw result.error
  return result.data
}

const status = (useCase: GetQuickbooksStatusUseCase) => unwrap<QuickbooksStatus>(useCase.execute())

describe("QuickBooks in-memory composition", () => {
  beforeEach(() => {
    TestBed.resetTestingModule()
  })

  afterEach(() => {
    TestBed.resetTestingModule()
    vi.restoreAllMocks()
  })

  it("aliases the domain token to the feature implementation over one source instance", async () => {
    const composed = compose()

    expect(composed.repository).toBe(composed.implementation)
    expect(composed.connection).toBe(composed.source)
    expect(composed.repository).not.toBe(composed.source)
    expect(TestBed.inject(QuickbooksMemorySource)).toBe(composed.source)

    // No transport, fetch or Intuit client is reachable from this feature's authored code.
    const files = [
      ...authoredFiles("src/app/features/quickbooks/infrastructure"),
      ...authoredFiles("src/app/features/quickbooks/application")
    ]
    expect(files.length).toBeGreaterThan(5)
    for (const file of files) expect(readFileSync(file, "utf8")).not.toMatch(HTTP_IMPORT)
    expect((await status(composed.status)).isConnected).toBe(true)
    expect(await unwrap(composed.repository.getEvents({ limit: 1 }))).toMatchObject({ total: 4 })
  })

  it("stays out of the application root until a feature scope installs it", () => {
    TestBed.configureTestingModule({ providers: [] })

    expect(() => TestBed.inject(QuickbooksMemorySource)).toThrow()
    expect(() => TestBed.inject(QuickbooksRepositoryImpl)).toThrow()
    expect(() => TestBed.inject(QUICKBOOKS_REPOSITORY)).toThrow()
    expect(() => TestBed.inject(QUICKBOOKS_CONNECTION)).toThrow()
    expect(() => TestBed.inject(QUICKBOOKS_CUSTOMERS)).toThrow()
    expect(() => TestBed.inject(QUICKBOOKS_ORDERS)).toThrow()
  })

  it("settles the connection state entirely in memory without producing a redirect", async () => {
    const composed = compose()
    const seeded = await status(composed.status)

    expect(seeded).toMatchObject({
      isConfigured: true,
      isConnected: true,
      environment: "PRODUCCION",
      companyName: "The Real Maids LLC",
      connectionStatus: "CONECTADO",
      authorizedByName: "Olivia Bennett"
    })
    expect(seeded.realmId).not.toBeNull()
    expect("accessToken" in seeded || "refreshToken" in seeded).toBe(false)

    const disconnected = await unwrap(composed.disconnect.execute())
    expect(disconnected).toMatchObject({
      isConfigured: true,
      isConnected: false,
      connectionStatus: "DESCONECTADO",
      realmId: null,
      companyName: null
    })
    // The domain contract reads the same documented state.
    expect(await unwrap(composed.repository.getStatus())).toEqual(disconnected)

    const reconnected = await unwrap(composed.connect.execute())
    expect(reconnected).toMatchObject({
      isConnected: true,
      connectionStatus: "CONECTADO",
      realmId: seeded.realmId,
      companyName: seeded.companyName
    })
    expect("authorizationUrl" in reconnected).toBe(false)
    expect(await status(composed.status)).toEqual(reconnected)
  })

  it("returns typed, contained outcomes for the actions this unit does not wire yet", async () => {
    const composed = compose()
    const before = await status(composed.status)
    const attempts = [
      ["requestAuthorization", await firstValueFrom(composed.repository.requestAuthorization())],
      [
        "refreshOrderPayment",
        await firstValueFrom(composed.repository.refreshOrderPayment({ orderId: 499 }))
      ],
      [
        "retrySynchronization",
        await firstValueFrom(
          composed.repository.retrySynchronization({ synchronizationId: "7702" })
        )
      ]
    ] as const

    for (const [action, attempt] of attempts) {
      expect(attempt.success).toBe(false)
      if (attempt.success) throw new Error(`${action} settled`)
      expect(attempt.error).toBeInstanceOf(QuickbooksPendingActionError)
      expect((attempt.error as QuickbooksPendingActionError).action).toBe(action)
      expect(attempt.error.code).toBe("UNCONFIGURED")
    }

    // Contained: nothing else about the document changed.
    expect(await status(composed.status)).toEqual(before)
    expect(await unwrap(composed.repository.getSynchronizations({}))).toMatchObject({ total: 3 })
  })

  it("reads the seeded projections with effective paging and defensive copies", async () => {
    const composed = compose()

    expect(
      await unwrap(composed.repository.getSynchronizations({ offset: 0, limit: 2 }))
    ).toMatchObject({ total: 3, offset: 0, limit: 2 })
    expect(
      (await unwrap(composed.repository.getSynchronizations({ status: "ERROR" }))).items
    ).toHaveLength(1)
    expect(await unwrap(composed.repository.getSynchronizations({ offset: -5, limit: 0 }))).toEqual(
      expect.objectContaining({ offset: 0, limit: 20, total: 3 })
    )
    expect(await unwrap(composed.repository.getEvents({}))).toMatchObject({ total: 4, limit: 20 })

    const invoice = await unwrap(composed.repository.getOrderInvoice({ orderId: 499 }))
    expect(invoice).toMatchObject({
      receiptId: 3401,
      number: "QBO-0003401",
      orderCode: "SR-2026-0499",
      customerName: "Amelia Foster",
      total: "2478.00",
      outstandingBalance: "1239.00",
      dueDate: "2026-11-27"
    })
    expect(invoice.issuedAt).toBeInstanceOf(Date)
    expect(invoice.lines[0]).toMatchObject({ subtotal: "2100.00" })
    expect(invoice.payments[0]).toMatchObject({ externalReference: "QBO-PAY-8841" })
    expect(invoice.synchronization).toMatchObject({ externalId: "QB-INV-3401" })

    invoice.lines[0].description = "tampered"
    expect(
      (await unwrap(composed.repository.getOrderInvoice({ orderId: 499 }))).lines[0].description
    ).not.toBe("tampered")

    const absent = await firstValueFrom(composed.repository.getOrderInvoice({ orderId: 501 }))
    expect(absent.success).toBe(false)
    if (absent.success) throw new Error("invoiced")
    expect(absent.error.code).toBe("NOT_FOUND")
    expect(await firstValueFrom(composed.repository.getOrderInvoice({ orderId: 0 }))).toMatchObject(
      { success: false, error: { code: "VALIDATION" } }
    )

    // Workbench rows the later units list, still owned by this feature.
    expect(composed.source.readCustomers()).toMatchObject([
      { id: 12, synchronizationId: "7701", synchronization: { status: "SINCRONIZADO" } },
      { id: 18, synchronizationId: "7702", synchronization: { status: "ERROR" } },
      { id: 24, email: null, synchronizationId: null, synchronization: null }
    ])
    expect(composed.source.readOrders()).toMatchObject([
      { id: 499, invoiceReceiptId: 3401, total: "2478.00" },
      { id: 501, invoiceReceiptId: null }
    ])
  })

  it("keeps each feature injector's mutable document independent", async () => {
    const first = compose()
    await unwrap(first.disconnect.execute())
    expect((await status(first.status)).isConnected).toBe(false)

    TestBed.resetTestingModule()
    const second = compose()

    expect(second.source).not.toBe(first.source)
    expect((await status(second.status)).isConnected).toBe(true)
    expect(await unwrap(second.repository.getSynchronizations({}))).toMatchObject({ total: 3 })
    expect((await status(first.status)).isConnected).toBe(false)
  })

  it("composes on the server platform without touching storage or leaking across reloads", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem")
    const removeItem = vi.spyOn(Storage.prototype, "removeItem")
    const getItem = vi.spyOn(Storage.prototype, "getItem")
    const composed = compose("server")

    const seeded = await status(composed.status)
    expect(seeded.isConnected).toBe(true)
    await unwrap(composed.repository.getSynchronizations({}))
    await unwrap(composed.repository.getEvents({}))
    await unwrap(composed.repository.getOrderInvoice({ orderId: 499 }))

    expect(setItem).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
    expect(getItem).not.toHaveBeenCalled()

    // A new document, not a stored credential or a shared source, restores the seeds.
    TestBed.resetTestingModule()
    expect(await status(compose("server").status)).toEqual(seeded)
  })

  it("refuses a server-side disconnect without changing the verified document", async () => {
    const composed = compose("server")
    const before = await status(composed.status)

    const refused = await firstValueFrom(composed.disconnect.execute())
    expect(refused.success).toBe(false)
    if (refused.success) throw new Error("disconnected during server rendering")
    expect(refused.error).toBeInstanceOf(QuickbooksServerMutationError)
    expect(refused.error.code).toBe("UNCONFIGURED")

    expect(await status(composed.status)).toEqual(before)
    expect(await unwrap(composed.repository.getSynchronizations({}))).toMatchObject({ total: 3 })
    expect(await unwrap(composed.repository.getEvents({}))).toMatchObject({ total: 4 })
  })

  it("refuses a server-side connect without changing the verified document", async () => {
    const composed = compose("server")
    const before = await status(composed.status)
    const invoice = await unwrap(composed.repository.getOrderInvoice({ orderId: 499 }))

    const refused = await firstValueFrom(composed.connect.execute())
    expect(refused.success).toBe(false)
    if (refused.success) throw new Error("connected during server rendering")
    expect(refused.error).toBeInstanceOf(QuickbooksServerMutationError)
    expect(refused.error.code).toBe("UNCONFIGURED")

    expect(await status(composed.status)).toEqual(before)
    expect(await unwrap(composed.repository.getOrderInvoice({ orderId: 499 }))).toEqual(invoice)
    expect(await unwrap(composed.repository.getSynchronizations({}))).toMatchObject({ total: 3 })
  })
})
