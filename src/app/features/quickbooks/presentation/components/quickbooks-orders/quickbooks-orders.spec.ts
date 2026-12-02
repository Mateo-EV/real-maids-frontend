import { signal } from "@angular/core"
import { ComponentFixture, TestBed } from "@angular/core/testing"
import { of, Subject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { SESSION_LANGUAGE_SOURCE, SessionLanguageReader } from "@/app/core/i18n/locale-scope"
import { Result } from "@/app/shared/utils/result"
import { QuickbooksOrderRow } from "../../../application/ports/quickbooks-orders.port"
import {
  GetQuickbooksOrderInvoiceUseCase,
  InvoiceQuickbooksOrderUseCase,
  ListQuickbooksOrdersUseCase,
  RefreshQuickbooksOrderPaymentUseCase
} from "../../../application/use-cases/quickbooks-orders.use-cases"
import { QuickbooksError } from "../../../domain/errors/quickbooks.error"
import { QuickbooksInvoice } from "../../../domain/models/quickbooks.models"
import { provideQuickbooksMemory } from "../../../infrastructure/quickbooks-memory.providers"
import {
  createQuickbooksMemoryState,
  INVOICE_ISSUED_AT
} from "../../../infrastructure/source/quickbooks-memory.seed"
import { QuickbooksOrdersPanel } from "./quickbooks-orders"

/** T4 / S3 «facturar órdenes»: the synthetic order list, its explicit invoicing action and the
 * invoice the feature reads back. No billing feature, no HTTP, no automatic dispatch. */

const seeds = createQuickbooksMemoryState()

const orderRows = (): QuickbooksOrderRow[] => seeds.orders.map(order => ({ ...order }))

const seededInvoice = seeds.invoices[0]

const issuedInvoice = (): QuickbooksInvoice => ({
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
  issuedAt: INVOICE_ISSUED_AT,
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

const mounted = (fixture: ComponentFixture<unknown>): HTMLElement =>
  fixture.nativeElement as HTMLElement

const row = (root: HTMLElement, id: number): HTMLElement => {
  const element = root.querySelector<HTMLElement>(`[data-quickbooks-order="${id}"]`)
  if (!element) throw new Error(`Missing order row ${id}`)
  return element
}

const text = (element: HTMLElement, selector: string): string | undefined =>
  element.querySelector(selector)?.textContent?.trim()

const compose = (options: {
  read?: () => QuickbooksOrderRow[]
  invoice?: () => unknown
  getInvoice?: () => unknown
  refreshPayment?: () => unknown
  /** Verified session language; without it the panel renders the Spanish source, as authored. */
  locale?: SessionLanguageReader
}) => {
  TestBed.configureTestingModule({
    imports: [QuickbooksOrdersPanel],
    providers: [
      {
        provide: ListQuickbooksOrdersUseCase,
        useValue: { execute: options.read ?? orderRows }
      },
      {
        provide: InvoiceQuickbooksOrderUseCase,
        useValue: {
          execute: options.invoice ?? (() => of(Result.failure(new QuickbooksError("UNEXPECTED"))))
        }
      },
      {
        provide: GetQuickbooksOrderInvoiceUseCase,
        useValue: {
          execute:
            options.getInvoice ?? (() => of(Result.failure(new QuickbooksError("UNEXPECTED"))))
        }
      },
      {
        provide: RefreshQuickbooksOrderPaymentUseCase,
        useValue: {
          execute:
            options.refreshPayment ?? (() => of(Result.failure(new QuickbooksError("UNEXPECTED"))))
        }
      },
      ...(options.locale ? [{ provide: SESSION_LANGUAGE_SOURCE, useValue: options.locale }] : [])
    ]
  })
  const fixture = TestBed.createComponent(QuickbooksOrdersPanel)
  fixture.detectChanges()
  return fixture
}

describe("QuickBooks order invoicing panel", () => {
  beforeEach(() => vi.restoreAllMocks())
  afterEach(() => TestBed.resetTestingModule())

  it("lists the orders once on entry and never invoices or reads an invoice by itself", async () => {
    const read = vi.fn(orderRows)
    const invoice = vi.fn(() => of(Result.success(issuedInvoice())))
    const getInvoice = vi.fn(() => of(Result.success(issuedInvoice())))
    const fixture = compose({ read, invoice, getInvoice })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    expect(read).toHaveBeenCalledTimes(1)
    expect(invoice).not.toHaveBeenCalled()
    expect(getInvoice).not.toHaveBeenCalled()
    expect(root.querySelectorAll("[data-quickbooks-order]")).toHaveLength(2)
    // The supplied figures are printed as text, never as a recomputed total.
    expect(text(row(root, 499), "[data-quickbooks-order-code]")).toBe("SR-2026-0499")
    expect(text(row(root, 499), "[data-quickbooks-order-total]")).toBe("2478.00")
    expect(text(row(root, 499), "[data-quickbooks-order-state]")).toBe("Facturada")
    expect(text(row(root, 501), "[data-quickbooks-order-total]")).toBe("980.00")
    expect(text(row(root, 501), "[data-quickbooks-order-state]")).toBe("Sin facturar")
    expect(text(row(root, 501), "[data-quickbooks-order-customer]")).toBe("Noah Whitfield")
    // An invoiced order exposes the read action; an eligible one exposes the invoice action.
    expect(row(root, 499).querySelector("[data-quickbooks-order-invoice-read]")).not.toBeNull()
    expect(row(root, 499).querySelector("[data-quickbooks-order-invoice]")).toBeNull()
    expect(row(root, 501).querySelector("[data-quickbooks-order-invoice]")).not.toBeNull()
    expect(root.querySelector("[data-quickbooks-invoice]")).toBeNull()
  })

  it("invoices one eligible order on explicit action and shows the invoice it reads back", async () => {
    const writes = new Subject<Result<QuickbooksInvoice, QuickbooksError>>()
    const invoice = vi.fn(() => writes)
    const issued = issuedInvoice()
    const getInvoice = vi.fn(() => of(Result.success(issued)))
    let stored = orderRows()
    const read = vi.fn(() => stored)
    const fixture = compose({ read, invoice, getInvoice })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    const button = row(root, 501).querySelector<HTMLButtonElement>(
      "[data-quickbooks-order-invoice]"
    )!
    button.click()
    fixture.detectChanges()
    expect(invoice).toHaveBeenCalledTimes(1)
    expect(invoice).toHaveBeenCalledWith({ orderId: 501 })
    expect(button.disabled).toBe(true)
    expect(row(root, 501).querySelector("[data-quickbooks-order-pending]")?.textContent).toContain(
      "Facturando"
    )
    // A second activation while pending never dispatches again, not even for another order.
    button.click()
    row(root, 499).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice-read]")!.click()
    fixture.detectChanges()
    expect(invoice).toHaveBeenCalledTimes(1)
    expect(getInvoice).not.toHaveBeenCalled()

    stored = orderRows().map(item =>
      item.id === 501 ? { ...item, invoiceReceiptId: issued.receiptId } : item
    )
    writes.next(Result.success(issued))
    writes.complete()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    // The rows are read again from the source and the invoice comes from the read projection.
    expect(invoice).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledTimes(2)
    expect(getInvoice).toHaveBeenCalledTimes(1)
    expect(getInvoice).toHaveBeenCalledWith({ orderId: 501 })
    expect(row(root, 501).querySelector("[data-quickbooks-order-pending]")).toBeNull()
    expect(text(row(root, 501), "[data-quickbooks-order-state]")).toBe("Facturada")
    expect(row(root, 501).querySelector("[data-quickbooks-order-invoice]")).toBeNull()
    expect(row(root, 501).querySelector("[data-quickbooks-order-success]")?.textContent).toContain(
      "Factura emitida"
    )
    // Only the invoiced record reports the confirmation.
    expect(row(root, 499).querySelector("[data-quickbooks-order-success]")).toBeNull()

    const invoiceSection = root.querySelector<HTMLElement>("[data-quickbooks-invoice]")
    expect(invoiceSection).not.toBeNull()
    expect(text(root, "[data-quickbooks-invoice-number]")).toContain("QBO-0003402")
    expect(text(root, "[data-quickbooks-invoice-status]")).toBe("PENDIENTE")
    expect(text(root, "[data-quickbooks-invoice-subtotal]")).toBe("980.00")
    expect(text(root, "[data-quickbooks-invoice-tax]")).toBe("0.00")
    expect(text(root, "[data-quickbooks-invoice-total]")).toBe("980.00")
    expect(text(root, "[data-quickbooks-invoice-outstanding]")).toBe("980.00")
    expect(text(root, "[data-quickbooks-invoice-issued]")).toBe(INVOICE_ISSUED_AT.toISOString())
    expect(text(root, "[data-quickbooks-invoice-due]")).toBe("2026-12-02")
    expect(text(root, "[data-quickbooks-invoice-line]")).toContain(
      "Limpieza de mantenimiento · 2 ambientes"
    )
  })

  it("keeps the verified rows and a per-record alert when the action fails", async () => {
    const invoice = vi.fn(() => of(Result.failure(new QuickbooksError("INTEGRATION_REJECTED"))))
    const getInvoice = vi.fn(() => of(Result.failure(new QuickbooksError("NOT_FOUND"))))
    const read = vi.fn(orderRows)
    const fixture = compose({ read, invoice, getInvoice })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    row(root, 501).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    expect(invoice).toHaveBeenCalledTimes(1)
    expect(getInvoice).not.toHaveBeenCalled()
    expect(read).toHaveBeenCalledTimes(1)
    const alert = row(root, 501).querySelector("[data-quickbooks-order-failure]")
    expect(alert).not.toBeNull()
    expect(alert!.getAttribute("role")).toBe("alert")
    expect(alert!.textContent).toContain("QuickBooks rechazó la facturación")
    expect(row(root, 501).querySelector("[data-quickbooks-order-success]")).toBeNull()
    expect(text(row(root, 501), "[data-quickbooks-order-state]")).toBe("Sin facturar")
    expect(root.querySelectorAll("[data-quickbooks-order]")).toHaveLength(2)
    expect(root.querySelector("[data-quickbooks-invoice]")).toBeNull()
    // Nothing retries by itself; the order stays actionable for an explicit attempt.
    fixture.detectChanges()
    await fixture.whenStable()
    expect(invoice).toHaveBeenCalledTimes(1)
    expect(
      row(root, 501).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice]")!.disabled
    ).toBe(false)
  })

  it("reads an existing invoice on explicit action and reports a failed read", async () => {
    const getInvoice = vi
      .fn()
      .mockReturnValueOnce(of(Result.success(seededInvoice)))
      .mockReturnValueOnce(of(Result.failure(new QuickbooksError("NETWORK"))))
    const invoice = vi.fn(() => of(Result.success(seededInvoice)))
    const fixture = compose({ invoice, getInvoice })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    row(root, 499).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice-read]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(getInvoice).toHaveBeenCalledWith({ orderId: 499 })
    expect(invoice).not.toHaveBeenCalled()
    expect(text(root, "[data-quickbooks-invoice-number]")).toContain(seededInvoice.number)
    expect(text(root, "[data-quickbooks-invoice-status]")).toBe(seededInvoice.paymentStatus)
    expect(text(root, "[data-quickbooks-invoice-total]")).toBe(seededInvoice.total)

    row(root, 499).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice-read]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(row(root, 499).querySelector("[data-quickbooks-order-failure]")?.textContent).toContain(
      "No se pudo contactar"
    )
    // The invoice that was already verified stays visible.
    expect(text(root, "[data-quickbooks-invoice-number]")).toContain(seededInvoice.number)
  })

  it("prints the invoice the service returns, never a figure derived from the order row", async () => {
    // A stored projection that disagrees with the row proves the screen prints what it reads
    // instead of copying or recomputing the order's own total.
    const divergent: QuickbooksInvoice = {
      ...issuedInvoice(),
      subtotal: "1016.95",
      tax: "183.05",
      total: "1200.00",
      outstandingBalance: "1200.00"
    }
    const getInvoice = vi.fn(() => of(Result.success(divergent)))
    const fixture = compose({ getInvoice })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    row(root, 499).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice-read]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    expect(text(root, "[data-quickbooks-invoice-subtotal]")).toBe("1016.95")
    expect(text(root, "[data-quickbooks-invoice-tax]")).toBe("183.05")
    expect(text(root, "[data-quickbooks-invoice-total]")).toBe("1200.00")
    expect(text(root, "[data-quickbooks-invoice-outstanding]")).toBe("1200.00")
    // The order row still shows its own supplied total.
    expect(text(row(root, 499), "[data-quickbooks-order-total]")).toBe("2478.00")
  })

  it("invoices against the real feature composition and prints the stored invoice once", async () => {
    TestBed.configureTestingModule({
      imports: [QuickbooksOrdersPanel],
      providers: [provideQuickbooksMemory()]
    })
    const fixture = TestBed.createComponent(QuickbooksOrdersPanel)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    expect(root.querySelectorAll("[data-quickbooks-order]")).toHaveLength(2)
    expect(root.querySelector("[data-quickbooks-invoice]")).toBeNull()
    row(root, 501).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    expect(text(row(root, 501), "[data-quickbooks-order-state]")).toBe("Facturada")
    // The document refuses a second invoice for the same order, so the action is gone.
    expect(row(root, 501).querySelector("[data-quickbooks-order-invoice]")).toBeNull()
    expect(text(root, "[data-quickbooks-invoice-number]")).toContain("QBO-0003402")
    expect(text(root, "[data-quickbooks-invoice-issued]")).toBe(INVOICE_ISSUED_AT.toISOString())
    expect(text(root, "[data-quickbooks-invoice-due]")).toBe("2026-12-02")
    expect(text(root, "[data-quickbooks-invoice-total]")).toBe("980.00")

    // The order that already held an invoice reads that same stored projection.
    row(root, 499).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice-read]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(text(root, "[data-quickbooks-invoice-number]")).toContain(seededInvoice.number)
    expect(text(root, "[data-quickbooks-invoice-status]")).toBe(seededInvoice.paymentStatus)
    expect(text(root, "[data-quickbooks-invoice-total]")).toBe(seededInvoice.total)
  })

  it("shows the supplied payments of the invoice it reads and never refreshes them by itself", async () => {
    const getInvoice = vi.fn(() => of(Result.success(seededInvoice)))
    const refreshPayment = vi.fn(() => of(Result.success(seededInvoice)))
    const fixture = compose({ getInvoice, refreshPayment })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    row(root, 499).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice-read]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    // Reading an invoice is not a payment consultation.
    expect(refreshPayment).not.toHaveBeenCalled()
    expect(root.querySelectorAll("[data-quickbooks-invoice-payment]")).toHaveLength(1)
    expect(text(root, "[data-quickbooks-invoice-payment-amount]")).toBe("1239.00")
    expect(text(root, "[data-quickbooks-invoice-payment-reference]")).toBe("QBO-PAY-8841")
    expect(text(root, "[data-quickbooks-invoice-payment-date]")).toBe(
      new Date("2026-11-05T18:20:00Z").toISOString()
    )
    expect(text(root, "[data-quickbooks-invoice-status]")).toBe("PAGADO_PARCIAL")
    expect(text(root, "[data-quickbooks-invoice-outstanding]")).toBe("1239.00")
    // Still a status read: nothing confirms a refresh the user did not ask for.
    expect(root.querySelector("[data-quickbooks-invoice-payment-success]")).toBeNull()
  })

  it("refreshes the payment state only on explicit action, refusing a duplicate while pending", async () => {
    const refreshed = new Subject<Result<QuickbooksInvoice, QuickbooksError>>()
    const settled: QuickbooksInvoice = {
      ...seededInvoice,
      paymentStatus: "PAGADO",
      outstandingBalance: "0.00",
      payments: [
        ...seededInvoice.payments,
        {
          id: 9,
          amount: "1239.00",
          externalReference: "QBO-PAY-8852",
          paidAt: new Date("2026-11-12T09:40:00Z")
        }
      ]
    }
    const refreshPayment = vi
      .fn()
      .mockReturnValueOnce(refreshed)
      .mockReturnValueOnce(of(Result.failure(new QuickbooksError("UNEXPECTED"))))
    const getInvoice = vi.fn(() => of(Result.success(seededInvoice)))
    const read = vi.fn(orderRows)
    const fixture = compose({ read, getInvoice, refreshPayment })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    row(root, 499).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice-read]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(refreshPayment).not.toHaveBeenCalled()

    const refreshButton = () =>
      root.querySelector<HTMLButtonElement>("[data-quickbooks-invoice-payment-refresh]")!
    refreshButton().click()
    fixture.detectChanges()
    expect(refreshPayment).toHaveBeenCalledTimes(1)
    expect(refreshPayment).toHaveBeenCalledWith({ orderId: 499 })
    expect(refreshButton().disabled).toBe(true)
    expect(root.querySelector("[data-quickbooks-invoice-payment-pending]")?.textContent).toContain(
      "Actualizando el estado de pago"
    )

    // Cross-record duplicate refusal: while one operation is pending nothing else dispatches.
    refreshButton().click()
    row(root, 499).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice-read]")!.click()
    fixture.detectChanges()
    expect(refreshPayment).toHaveBeenCalledTimes(1)
    expect(getInvoice).toHaveBeenCalledTimes(1)

    refreshed.next(Result.success(settled))
    refreshed.complete()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    // The refreshed projection is printed as returned, including the new payment and reference.
    expect(root.querySelector("[data-quickbooks-invoice-payment-pending]")).toBeNull()
    expect(text(root, "[data-quickbooks-invoice-status]")).toBe("PAGADO")
    expect(text(root, "[data-quickbooks-invoice-outstanding]")).toBe("0.00")
    expect(root.querySelectorAll("[data-quickbooks-invoice-payment]")).toHaveLength(2)
    expect(text(root, "[data-quickbooks-invoice-payment-success]")).toBe(
      "Estado de pago actualizado."
    )
    expect(root.querySelector("[data-quickbooks-invoice-payment-failure]")).toBeNull()

    // A failed consultation keeps the verified projection and never retries by itself.
    refreshButton().click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(refreshPayment).toHaveBeenCalledTimes(2)
    const alert = root.querySelector("[data-quickbooks-invoice-payment-failure]")
    expect(alert).not.toBeNull()
    expect(alert!.getAttribute("role")).toBe("alert")
    expect(alert!.textContent).toContain("No se pudo actualizar el estado de pago")
    expect(text(root, "[data-quickbooks-invoice-status]")).toBe("PAGADO")
    expect(text(root, "[data-quickbooks-invoice-outstanding]")).toBe("0.00")
    expect(root.querySelector("[data-quickbooks-invoice-payment-success]")).toBeNull()

    fixture.detectChanges()
    await fixture.whenStable()
    expect(refreshPayment).toHaveBeenCalledTimes(2)
    expect(refreshButton().disabled).toBe(false)
    expect(getInvoice).toHaveBeenCalledTimes(1)
    // A payment consultation touches only the invoice projection: no order re-read.
    expect(read).toHaveBeenCalledTimes(1)
  })

  it("names the payment action as a status refresh, never as a charge or a payment", async () => {
    const unpaid: QuickbooksInvoice = { ...seededInvoice, payments: [] }
    const getInvoice = vi.fn(() => of(Result.success(unpaid)))
    const fixture = compose({ getInvoice })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    row(root, 499).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice-read]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()

    expect(text(root, "[data-quickbooks-invoice-payment-refresh]")).toBe(
      "Actualizar estado de pago"
    )
    // An invoice without payments says so instead of implying a collection.
    expect(root.querySelector("[data-quickbooks-invoice-payment]")).toBeNull()
    expect(text(root, "[data-quickbooks-invoice-payment-empty]")).toBe("Sin pagos registrados.")
    expect(root.textContent).not.toMatch(/cobrar|cobro|pagar|procesar pago/i)
  })

  // S1/T8: the panel inherits the locale of the `/admin` scope it is rendered in.
  it("renders the order list and invoice copy of an English session", async () => {
    const language = signal<AppLocale | null>("en")
    const getInvoice = vi.fn(() => of(Result.success(seededInvoice)))
    const read = vi.fn(orderRows)
    const fixture = compose({ read, getInvoice, locale: () => language() })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    expect(root.textContent).toContain("Orders")
    expect(root.textContent).toContain("Company orders and their QuickBooks invoice.")
    expect(text(row(root, 499), "[data-quickbooks-order-state]")).toBe("Invoiced")
    expect(text(row(root, 501), "[data-quickbooks-order-state]")).toBe("Not invoiced")
    // Supplied codes, customers, dates and figures stay literal in both locales.
    expect(text(row(root, 499), "[data-quickbooks-order-code]")).toBe("SR-2026-0499")
    expect(text(row(root, 499), "[data-quickbooks-order-total]")).toBe("2478.00")
    const readButton = row(root, 499).querySelector<HTMLButtonElement>(
      "[data-quickbooks-order-invoice-read]"
    )!
    const issueButton = row(root, 501).querySelector<HTMLButtonElement>(
      "[data-quickbooks-order-invoice]"
    )!
    expect(readButton.textContent).toContain("View invoice")
    expect(readButton.textContent).toContain("of order SR-2026-0499")
    expect(issueButton.textContent).toContain("Invoice")
    expect(issueButton.textContent).toContain("order SR-2026-0501 in QuickBooks")
    expect(read).toHaveBeenCalledTimes(1)

    readButton.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    // The invoice card and its labels are app-owned copy; its values are supplied literally.
    expect(text(root, "[data-quickbooks-invoice-number]")).toContain("Invoice")
    expect(text(root, "[data-quickbooks-invoice-status]")).toBe(seededInvoice.paymentStatus)
    expect(root.textContent).toContain("Outstanding balance")
    expect(root.textContent).toContain("Issued (UTC)")
    expect(root.textContent).toContain("Payments")
    expect(text(root, "[data-quickbooks-invoice-payment-refresh]")).toBe("Refresh payment status")

    language.set("es")
    fixture.detectChanges()
    expect(text(row(root, 499), "[data-quickbooks-order-state]")).toBe("Facturada")
    expect(text(root, "[data-quickbooks-invoice-payment-refresh]")).toBe(
      "Actualizar estado de pago"
    )
  })

  it("resolves the invoicing and payment failure copy in English", async () => {
    const invoice = vi.fn(() => of(Result.failure(new QuickbooksError("INTEGRATION_REJECTED"))))
    const getInvoice = vi.fn(() => of(Result.success(seededInvoice)))
    const refreshPayment = vi.fn(() => of(Result.failure(new QuickbooksError("FORBIDDEN"))))
    const fixture = compose({
      invoice,
      getInvoice,
      refreshPayment,
      locale: () => "en"
    })
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    row(root, 501).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(row(root, 501).querySelector("[data-quickbooks-order-failure]")!.textContent).toContain(
      "QuickBooks rejected the invoicing of this order. Try again."
    )
    // The refused order keeps its state and stays actionable.
    expect(text(row(root, 501), "[data-quickbooks-order-state]")).toBe("Not invoiced")
    expect(
      row(root, 501).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice]")!.disabled
    ).toBe(false)

    row(root, 499).querySelector<HTMLButtonElement>("[data-quickbooks-order-invoice-read]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    root.querySelector<HTMLButtonElement>("[data-quickbooks-invoice-payment-refresh]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(root.querySelector("[data-quickbooks-invoice-payment-failure]")!.textContent).toContain(
      "You do not have permission to consult the invoice payments."
    )
  })

  it("stays an ordinary screen: named actions, no external destination, no simulation wording", async () => {
    const fixture = compose({})
    await fixture.whenStable()
    fixture.detectChanges()
    const root = mounted(fixture)

    expect(root.querySelectorAll("a")).toHaveLength(0)
    expect(root.innerHTML).not.toMatch(/intuit\.com|oauth/i)
    expect(root.textContent).not.toMatch(/simulaci[oó]n|demo|mock|ficticio|falso/i)
    // The order state is announced by text, never by color alone.
    expect(root.querySelectorAll("[data-quickbooks-order-state]")).toHaveLength(2)
    for (const button of Array.from(root.querySelectorAll("button"))) {
      expect(button.textContent?.trim().length).toBeGreaterThan(0)
      expect(button.hasAttribute("aria-label")).toBe(false)
    }
  })
})
