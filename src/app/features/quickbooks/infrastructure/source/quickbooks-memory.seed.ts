import {
  IntegrationEventSummary,
  QuickbooksInvoice,
  QuickbooksStatus,
  SynchronizationSummary
} from "../../domain/models/quickbooks.models"
import { QuickbooksOrderRow } from "../../application/ports/quickbooks-orders.port"

/** Feature-local workbench rows: no customer, operations or billing feature is imported. */
export interface QuickbooksMemoryCustomer {
  id: number
  name: string
  email: string | null
  document: string | null
  /** Null until a synchronization record exists for this customer. */
  synchronizationId: string | null
}

/**
 * Feature-local workbench order; amounts stay exact decimal text, never arithmetic. It is the
 * application port's row, so the document and the screen can never describe two shapes.
 */
export type QuickbooksMemoryOrder = QuickbooksOrderRow

/** One complete mutable document per feature injector; nothing is shared or persisted. */
export interface QuickbooksMemoryState {
  status: QuickbooksStatus
  customers: QuickbooksMemoryCustomer[]
  orders: QuickbooksMemoryOrder[]
  invoices: QuickbooksInvoice[]
  synchronizations: SynchronizationSummary[]
  events: IntegrationEventSummary[]
}

const COMPANY_NAME = "The Real Maids LLC"
const REALM_ID = "9341456789012345"
const AUTHORIZED_BY = "Olivia Bennett"

/**
 * Deterministic document instant for the operations this document settles. It is a fixed
 * synthetic value, never the browser clock, so a repeated demonstration reads the same dates.
 */
export const SYNCHRONIZED_AT = new Date("2026-11-28T10:15:00Z")

/** Fixed synthetic issuance instant of the invoices this document creates. */
export const INVOICE_ISSUED_AT = new Date("2026-11-29T16:40:00Z")

/** Fixed synthetic instant of an explicit retry of one failed synchronization. */
export const RETRIED_AT = new Date("2026-11-30T09:20:00Z")

/** Feature-local reference of the synthetic QuickBooks customer; no external service is called. */
export const customerExternalId = (customerId: number): string => `QB-CUS-${customerId}01`

const dateCopy = (value: Date | null): Date | null => (value ? new Date(value.getTime()) : null)

export const copyStatus = (value: QuickbooksStatus): QuickbooksStatus => ({
  ...value,
  accessExpiresAt: dateCopy(value.accessExpiresAt),
  authorizationExpiresAt: dateCopy(value.authorizationExpiresAt),
  lastConnectedAt: dateCopy(value.lastConnectedAt),
  lastSynchronizedAt: dateCopy(value.lastSynchronizedAt)
})

export const copySynchronization = (value: SynchronizationSummary): SynchronizationSummary => ({
  ...value,
  lastSynchronizedAt: dateCopy(value.lastSynchronizedAt)
})

export const copyEvent = (value: IntegrationEventSummary): IntegrationEventSummary => ({
  ...value,
  occurredAt: new Date(value.occurredAt.getTime())
})

export const copyInvoice = (value: QuickbooksInvoice): QuickbooksInvoice => ({
  ...value,
  issuedAt: new Date(value.issuedAt.getTime()),
  lines: value.lines.map(line => ({ ...line })),
  payments: value.payments.map(payment => ({
    ...payment,
    paidAt: new Date(payment.paidAt.getTime())
  })),
  synchronization: value.synchronization ? copySynchronization(value.synchronization) : null
})

/** Invoice number derived from the allocated receipt ID, matching the seeded numbering. */
export const invoiceNumber = (receiptId: number): string =>
  `QBO-${String(receiptId).padStart(7, "0")}`

export const connectedStatus = (): QuickbooksStatus => ({
  isConfigured: true,
  isConnected: true,
  environment: "PRODUCCION",
  realmId: REALM_ID,
  companyName: COMPANY_NAME,
  connectionStatus: "CONECTADO",
  authorizedByName: AUTHORIZED_BY,
  accessExpiresAt: new Date("2026-12-15T09:00:00Z"),
  authorizationExpiresAt: new Date("2027-03-15T09:00:00Z"),
  lastConnectedAt: new Date("2026-11-20T13:45:00Z"),
  lastSynchronizedAt: new Date("2026-11-27T17:10:00Z")
})

/** A disconnected document keeps its configuration and history and drops company metadata. */
export const disconnectedStatus = (previous: QuickbooksStatus): QuickbooksStatus => ({
  ...copyStatus(previous),
  isConnected: false,
  connectionStatus: "DESCONECTADO",
  realmId: null,
  companyName: null,
  accessExpiresAt: null,
  authorizationExpiresAt: null
})

const invoiceSynchronization = (): SynchronizationSummary => ({
  id: "7703",
  localEntity: "ORDEN",
  localId: "499",
  quickbooksEntity: "Invoice",
  externalId: "QB-INV-3401",
  status: "SINCRONIZADO",
  attemptCount: 1,
  lastSynchronizedAt: new Date("2026-11-27T17:10:00Z"),
  lastErrorSummary: null
})

const seededInvoice = (): QuickbooksInvoice => ({
  receiptId: 3401,
  number: invoiceNumber(3401),
  orderId: 499,
  orderCode: "SR-2026-0499",
  customerId: 12,
  customerName: "Amelia Foster",
  paymentStatus: "PAGADO_PARCIAL",
  subtotal: "2100.00",
  tax: "378.00",
  total: "2478.00",
  outstandingBalance: "1239.00",
  issuedAt: new Date("2026-10-28T15:04:00Z"),
  dueDate: "2026-11-27",
  lines: [
    {
      description: "Limpieza profunda · 3 ambientes",
      quantity: 1,
      unitPrice: "2100.00",
      subtotal: "2100.00"
    }
  ],
  payments: [
    {
      id: 8,
      amount: "1239.00",
      externalReference: "QBO-PAY-8841",
      paidAt: new Date("2026-11-05T18:20:00Z")
    }
  ],
  synchronization: invoiceSynchronization()
})

/**
 * Deterministic invoice for one eligible order. Every amount, calendar date and description is
 * copied from the order's own supplied figures, so no subtotal, tax, total or balance is derived
 * here. A new invoice has no payment yet and no synchronization record: the integration event
 * history is a separate unit.
 */
export const createInvoiceForOrder = (
  order: QuickbooksMemoryOrder,
  receiptId: number
): QuickbooksInvoice => ({
  receiptId,
  number: invoiceNumber(receiptId),
  orderId: order.id,
  orderCode: order.code,
  customerId: order.customerId,
  customerName: order.customerName,
  paymentStatus: "PENDIENTE",
  subtotal: order.subtotal,
  tax: order.tax,
  total: order.total,
  outstandingBalance: order.total,
  issuedAt: new Date(INVOICE_ISSUED_AT.getTime()),
  dueDate: order.dueDate,
  lines: [
    {
      description: order.description,
      quantity: 1,
      unitPrice: order.subtotal,
      subtotal: order.subtotal
    }
  ],
  payments: [],
  synchronization: null
})

/** Deterministic synthetic seeds: no credential, token, clock or network value is involved. */
export function createQuickbooksMemoryState(): QuickbooksMemoryState {
  return {
    status: connectedStatus(),
    customers: [
      {
        id: 12,
        name: "Amelia Foster",
        email: "amelia.foster@example.com",
        document: "45872103",
        synchronizationId: "7701"
      },
      {
        id: 18,
        name: "Noah Whitfield",
        email: "noah.whitfield@example.com",
        document: "70218455",
        synchronizationId: "7702"
      },
      {
        id: 24,
        name: "Sofía Marín",
        email: null,
        document: "31092874",
        synchronizationId: null
      }
    ],
    orders: [
      {
        id: 499,
        code: "SR-2026-0499",
        customerId: 12,
        customerName: "Amelia Foster",
        description: "Limpieza profunda · 3 ambientes",
        subtotal: "2100.00",
        tax: "378.00",
        total: "2478.00",
        serviceDate: "2026-10-24",
        dueDate: "2026-11-27",
        invoiceReceiptId: 3401
      },
      {
        id: 501,
        code: "SR-2026-0501",
        customerId: 18,
        customerName: "Noah Whitfield",
        description: "Limpieza de mantenimiento · 2 ambientes",
        subtotal: "980.00",
        tax: "0.00",
        total: "980.00",
        serviceDate: "2026-11-02",
        dueDate: "2026-12-02",
        invoiceReceiptId: null
      }
    ],
    invoices: [seededInvoice()],
    synchronizations: [
      {
        id: "7701",
        localEntity: "CLIENTE",
        localId: "12",
        quickbooksEntity: "Customer",
        externalId: "QB-CUS-1201",
        status: "SINCRONIZADO",
        attemptCount: 1,
        lastSynchronizedAt: new Date("2026-11-26T14:02:00Z"),
        lastErrorSummary: null
      },
      {
        id: "7702",
        localEntity: "CLIENTE",
        localId: "18",
        quickbooksEntity: "Customer",
        externalId: null,
        status: "ERROR",
        attemptCount: 2,
        lastSynchronizedAt: null,
        lastErrorSummary: "QuickBooks rejected the customer email."
      },
      invoiceSynchronization()
    ],
    events: [
      {
        id: "8801",
        eventType: "SYNC",
        entity: "CLIENTE",
        localId: "12",
        externalId: "QB-CUS-1201",
        httpMethod: "POST",
        endpoint: "/customers",
        httpStatus: 200,
        requestId: "req-8801",
        result: "EXITOSO",
        errorSummary: null,
        payloadSummary: "Customer created",
        occurredAt: new Date("2026-11-26T14:02:00Z")
      },
      {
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
        errorSummary: "QuickBooks rejected the customer email.",
        payloadSummary: null,
        occurredAt: new Date("2026-11-26T14:05:00Z")
      },
      {
        id: "8803",
        eventType: "INVOICE",
        entity: "ORDEN",
        localId: "499",
        externalId: "QB-INV-3401",
        httpMethod: "POST",
        endpoint: "/invoices",
        httpStatus: 200,
        requestId: "req-8803",
        result: "EXITOSO",
        errorSummary: null,
        payloadSummary: "Invoice created",
        occurredAt: new Date("2026-11-27T17:10:00Z")
      },
      {
        id: "8804",
        eventType: "CONNECTION",
        entity: null,
        localId: null,
        externalId: REALM_ID,
        httpMethod: null,
        endpoint: null,
        httpStatus: null,
        requestId: null,
        result: "EXITOSO",
        errorSummary: null,
        payloadSummary: null,
        occurredAt: new Date("2026-11-20T13:45:00Z")
      }
    ]
  }
}
