import { inject, Injectable } from "@angular/core"
import { of } from "rxjs"
import { Result } from "@/app/shared/utils/result"
import { QuickbooksRepository } from "../../domain/repositories/quickbooks.repository"
import { QuickbooksPendingActionError } from "../errors/quickbooks-pending-action.error"
import { QuickbooksMemorySource } from "../source/quickbooks-memory.source"

/** The domain contract reads and the connection state settle against the feature's memory document. */
@Injectable()
export class QuickbooksRepositoryImpl implements QuickbooksRepository {
  private readonly source = inject(QuickbooksMemorySource)

  getStatus() {
    return this.source.getStatus()
  }

  disconnect() {
    return this.source.disconnect()
  }

  getOrderInvoice(params: Parameters<QuickbooksRepository["getOrderInvoice"]>[0]) {
    return this.source.getOrderInvoice(params)
  }

  getSynchronizations(query: Parameters<QuickbooksRepository["getSynchronizations"]>[0]) {
    return this.source.getSynchronizations(query)
  }

  getEvents(query: Parameters<QuickbooksRepository["getEvents"]>[0]) {
    return this.source.getEvents(query)
  }

  synchronizeCustomer(params: Parameters<QuickbooksRepository["synchronizeCustomer"]>[0]) {
    return this.source.synchronizeCustomer(params)
  }

  invoiceOrder(params: Parameters<QuickbooksRepository["invoiceOrder"]>[0]) {
    return this.source.invoiceOrder(params)
  }

  refreshOrderPayment(params: Parameters<QuickbooksRepository["refreshOrderPayment"]>[0]) {
    return this.source.refreshOrderPayment(params)
  }

  retrySynchronization(params: Parameters<QuickbooksRepository["retrySynchronization"]>[0]) {
    return this.source.retrySynchronization(params)
  }

  // The authorization request stays a contained refusal: this module never redirects to a provider.
  requestAuthorization() {
    return of(Result.failure(new QuickbooksPendingActionError("requestAuthorization")))
  }
}
