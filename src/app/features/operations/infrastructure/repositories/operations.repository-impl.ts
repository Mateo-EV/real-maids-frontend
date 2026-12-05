import { inject, Injectable } from "@angular/core"
import { of } from "rxjs"
import { Result } from "@/app/shared/utils/result"
import { OperationsError } from "../../domain/errors/operations.error"
import {
  OrderEvidenceRepository,
  OperationsRepository
} from "../../domain/repositories/operations.repository"
import { ServiceRequestsHttpSource } from "../source/service-requests-http.source"
import { ServiceOrdersHttpSource } from "../source/service-orders-http.source"
import { AgendaHttpSource } from "../source/agenda-http.source"

const unsupported = () =>
  of(Result.failure(new OperationsError("UNSUPPORTED", "Operación no disponible.")))

@Injectable({ providedIn: "root" })
export class OperationsRepositoryImpl implements OperationsRepository {
  private readonly source = inject(ServiceRequestsHttpSource)
  private readonly orders = inject(ServiceOrdersHttpSource)
  private readonly agenda = inject(AgendaHttpSource)

  getRequests: OperationsRepository["getRequests"] = query => this.source.getRequests(query)
  getRequest: OperationsRepository["getRequest"] = id => this.source.getRequest(id)

  // Confirmed capabilities remain unwired until their separate implementation slices.
  createRequest: OperationsRepository["createRequest"] = params => this.source.createRequest(params)
  updateRequest: OperationsRepository["updateRequest"] = (id, params) =>
    this.source.updateRequest(id, params)
  cancelRequest: OperationsRepository["cancelRequest"] = (id, params) =>
    this.source.cancelRequest(id, params)
  getOrders: OperationsRepository["getOrders"] = query => this.orders.getOrders(query)
  getOrder: OperationsRepository["getOrder"] = id => this.orders.getOrder(id)
  getOrderEvidence: OrderEvidenceRepository["getOrderEvidence"] = id =>
    this.orders.getOrderEvidence(id)
  getOrderEvidenceImage: OrderEvidenceRepository["getOrderEvidenceImage"] = (id, kind) =>
    this.orders.getOrderEvidenceImage(id, kind)
  createOrder: OperationsRepository["createOrder"] = params => this.orders.createOrder(params)
  updateOrder: OperationsRepository["updateOrder"] = unsupported
  changeOrderStatus: OperationsRepository["changeOrderStatus"] = (id, params, evidence) =>
    this.orders.changeOrderStatus(id, params, evidence ?? null)
  scheduleOrder: OperationsRepository["scheduleOrder"] = (id, params) =>
    this.orders.scheduleOrder(id, params)
  replaceAssignments: OperationsRepository["replaceAssignments"] = (id, params) =>
    this.orders.replaceAssignments(id, params)
  // T2/S3–S5 order-scoped blocking read, behind the same root implementation/token.
  getAssignmentsAvailability: OperationsRepository["getAssignmentsAvailability"] = (id, params) =>
    this.orders.getAssignmentsAvailability(id, params)
  getAgenda: OperationsRepository["getAgenda"] = query => this.agenda.getAgenda(query)
  // T3/S2 customer-own window, forwarded through the same root source/token.
  getOwnAgenda: OperationsRepository["getOwnAgenda"] = query => this.agenda.getOwnAgenda(query)
  getActiveReschedulingReasons: OperationsRepository["getActiveReschedulingReasons"] = () =>
    this.orders.getActiveReschedulingReasons()

  // Proposed contracts do not establish HTTP endpoints.
  getQuotes: OperationsRepository["getQuotes"] = unsupported
  getQuote: OperationsRepository["getQuote"] = unsupported
  createQuote: OperationsRepository["createQuote"] = unsupported
  updateQuote: OperationsRepository["updateQuote"] = unsupported
  getQuoteLines: OperationsRepository["getQuoteLines"] = unsupported
  createQuoteLine: OperationsRepository["createQuoteLine"] = unsupported
  updateQuoteLine: OperationsRepository["updateQuoteLine"] = unsupported
  getContracts: OperationsRepository["getContracts"] = unsupported
  getContract: OperationsRepository["getContract"] = unsupported
  createContract: OperationsRepository["createContract"] = unsupported
  updateContract: OperationsRepository["updateContract"] = unsupported
  getOrderStatuses: OperationsRepository["getOrderStatuses"] = unsupported
  createOrderStatus: OperationsRepository["createOrderStatus"] = unsupported
  updateOrderStatus: OperationsRepository["updateOrderStatus"] = unsupported
  getReschedulingReasons: OperationsRepository["getReschedulingReasons"] = unsupported
  createReschedulingReason: OperationsRepository["createReschedulingReason"] = unsupported
  updateReschedulingReason: OperationsRepository["updateReschedulingReason"] = unsupported
}
