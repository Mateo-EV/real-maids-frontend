import { describe, expect, it } from "vitest"
import type { QuickbooksErrorCode } from "../../domain/errors/quickbooks.error"
import {
  quickbooksCustomerSyncErrorKey,
  quickbooksHistoryReadErrorKey,
  quickbooksHistoryRetryErrorKey,
  quickbooksOrderErrorKey,
  quickbooksPanelsMessage
} from "./quickbooks-panels.messages"

// T8/S1: the three QuickBooks panels keep their copy in this owned catalog, not the shared one.
const CODES: QuickbooksErrorCode[] = [
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NETWORK",
  "UNCONFIGURED",
  "NOT_FOUND",
  "VALIDATION",
  "INTEGRATION_REJECTED",
  "INVALID_RESPONSE",
  "UNEXPECTED"
]

describe("QuickBooks panels copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(quickbooksPanelsMessage("es", "customers.title")).toBe("Clientes")
    expect(quickbooksPanelsMessage("en", "customers.title")).toBe("Customers")
    expect(quickbooksPanelsMessage("es", "orders.stateNotInvoiced")).toBe("Sin facturar")
    expect(quickbooksPanelsMessage("en", "orders.stateNotInvoiced")).toBe("Not invoiced")
    expect(quickbooksPanelsMessage("es", "history.synchronizationsTitle")).toBe("Sincronizaciones")
    expect(quickbooksPanelsMessage("en", "history.synchronizationsTitle")).toBe("Synchronizations")
  })

  it("resolves the interpolated copy in both locales", () => {
    expect(quickbooksPanelsMessage("es", "history.range", { start: 1, end: 2, total: 3 })).toBe(
      "Mostrando 1–2 de 3"
    )
    expect(quickbooksPanelsMessage("en", "history.range", { start: 3, end: 4, total: 4 })).toBe(
      "Showing 3–4 of 4"
    )
    expect(quickbooksPanelsMessage("es", "common.attempt", { count: 2 })).toBe("Intento 2")
    expect(quickbooksPanelsMessage("en", "common.reference", { reference: "QB-1" })).toBe(
      "Reference QB-1"
    )
    expect(
      quickbooksPanelsMessage("en", "orders.invoiceOrder", { code: "SR-1", customer: "Ana" })
    ).toBe("Order SR-1 · Ana")
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    expect(quickbooksPanelsMessage("en", "customers.syncTarget")).toBe("{name} with QuickBooks")
    expect(quickbooksPanelsMessage("es", "history.range")).toBe(
      "Mostrando {start}–{end} de {total}"
    )
  })

  it("keeps the English catalog complete for the copy that differs", () => {
    const keys = [
      "common.retry",
      "common.previous",
      "common.next",
      "common.attempt",
      "common.reference",
      "common.lastSynchronized",
      "common.unauthorized",
      "customers.title",
      "customers.description",
      "customers.emptyTitle",
      "customers.emptyDescription",
      "customers.noEmail",
      "customers.document",
      "customers.documentMissing",
      "customers.stateSynchronized",
      "customers.stateError",
      "customers.stateNotSynchronized",
      "customers.pending",
      "customers.success",
      "customers.sync",
      "orders.title",
      "orders.description",
      "orders.emptyTitle",
      "orders.emptyDescription",
      "orders.service",
      "orders.stateInvoiced",
      "orders.stateNotInvoiced",
      "orders.pending",
      "orders.success",
      "orders.readInvoice",
      "orders.readInvoiceTarget",
      "orders.invoice",
      "orders.invoiceTarget",
      "orders.invoiceTitle",
      "orders.invoiceOrder",
      "orders.tax",
      "orders.outstanding",
      "orders.issued",
      "orders.due",
      "orders.dueMissing",
      "orders.detail",
      "orders.payments",
      "orders.paymentRefresh",
      "orders.paymentPending",
      "orders.paymentSuccess",
      "orders.paymentEmpty",
      "orders.paymentReferenceMissing",
      "history.synchronizationsTitle",
      "history.synchronizationsDescription",
      "history.stale",
      "history.loadingSynchronizations",
      "history.emptySynchronizationsTitle",
      "history.emptySynchronizationsDescription",
      "history.synchronizationTitle",
      "history.stateSynchronized",
      "history.stateError",
      "history.noSynchronization",
      "history.pending",
      "history.confirmed",
      "history.retryTarget",
      "history.range",
      "history.eventsTitle",
      "history.eventsDescription",
      "history.loadingEvents",
      "history.emptyEventsTitle",
      "history.emptyEventsDescription",
      "history.eventTitle",
      "history.eventNoEntity",
      "history.eventNoEndpoint"
    ] as const
    for (const key of keys) {
      expect(quickbooksPanelsMessage("en", key)).not.toBe(quickbooksPanelsMessage("es", key))
    }
  })

  it("maps every closed code of each panel to a distinct, localized outcome", () => {
    const customerKeys = CODES.map(quickbooksCustomerSyncErrorKey)
    const readKeys = CODES.map(quickbooksHistoryReadErrorKey)
    const retryKeys = CODES.map(quickbooksHistoryRetryErrorKey)
    for (const keys of [customerKeys, readKeys, retryKeys]) {
      expect(new Set(keys).size).toBe(CODES.length)
    }
    expect(quickbooksPanelsMessage("en", quickbooksCustomerSyncErrorKey("FORBIDDEN"))).toBe(
      "You do not have permission to synchronize customers with QuickBooks."
    )
    expect(
      quickbooksPanelsMessage("en", quickbooksHistoryRetryErrorKey("INTEGRATION_REJECTED"))
    ).toBe("The synchronization is already resolved in QuickBooks.")
    expect(quickbooksPanelsMessage("es", quickbooksHistoryReadErrorKey("UNEXPECTED"))).toBe(
      "Ocurrió un error inesperado al consultar el historial."
    )
  })

  it("names the refused order action and keeps the closed order cases apart", () => {
    expect(quickbooksOrderErrorKey("invoice", "FORBIDDEN")).toBe("orders.error.FORBIDDEN_INVOICE")
    expect(quickbooksOrderErrorKey("payment", "FORBIDDEN")).toBe("orders.error.FORBIDDEN_PAYMENT")
    expect(quickbooksOrderErrorKey("read", "FORBIDDEN")).toBe("orders.error.FORBIDDEN_READ")
    expect(quickbooksOrderErrorKey("payment", "NOT_FOUND")).toBe("orders.error.PAYMENT_NO_INVOICE")
    expect(quickbooksOrderErrorKey("payment", "UNEXPECTED")).toBe("orders.error.PAYMENT_FAILED")
    expect(quickbooksOrderErrorKey("read", "NETWORK")).toBe("orders.error.NETWORK")
    expect(quickbooksOrderErrorKey("invoice", "INTEGRATION_REJECTED")).toBe(
      "orders.error.INVOICE_REJECTED"
    )
    expect(quickbooksOrderErrorKey("invoice", "UNEXPECTED")).toBe("orders.error.INVOICE_UNEXPECTED")
    expect(quickbooksPanelsMessage("en", quickbooksOrderErrorKey("payment", "FORBIDDEN"))).toBe(
      "You do not have permission to consult the invoice payments."
    )
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(quickbooksPanelsMessage("fr" as never, "orders.title")).toBe("Órdenes")
  })
})
