import { InjectionToken } from "@angular/core"
import { Observable } from "rxjs"
import { PaginationResponse } from "@/app/shared/pagination/pagination.response"
import { Result } from "@/app/shared/utils/result"
import { OrderStatus } from "../entities/order-status.entity"
import {
  OrderEvidenceImage,
  OrderEvidenceKind,
  OrderEvidenceSummary
} from "../entities/order-evidence.entity"
import { Quote } from "../entities/quote.entity"
import { QuoteLine } from "../entities/quote-line.entity"
import { ReschedulingReason } from "../entities/rescheduling-reason.entity"
import { ServiceContract } from "../entities/service-contract.entity"
import { OperationsError } from "../errors/operations.error"
import {
  AgendaEntry,
  AssignmentsAvailability,
  ReschedulingReasonSummary,
  ServiceOrderDetail,
  ServiceOrderSummary,
  ServiceRequestSummary
} from "../models/operations-read.models"
import {
  AgendaQuery,
  AssignmentsAvailabilityParams,
  CancelServiceRequestParams,
  ChangeOrderStatusParams,
  CreateOrderStatusParams,
  CreateQuoteLineParams,
  CreateQuoteParams,
  CreateReschedulingReasonParams,
  CreateServiceContractParams,
  CreateServiceOrderParams,
  CreateServiceRequestParams,
  QuoteQuery,
  ReplaceServiceAssignmentsParams,
  ScheduleServiceOrderParams,
  ServiceContractQuery,
  ServiceOrderQuery,
  ServiceRequestQuery,
  UpdateOrderStatusParams,
  UpdateQuoteLineParams,
  UpdateQuoteParams,
  UpdateReschedulingReasonParams,
  UpdateServiceContractParams,
  UpdateServiceOrderParams,
  UpdateServiceRequestParams
} from "../params/operations.params"

export interface OperationsRepository {
  // Confirmed capabilities; response projections are distinct from SQL snapshots.
  getRequests(
    query: ServiceRequestQuery
  ): Observable<Result<PaginationResponse<ServiceRequestSummary>, OperationsError>>
  getRequest(id: number): Observable<Result<ServiceRequestSummary, OperationsError>>
  createRequest(
    params: CreateServiceRequestParams
  ): Observable<Result<ServiceRequestSummary, OperationsError>>
  updateRequest(
    id: number,
    params: UpdateServiceRequestParams
  ): Observable<Result<ServiceRequestSummary, OperationsError>>
  cancelRequest(
    id: number,
    params: CancelServiceRequestParams
  ): Observable<Result<ServiceRequestSummary, OperationsError>>
  getOrders(
    query: ServiceOrderQuery
  ): Observable<Result<PaginationResponse<ServiceOrderSummary>, OperationsError>>
  getOrder(id: number): Observable<Result<ServiceOrderDetail, OperationsError>>
  // T4 read capability lives in `OrderEvidenceRepository` below: metadata and bytes are separate
  // private documents, so the port keeps them in their own contract instead of widening every
  // existing order binding.
  createOrder(
    params: CreateServiceOrderParams
  ): Observable<Result<ServiceOrderDetail, OperationsError>>
  updateOrder(
    id: number,
    params: UpdateServiceOrderParams
  ): Observable<Result<ServiceOrderDetail, OperationsError>>
  changeOrderStatus(
    id: number,
    params: ChangeOrderStatusParams,
    evidence?: File | null
  ): Observable<Result<ServiceOrderDetail, OperationsError>>
  scheduleOrder(
    id: number,
    params: ScheduleServiceOrderParams
  ): Observable<Result<ServiceOrderSummary, OperationsError>>
  replaceAssignments(
    id: number,
    params: ReplaceServiceAssignmentsParams
  ): Observable<Result<ServiceOrderSummary, OperationsError>>
  // T2/S3–S5 narrow blocking read of the order's own scheduled window. It answers only whether each
  // candidate is blocked there; it never reads `GET /api/ausencias` and never exposes a reason.
  getAssignmentsAvailability(
    id: number,
    params: AssignmentsAvailabilityParams
  ): Observable<Result<AssignmentsAvailability, OperationsError>>
  getAgenda(query: AgendaQuery): Observable<Result<AgendaEntry[], OperationsError>>
  /**
   * T3/S2 — the customer portal's own weekly window (`GET /api/agenda/propia`). The backend derives
   * the customer from the authenticated account, so only the range travels; the returned staff list
   * is intentionally empty and this contract never asks for a customer, staff or filter parameter.
   */
  getOwnAgenda(query: AgendaQuery): Observable<Result<AgendaEntry[], OperationsError>>
  getActiveReschedulingReasons(): Observable<Result<ReschedulingReasonSummary[], OperationsError>>

  // Proposed quote/contract/catalog capabilities; children stay under their parent.
  getQuotes(query: QuoteQuery): Observable<Result<PaginationResponse<Quote>, OperationsError>>
  getQuote(id: number): Observable<Result<Quote, OperationsError>>
  createQuote(params: CreateQuoteParams): Observable<Result<Quote, OperationsError>>
  updateQuote(id: number, params: UpdateQuoteParams): Observable<Result<Quote, OperationsError>>
  getQuoteLines(quoteId: number): Observable<Result<QuoteLine[], OperationsError>>
  createQuoteLine(
    quoteId: number,
    params: CreateQuoteLineParams
  ): Observable<Result<QuoteLine, OperationsError>>
  updateQuoteLine(
    quoteId: number,
    id: number,
    params: UpdateQuoteLineParams
  ): Observable<Result<QuoteLine, OperationsError>>
  getContracts(
    query: ServiceContractQuery
  ): Observable<Result<PaginationResponse<ServiceContract>, OperationsError>>
  getContract(id: number): Observable<Result<ServiceContract, OperationsError>>
  createContract(
    params: CreateServiceContractParams
  ): Observable<Result<ServiceContract, OperationsError>>
  updateContract(
    id: number,
    params: UpdateServiceContractParams
  ): Observable<Result<ServiceContract, OperationsError>>
  getOrderStatuses(): Observable<Result<OrderStatus[], OperationsError>>
  createOrderStatus(
    params: CreateOrderStatusParams
  ): Observable<Result<OrderStatus, OperationsError>>
  updateOrderStatus(
    id: number,
    params: UpdateOrderStatusParams
  ): Observable<Result<OrderStatus, OperationsError>>
  getReschedulingReasons(): Observable<Result<ReschedulingReason[], OperationsError>>
  createReschedulingReason(
    params: CreateReschedulingReasonParams
  ): Observable<Result<ReschedulingReason, OperationsError>>
  updateReschedulingReason(
    id: number,
    params: UpdateReschedulingReasonParams
  ): Observable<Result<ReschedulingReason, OperationsError>>
}

/**
 * T4/S1/S3 — authorized photo-evidence reads of one order.
 *
 * Same order scope and same `ORDEN_LEER` authority as `GET /api/ordenes/{id}`; the bytes are fetched
 * through the authenticated client and never referenced by a public URL. It stays its own port
 * because the storage-free contract (no key, path, checksum or filename in the payload) is a distinct
 * boundary, and because reading orders does not imply reading the work photos. The single root
 * implementation owns both capabilities, so the repository token requires the pair.
 */
export interface OrderEvidenceRepository {
  getOrderEvidence(id: number): Observable<Result<readonly OrderEvidenceSummary[], OperationsError>>
  getOrderEvidenceImage(
    id: number,
    kind: OrderEvidenceKind
  ): Observable<Result<OrderEvidenceImage, OperationsError>>
}

export const OPERATIONS_REPOSITORY = new InjectionToken<
  OperationsRepository & OrderEvidenceRepository
>("operations.repository")
