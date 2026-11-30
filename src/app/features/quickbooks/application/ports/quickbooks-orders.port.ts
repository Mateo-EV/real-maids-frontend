import { InjectionToken } from "@angular/core"

/**
 * Feature-local order directory of the in-memory document. The confirmed backend contract has
 * no order listing and this module never reads the operations feature, so the synthetic workbench
 * rows belong here instead of the domain repository.
 *
 * Amounts, calendar dates and customer references are the values the order supplies; they are
 * copied into the invoice it produces and never recomputed by the browser.
 */
export interface QuickbooksOrderRow {
  id: number
  code: string
  customerId: number
  customerName: string
  /** Supplied service line the order is invoiced with. */
  description: string
  /** Exact decimal text: copied into the invoice, never recomputed. */
  subtotal: string
  tax: string
  total: string
  serviceDate: string
  /** Calendar date supplied for the invoice this order produces. */
  dueDate: string
  /** Null while the order has not been invoiced in this document. */
  invoiceReceiptId: number | null
}

export interface QuickbooksOrderDirectory {
  readOrders(): QuickbooksOrderRow[]
}

export const QUICKBOOKS_ORDERS = new InjectionToken<QuickbooksOrderDirectory>("quickbooks.orders")
