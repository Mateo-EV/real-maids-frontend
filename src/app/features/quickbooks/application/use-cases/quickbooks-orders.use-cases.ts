import { inject, Injectable } from "@angular/core"
import { QUICKBOOKS_ORDERS } from "../ports/quickbooks-orders.port"
import { QUICKBOOKS_REPOSITORY } from "../../domain/repositories/quickbooks.repository"
import { QuickbooksOrderParams } from "../../domain/params/quickbooks.params"

/** Stateless named action: the feature-local order directory of the memory document. */
@Injectable()
export class ListQuickbooksOrdersUseCase {
  private readonly directory = inject(QUICKBOOKS_ORDERS)

  execute() {
    return this.directory.readOrders()
  }
}

/** Stateless named action: invoicing an order is a confirmed domain operation. */
@Injectable()
export class InvoiceQuickbooksOrderUseCase {
  private readonly repository = inject(QUICKBOOKS_REPOSITORY)

  execute(params: QuickbooksOrderParams) {
    return this.repository.invoiceOrder(params)
  }
}

/** Stateless named action: the confirmed invoice read projection of an order. */
@Injectable()
export class GetQuickbooksOrderInvoiceUseCase {
  private readonly repository = inject(QUICKBOOKS_REPOSITORY)

  execute(params: QuickbooksOrderParams) {
    return this.repository.getOrderInvoice(params)
  }
}

/**
 * Stateless named action: the explicit payment consultation of an invoice. It forwards the
 * confirmed `refreshOrderPayment` operation, so the repository stays the only path to the
 * document and nothing re-reads a payment state by itself.
 */
@Injectable()
export class RefreshQuickbooksOrderPaymentUseCase {
  private readonly repository = inject(QUICKBOOKS_REPOSITORY)

  execute(params: QuickbooksOrderParams) {
    return this.repository.refreshOrderPayment(params)
  }
}
