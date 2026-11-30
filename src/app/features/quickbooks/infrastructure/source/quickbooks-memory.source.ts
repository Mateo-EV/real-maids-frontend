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
  SynchronizationQuery
} from "../../domain/params/quickbooks.params"
import {
  copyEvent,
  copyInvoice,
  copyStatus,
  copySynchronization,
  createQuickbooksMemoryState,
  disconnectedStatus,
  connectedStatus,
  QuickbooksMemoryCustomer,
  QuickbooksMemoryOrder,
  QuickbooksMemoryState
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

  /** Feature-local workbench reads for the later units; not part of the domain contract. */
  readCustomers(): QuickbooksMemoryCustomer[] {
    return this.state.customers.map(customer => ({ ...customer }))
  }

  readOrders(): QuickbooksMemoryOrder[] {
    return this.state.orders.map(order => ({ ...order }))
  }
}
