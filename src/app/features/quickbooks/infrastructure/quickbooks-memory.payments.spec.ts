import { PLATFORM_ID } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { firstValueFrom, Observable } from "rxjs"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { Result } from "@/app/shared/utils/result"
import { ConnectQuickbooksUseCase } from "../application/use-cases/quickbooks-connection.use-cases"
import { QuickbooksError } from "../domain/errors/quickbooks.error"
import { QuickbooksInvoice } from "../domain/models/quickbooks.models"
import { QUICKBOOKS_REPOSITORY } from "../domain/repositories/quickbooks.repository"
import { QuickbooksServerMutationError } from "./errors/quickbooks-server-mutation.error"
import { provideQuickbooksMemory } from "./quickbooks-memory.providers"
import { QuickbooksMemorySource } from "./source/quickbooks-memory.source"

/** Behavior owned here: the payment consultation of one invoice in the memory document (T5),
 * its typed refusals before any effect, and the guarantee that consulting a payment state never
 * collects, charges or records a payment. */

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

const refresh = (
  composed: ReturnType<typeof compose>,
  orderId: number
): Promise<Result<QuickbooksInvoice, QuickbooksError>> =>
  firstValueFrom(composed.repository.refreshOrderPayment({ orderId }))

/**
 * Every observable surface of the document: status, both workbench reads, the paged history and
 * the invoice of each order, including the refusal of an order that holds none.
 */
const snapshot = async (composed: ReturnType<typeof compose>) => ({
  status: await firstValueFrom(composed.repository.getStatus()),
  orders: composed.source.readOrders(),
  synchronizations: await firstValueFrom(composed.repository.getSynchronizations({ limit: 50 })),
  events: await firstValueFrom(composed.repository.getEvents({ limit: 50 })),
  invoiced: await firstValueFrom(composed.repository.getOrderInvoice({ orderId: 499 })),
  notInvoiced: await firstValueFrom(composed.repository.getOrderInvoice({ orderId: 501 }))
})

describe("QuickBooks payment consultation", () => {
  beforeEach(() => TestBed.resetTestingModule())
  afterEach(() => TestBed.resetTestingModule())

  it("returns the stored payment state of an invoice exactly as the document supplies it", async () => {
    const composed = compose()
    const stored = await unwrap(composed.repository.getOrderInvoice({ orderId: 499 }))

    const refreshed = await refresh(composed, 499)
    expect(refreshed.success).toBe(true)
    if (!refreshed.success) throw refreshed.error

    // The consultation reports the stored state and references; nothing is derived or collected.
    expect(refreshed.data).toEqual(stored)
    expect(refreshed.data).toMatchObject({
      paymentStatus: "PAGADO_PARCIAL",
      outstandingBalance: "1239.00",
      total: "2478.00"
    })
    expect(refreshed.data.payments).toEqual([
      {
        id: 8,
        amount: "1239.00",
        externalReference: "QBO-PAY-8841",
        paidAt: new Date("2026-11-05T18:20:00Z")
      }
    ])

    // Confirmed copies: mutating what the consultation returned changes nothing in the document.
    refreshed.data.payments[0].amount = "tampered"
    refreshed.data.paymentStatus = "PAGADO"
    const again = await unwrap(composed.repository.refreshOrderPayment({ orderId: 499 }))
    expect(again.payments[0].amount).toBe("1239.00")
    expect(again.paymentStatus).toBe("PAGADO_PARCIAL")
  })

  it("stays deterministic and records no payment, history row or counter", async () => {
    const composed = compose()
    const before = await snapshot(composed)

    const first = await refresh(composed, 499)
    const second = await refresh(composed, 499)
    expect(first.success).toBe(true)
    expect(second.success).toBe(true)
    if (!first.success || !second.success) throw new Error("payment consultation refused")
    expect(second.data).toEqual(first.data)

    // The stored payment list is neither extended nor renumbered by a consultation: it reports
    // what the document already holds instead of inventing a collection.
    const stored = await unwrap(composed.repository.getOrderInvoice({ orderId: 499 }))
    expect(stored.payments).toHaveLength(1)
    expect(stored.payments[0]).toMatchObject({ id: 8, externalReference: "QBO-PAY-8841" })

    // The whole document is unchanged: no event, no record, no attempt, no order reference.
    expect(await snapshot(composed)).toEqual(before)
  })

  it("reports the unpaid state of a freshly invoiced order without inventing a collection", async () => {
    const composed = compose()
    const issued = await firstValueFrom(composed.repository.invoiceOrder({ orderId: 501 }))
    expect(issued.success).toBe(true)
    if (!issued.success) throw issued.error

    const refreshed = await refresh(composed, 501)
    expect(refreshed.success).toBe(true)
    if (!refreshed.success) throw refreshed.error
    // The only difference this document supports is the invoice it actually holds: an order
    // invoiced here has no payment, and the consultation reports exactly that.
    expect(refreshed.data).toMatchObject({
      receiptId: issued.data.receiptId,
      paymentStatus: "PENDIENTE",
      outstandingBalance: "980.00",
      payments: []
    })
    expect(await unwrap(composed.repository.getSynchronizations({}))).toMatchObject({ total: 3 })
    expect(await unwrap(composed.repository.getEvents({}))).toMatchObject({ total: 4 })
  })

  it("refuses an uninvoiced, unknown or malformed order without touching the document", async () => {
    const composed = compose()
    const before = await snapshot(composed)

    expect(await refresh(composed, 501)).toMatchObject({
      success: false,
      error: { code: "NOT_FOUND" }
    })
    expect(await refresh(composed, 999)).toMatchObject({
      success: false,
      error: { code: "NOT_FOUND" }
    })
    expect(await refresh(composed, 0)).toMatchObject({
      success: false,
      error: { code: "VALIDATION" }
    })
    expect(await refresh(composed, -1)).toMatchObject({
      success: false,
      error: { code: "VALIDATION" }
    })

    expect(await snapshot(composed)).toEqual(before)
  })

  it("refuses a disconnected connection and dispatches again after an explicit reconnect", async () => {
    const composed = compose()
    expect((await firstValueFrom(composed.repository.disconnect())).success).toBe(true)
    const before = await snapshot(composed)

    const refused = await refresh(composed, 499)
    expect(refused.success).toBe(false)
    if (refused.success) throw new Error("consulted payments without a connection")
    expect(refused.error).toBeInstanceOf(QuickbooksError)
    expect(refused.error.code).toBe("UNCONFIGURED")
    expect(await snapshot(composed)).toEqual(before)

    expect((await firstValueFrom(composed.connect.execute())).success).toBe(true)
    const refreshed = await refresh(composed, 499)
    expect(refreshed.success).toBe(true)
    if (!refreshed.success) throw refreshed.error
    expect(refreshed.data).toMatchObject({ paymentStatus: "PAGADO_PARCIAL" })
  })

  it("refuses to refresh while rendering on the server", async () => {
    const composed = compose("server")
    const before = await snapshot(composed)

    const refused = await refresh(composed, 499)
    expect(refused.success).toBe(false)
    if (refused.success) throw new Error("refreshed payments during server rendering")
    expect(refused.error).toBeInstanceOf(QuickbooksServerMutationError)
    expect(refused.error.code).toBe("UNCONFIGURED")

    expect(await snapshot(composed)).toEqual(before)
  })
})
