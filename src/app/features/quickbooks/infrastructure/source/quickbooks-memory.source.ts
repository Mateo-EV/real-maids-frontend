import { isPlatformBrowser } from "@angular/common"
import { inject, Injectable, PLATFORM_ID } from "@angular/core"
import { defer, Observable, of } from "rxjs"
import { PaginationParams } from "@/app/shared/pagination/pagination.params"
import { PaginationResponse } from "@/app/shared/pagination/pagination.response"
import { Result } from "@/app/shared/utils/result"
import { QuickbooksError } from "../../domain/errors/quickbooks.error"
import { QuickbooksServerMutationError } from "../errors/quickbooks-server-mutation.error"
import {
  IntegrationEventSummary,
  QuickbooksInvoice,
  QuickbooksStatus,
  SynchronizationSummary
} from "../../domain/models/quickbooks.models"
import {
  IntegrationEventQuery,
  QuickbooksOrderParams,
  RetrySynchronizationParams,
  SynchronizationQuery,
  SynchronizeCustomerParams
} from "../../domain/params/quickbooks.params"
import { QuickbooksCustomerRow } from "../../application/ports/quickbooks-customers.port"
import {
  copyEvent,
  copyInvoice,
  copyStatus,
  copySynchronization,
  createInvoiceForOrder,
  createQuickbooksMemoryState,
  disconnectedStatus,
  connectedStatus,
  customerExternalId,
  QuickbooksMemoryCustomer,
  QuickbooksMemoryOrder,
  QuickbooksMemoryState,
  RETRIED_AT,
  SYNCHRONIZED_AT
} from "./quickbooks-memory.seed"

/** Cold in-memory work: resolving the observable starts it, unsubscribing before that does not. */
const settle = <T>(
  produce: () => Result<T, QuickbooksError>
): Observable<Result<T, QuickbooksError>> => defer(() => of(produce()))

const offsetOf = (value: number | undefined): number =>
  Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : 0

const limitOf = (value: number | undefined): number =>
  Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : 20

const pageOf = <T>(
  items: readonly T[],
  query: PaginationParams,
  copy: (item: T) => T
): PaginationResponse<T> => {
  const offset = offsetOf(query.offset)
  const limit = limitOf(query.limit)
  return {
    items: items.slice(offset, offset + limit).map(copy),
    total: items.length,
    offset,
    limit
  }
}

const positiveInt = (value: number): boolean => Number.isSafeInteger(value) && value > 0

/** The document's failed state; only a record holding it is eligible for an explicit retry. */
const FAILED_SYNCHRONIZATION = "ERROR"

/** BIGINT identifiers arrive as decimal strings; only a positive safe integer is addressable. */
const positiveDecimal = (value: string): boolean =>
  /^\d+$/.test(value) && Number(value) > 0 && Number.isSafeInteger(Number(value))

/** Synthetic destination of a record's entity; a failure of another entity names none. */
const endpointFor = (localEntity: string): string | null => {
  if (localEntity === "CLIENTE") return "/customers"
  if (localEntity === "ORDEN") return "/invoices"
  return null
}

/**
 * Mutable document held by the feature injector that composes it.
 * Reads run anywhere; connecting and disconnecting belong to the browser document, so server
 * rendering fails closed instead of mutating an injector-scoped copy.
 * No HttpClient, storage, credential or network is involved.
 */
@Injectable()
export class QuickbooksMemorySource {
  private state: QuickbooksMemoryState = createQuickbooksMemoryState()
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID))

  getStatus(): Observable<Result<QuickbooksStatus, QuickbooksError>> {
    return settle(() => Result.success(copyStatus(this.state.status)))
  }

  connect(): Observable<Result<QuickbooksStatus, QuickbooksError>> {
    return settle(() => {
      if (!this.isBrowser) return Result.failure(new QuickbooksServerMutationError())
      this.state = { ...this.state, status: connectedStatus() }
      return Result.success(copyStatus(this.state.status))
    })
  }

  disconnect(): Observable<Result<QuickbooksStatus, QuickbooksError>> {
    return settle(() => {
      if (!this.isBrowser) return Result.failure(new QuickbooksServerMutationError())
      this.state = { ...this.state, status: disconnectedStatus(this.state.status) }
      return Result.success(copyStatus(this.state.status))
    })
  }

  getOrderInvoice(
    params: QuickbooksOrderParams
  ): Observable<Result<QuickbooksInvoice, QuickbooksError>> {
    return settle(() => {
      if (!positiveInt(params.orderId))
        return Result.failure(new QuickbooksError("VALIDATION", "Orden inválida."))
      const invoice = this.state.invoices.find(item => item.orderId === params.orderId)
      return invoice
        ? Result.success(copyInvoice(invoice))
        : Result.failure(new QuickbooksError("NOT_FOUND", "Orden sin factura en QuickBooks."))
    })
  }

  getSynchronizations(
    query: SynchronizationQuery
  ): Observable<Result<PaginationResponse<SynchronizationSummary>, QuickbooksError>> {
    return settle(() => {
      const matches = this.state.synchronizations.filter(
        item =>
          (query.status === undefined || item.status === query.status) &&
          (query.entity === undefined || item.localEntity === query.entity)
      )
      return Result.success(pageOf(matches, query, copySynchronization))
    })
  }

  getEvents(
    query: IntegrationEventQuery
  ): Observable<Result<PaginationResponse<IntegrationEventSummary>, QuickbooksError>> {
    return settle(() => {
      const matches = this.state.events.filter(
        item =>
          (query.result === undefined || item.result === query.result) &&
          (query.type === undefined || item.eventType === query.type)
      )
      return Result.success(pageOf(matches, query, copyEvent))
    })
  }

  /**
   * Explicit customer synchronization. It settles like a real operation: a browser document with
   * an active connection stores the outcome, while server rendering refuses before touching the
   * state so prerendering can never mutate an injector-scoped copy. A disconnected document
   * refuses too — hiding the list is presentation, this guard is the operation contract. No
   * external service, credential or clock is read.
   */
  synchronizeCustomer(
    params: SynchronizeCustomerParams
  ): Observable<Result<SynchronizationSummary, QuickbooksError>> {
    return settle(() => {
      if (!positiveInt(params.customerId))
        return Result.failure(new QuickbooksError("VALIDATION", "Cliente inválido."))
      if (!this.isBrowser) return Result.failure(new QuickbooksServerMutationError())
      if (!this.state.status.isConnected)
        return Result.failure(
          new QuickbooksError("UNCONFIGURED", "La conexión con QuickBooks no está activa.")
        )
      const customer = this.state.customers.find(item => item.id === params.customerId)
      if (!customer)
        return Result.failure(
          new QuickbooksError("NOT_FOUND", "El cliente no está disponible para sincronizar.")
        )
      return Result.success(copySynchronization(this.applySynchronization(customer)))
    })
  }

  /**
   * Explicit invoicing of one order. Every refusal happens before the document is touched: a
   * malformed ID, server rendering, a disconnected connection, an unknown order and an order
   * that already holds an invoice. The last one is the deterministic duplicate prevention, so a
   * repeated dispatch can never append a second invoice, another record or an extra attempt.
   * Amounts, calendar dates, customer references and the payment state are copied from what the
   * order already supplies; no total, tax or balance is computed and no external service is read.
   */
  invoiceOrder(
    params: QuickbooksOrderParams
  ): Observable<Result<QuickbooksInvoice, QuickbooksError>> {
    return settle(() => {
      if (!positiveInt(params.orderId))
        return Result.failure(new QuickbooksError("VALIDATION", "Orden inválida."))
      if (!this.isBrowser) return Result.failure(new QuickbooksServerMutationError())
      if (!this.state.status.isConnected)
        return Result.failure(
          new QuickbooksError("UNCONFIGURED", "La conexión con QuickBooks no está activa.")
        )
      const order = this.state.orders.find(item => item.id === params.orderId)
      if (!order)
        return Result.failure(
          new QuickbooksError("NOT_FOUND", "La orden no está disponible para facturar.")
        )
      if (order.invoiceReceiptId !== null)
        return Result.failure(
          new QuickbooksError(
            "INTEGRATION_REJECTED",
            "La orden ya tiene una factura emitida en QuickBooks."
          )
        )
      const invoice = createInvoiceForOrder(order, this.nextReceiptId())
      this.state = {
        ...this.state,
        orders: this.state.orders.map(item =>
          item.id === order.id ? { ...item, invoiceReceiptId: invoice.receiptId } : item
        ),
        invoices: [invoice, ...this.state.invoices]
      }
      return Result.success(copyInvoice(invoice))
    })
  }

  /**
   * Explicit payment consultation of an invoiced order. A real integration retrieves the payment
   * records from the processor and stores what it receives, so the operation keeps the browser
   * and connection guards of every other write-capable action — and refuses before touching the
   * document. This document holds no processor to ask: the stored payment projection is already
   * the authoritative one, so a consultation reports it. Nothing is collected, charged, appended,
   * renumbered or recorded here, and no history row, attempt counter or order reference changes.
   */
  refreshOrderPayment(
    params: QuickbooksOrderParams
  ): Observable<Result<QuickbooksInvoice, QuickbooksError>> {
    return settle(() => {
      if (!positiveInt(params.orderId))
        return Result.failure(new QuickbooksError("VALIDATION", "Orden inválida."))
      if (!this.isBrowser) return Result.failure(new QuickbooksServerMutationError())
      if (!this.state.status.isConnected)
        return Result.failure(
          new QuickbooksError("UNCONFIGURED", "La conexión con QuickBooks no está activa.")
        )
      const invoice = this.state.invoices.find(item => item.orderId === params.orderId)
      return invoice
        ? Result.success(copyInvoice(invoice))
        : Result.failure(new QuickbooksError("NOT_FOUND", "Orden sin factura en QuickBooks."))
    })
  }

  /**
   * Explicit retry of one failed synchronization. It settles like every other mutation: a browser
   * document with an active connection, a malformed identifier, an unknown record and a record
   * that is no longer failed all refuse before the document is touched, so a repeated dispatch can
   * never add a second attempt, a second event or a second record. A confirmed retry advances that
   * same record — one more attempt, the synchronized state, a cleared error summary and the
   * reference of its entity — and appends exactly one event describing it. No invoice or payment
   * is read or written here, and no external service or clock participates.
   */
  retrySynchronization(
    params: RetrySynchronizationParams
  ): Observable<Result<SynchronizationSummary, QuickbooksError>> {
    return settle(() => {
      if (!positiveDecimal(params.synchronizationId))
        return Result.failure(new QuickbooksError("VALIDATION", "Sincronización inválida."))
      if (!this.isBrowser) return Result.failure(new QuickbooksServerMutationError())
      if (!this.state.status.isConnected)
        return Result.failure(
          new QuickbooksError("UNCONFIGURED", "La conexión con QuickBooks no está activa.")
        )
      const stored = this.state.synchronizations.find(item => item.id === params.synchronizationId)
      if (!stored)
        return Result.failure(
          new QuickbooksError("NOT_FOUND", "La sincronización ya no está disponible.")
        )
      if (stored.status !== FAILED_SYNCHRONIZATION)
        return Result.failure(
          new QuickbooksError(
            "INTEGRATION_REJECTED",
            "La sincronización ya está resuelta en QuickBooks."
          )
        )

      const advanced: SynchronizationSummary = {
        ...stored,
        status: "SINCRONIZADO",
        attemptCount: stored.attemptCount + 1,
        lastSynchronizedAt: new Date(RETRIED_AT.getTime()),
        lastErrorSummary: null,
        externalId: stored.externalId ?? this.externalIdFor(stored)
      }
      const eventId = this.nextEventId()
      const event: IntegrationEventSummary = {
        id: eventId,
        eventType: "SYNC",
        entity: advanced.localEntity,
        localId: advanced.localId,
        externalId: advanced.externalId,
        httpMethod: "POST",
        endpoint: endpointFor(advanced.localEntity),
        httpStatus: 200,
        requestId: `req-${eventId}`,
        result: "EXITOSO",
        errorSummary: null,
        payloadSummary: "Synchronization retried",
        occurredAt: new Date(RETRIED_AT.getTime())
      }

      this.state = {
        ...this.state,
        synchronizations: this.state.synchronizations.map(item =>
          item.id === advanced.id ? advanced : item
        ),
        events: [...this.state.events, event]
      }
      return Result.success(copySynchronization(advanced))
    })
  }

  /** Feature-local workbench reads for the later units; not part of the domain contract. */
  readCustomers(): QuickbooksCustomerRow[] {
    return this.state.customers.map(customer => {
      const record = this.state.synchronizations.find(
        item => item.id === customer.synchronizationId
      )
      return { ...customer, synchronization: record ? copySynchronization(record) : null }
    })
  }

  readOrders(): QuickbooksMemoryOrder[] {
    return this.state.orders.map(order => ({ ...order }))
  }

  /**
   * One stored record per customer: a repeated synchronization advances that record instead of
   * appending another one, and the previous failure diagnostics are cleared by the confirmation.
   */
  private applySynchronization(customer: QuickbooksMemoryCustomer): SynchronizationSummary {
    const existing = this.state.synchronizations.find(
      item => item.id === customer.synchronizationId
    )
    const summary: SynchronizationSummary = {
      id: existing?.id ?? this.nextSynchronizationId(),
      localEntity: "CLIENTE",
      localId: String(customer.id),
      quickbooksEntity: "Customer",
      externalId: customerExternalId(customer.id),
      status: "SINCRONIZADO",
      attemptCount: (existing?.attemptCount ?? 0) + 1,
      lastSynchronizedAt: new Date(SYNCHRONIZED_AT.getTime()),
      lastErrorSummary: null
    }
    this.state = {
      ...this.state,
      customers: this.state.customers.map(item =>
        item.id === customer.id ? { ...item, synchronizationId: summary.id } : item
      ),
      synchronizations: existing
        ? this.state.synchronizations.map(item => (item.id === existing.id ? summary : item))
        : [summary, ...this.state.synchronizations]
    }
    return summary
  }

  private nextSynchronizationId(): string {
    const highest = this.state.synchronizations.reduce((current, item) => {
      const value = Number(item.id)
      return Number.isSafeInteger(value) && value > current ? value : current
    }, 0)
    return String(highest + 1)
  }

  /** Deterministic allocation: the highest event the document holds plus one. */
  private nextEventId(): string {
    const highest = this.state.events.reduce((current, item) => {
      const value = Number(item.id)
      return Number.isSafeInteger(value) && value > current ? value : current
    }, 0)
    return String(highest + 1)
  }

  /** The reference of a record's local entity; an entity without one keeps its null reference. */
  private externalIdFor(record: SynchronizationSummary): string | null {
    if (record.localEntity !== "CLIENTE") return null
    const localId = Number(record.localId)
    return positiveInt(localId) ? customerExternalId(localId) : null
  }

  /** Deterministic allocation: the highest receipt the document holds plus one. */
  private nextReceiptId(): number {
    return this.state.invoices.reduce((current, item) => Math.max(current, item.receiptId), 0) + 1
  }
}
