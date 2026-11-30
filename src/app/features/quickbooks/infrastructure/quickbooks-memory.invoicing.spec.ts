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

/** Behavior owned here: invoicing one synthetic order of the memory document (T4), its
 * refusals before any write, and the deterministic prevention of a duplicate invoice. */

/** The document's fixed synthetic issuance instant, asserted as the literal the screen prints. */
const ISSUED_AT = new Date("2026-11-29T16:40:00Z")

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

const invoice = (
  composed: ReturnType<typeof compose>,
  orderId: number
): Promise<Result<QuickbooksInvoice, QuickbooksError>> =>
  firstValueFrom(composed.repository.invoiceOrder({ orderId }))

/**
 * Every observable surface of the document: status, both workbench reads, the paged history
 * and the invoice of each order, including the refusal of an order that has none.
 */
const snapshot = async (composed: ReturnType<typeof compose>) => ({
  status: await firstValueFrom(composed.repository.getStatus()),
  orders: composed.source.readOrders(),
  synchronizations: await firstValueFrom(composed.repository.getSynchronizations({ limit: 50 })),
  events: await firstValueFrom(composed.repository.getEvents({ limit: 50 })),
  invoiced: await firstValueFrom(composed.repository.getOrderInvoice({ orderId: 499 })),
  notInvoiced: await firstValueFrom(composed.repository.getOrderInvoice({ orderId: 501 }))
})

describe("QuickBooks order invoicing", () => {
  beforeEach(() => TestBed.resetTestingModule())
  afterEach(() => TestBed.resetTestingModule())

  it("invoices an eligible order with the amounts, dates and state the document supplies", async () => {
    const composed = compose()
    const before = composed.source.readOrders()
    // Both orders carry supplied decimal text; nothing is derived by the caller.
    expect(before).toMatchObject([
      { id: 499, invoiceReceiptId: 3401, subtotal: "2100.00", tax: "378.00", total: "2478.00" },
      {
        id: 501,
        invoiceReceiptId: null,
        description: "Limpieza de mantenimiento · 2 ambientes",
        subtotal: "980.00",
        tax: "0.00",
        total: "980.00",
        dueDate: "2026-12-02"
      }
    ])
    // The seeded invoice and its order were authored with the same figures, so invoicing copies
    // them instead of recomputing a total.
    const seeded = await unwrap(composed.repository.getOrderInvoice({ orderId: 499 }))
    expect(seeded).toMatchObject({
      subtotal: "2100.00",
      tax: "378.00",
      total: "2478.00",
      dueDate: "2026-11-27"
    })

    const issued = await invoice(composed, 501)
    expect(issued.success).toBe(true)
    if (!issued.success) throw issued.error
    expect(issued.data).toEqual({
      receiptId: 3402,
      number: "QBO-0003402",
      orderId: 501,
      orderCode: "SR-2026-0501",
      customerId: 18,
      customerName: "Noah Whitfield",
      paymentStatus: "PENDIENTE",
      subtotal: "980.00",
      tax: "0.00",
      total: "980.00",
      outstandingBalance: "980.00",
      issuedAt: ISSUED_AT,
      dueDate: "2026-12-02",
      lines: [
        {
          description: "Limpieza de mantenimiento · 2 ambientes",
          quantity: 1,
          unitPrice: "980.00",
          subtotal: "980.00"
        }
      ],
      payments: [],
      synchronization: null
    })

    // The document now holds that invoice and the order references it.
    expect(await unwrap(composed.repository.getOrderInvoice({ orderId: 501 }))).toEqual(issued.data)
    expect(composed.source.readOrders()).toMatchObject([
      { id: 499, invoiceReceiptId: 3401 },
      { id: 501, invoiceReceiptId: 3402 }
    ])
    // Invoicing records the invoice and the order's reference only: no synchronization record
    // and no integration event are invented for it.
    expect(await unwrap(composed.repository.getSynchronizations({}))).toMatchObject({ total: 3 })
    expect(await unwrap(composed.repository.getEvents({}))).toMatchObject({ total: 4 })

    // Confirmed copies: mutating the returned invoice changes nothing.
    issued.data.total = "tampered"
    issued.data.lines[0].description = "tampered"
    const stored = await unwrap(composed.repository.getOrderInvoice({ orderId: 501 }))
    expect(stored.total).toBe("980.00")
    expect(stored.lines[0].description).toBe("Limpieza de mantenimiento · 2 ambientes")
  })

  it("prevents a duplicate invoice deterministically without touching history or the order", async () => {
    const composed = compose()
    const issued = await invoice(composed, 501)
    expect(issued.success).toBe(true)
    const afterFirst = await snapshot(composed)

    // A second dispatch for the same order is refused: no second invoice, no new record.
    const repeated = await invoice(composed, 501)
    expect(repeated.success).toBe(false)
    if (repeated.success) throw new Error("issued a duplicate invoice")
    expect(repeated.error).toBeInstanceOf(QuickbooksError)
    expect(repeated.error.code).toBe("INTEGRATION_REJECTED")

    expect(await snapshot(composed)).toEqual(afterFirst)

    // An order the document already holds an invoice for is refused the same way.
    const preInvoiced = await invoice(composed, 499)
    expect(preInvoiced).toMatchObject({ success: false, error: { code: "INTEGRATION_REJECTED" } })
    expect(await snapshot(composed)).toEqual(afterFirst)
  })

  it("refuses a disconnected connection before writing anything", async () => {
    const composed = compose()
    expect((await firstValueFrom(composed.repository.disconnect())).success).toBe(true)
    const before = await snapshot(composed)

    const refused = await invoice(composed, 501)
    expect(refused.success).toBe(false)
    if (refused.success) throw new Error("invoiced without a connection")
    expect(refused.error).toBeInstanceOf(QuickbooksError)
    expect(refused.error.code).toBe("UNCONFIGURED")

    expect(await snapshot(composed)).toEqual(before)
  })

  it("dispatches again only after the connection is explicitly restored", async () => {
    const composed = compose()
    await firstValueFrom(composed.repository.disconnect())
    expect((await invoice(composed, 501)).success).toBe(false)

    expect((await firstValueFrom(composed.connect.execute())).success).toBe(true)
    const issued = await invoice(composed, 501)
    expect(issued.success).toBe(true)
    if (!issued.success) throw issued.error
    expect(issued.data).toMatchObject({ receiptId: 3402, orderId: 501 })
  })

  it("refuses a malformed or unknown order without touching the document", async () => {
    const composed = compose()
    const before = await snapshot(composed)

    expect(await invoice(composed, 0)).toMatchObject({
      success: false,
      error: { code: "VALIDATION" }
    })
    expect(await invoice(composed, -1)).toMatchObject({
      success: false,
      error: { code: "VALIDATION" }
    })
    expect(await invoice(composed, 999)).toMatchObject({
      success: false,
      error: { code: "NOT_FOUND" }
    })

    expect(await snapshot(composed)).toEqual(before)
  })

  it("refuses to invoice while rendering on the server", async () => {
    const composed = compose("server")
    const before = await snapshot(composed)

    const refused = await invoice(composed, 501)
    expect(refused.success).toBe(false)
    if (refused.success) throw new Error("invoiced during server rendering")
    expect(refused.error).toBeInstanceOf(QuickbooksServerMutationError)
    expect(refused.error.code).toBe("UNCONFIGURED")

    expect(await snapshot(composed)).toEqual(before)
  })
})
