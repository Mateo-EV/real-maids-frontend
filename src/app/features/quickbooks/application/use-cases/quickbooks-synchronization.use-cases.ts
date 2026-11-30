import { inject, Injectable } from "@angular/core"
import { QUICKBOOKS_CUSTOMERS } from "../ports/quickbooks-customers.port"
import { QUICKBOOKS_REPOSITORY } from "../../domain/repositories/quickbooks.repository"
import { SynchronizeCustomerParams } from "../../domain/params/quickbooks.params"

/** Stateless named action: the feature-local customer directory of the memory document. */
@Injectable()
export class ListQuickbooksCustomersUseCase {
  private readonly directory = inject(QUICKBOOKS_CUSTOMERS)

  execute() {
    return this.directory.readCustomers()
  }
}

/** Stateless named action: customer synchronization is a confirmed domain operation. */
@Injectable()
export class SynchronizeQuickbooksCustomerUseCase {
  private readonly repository = inject(QUICKBOOKS_REPOSITORY)

  execute(params: SynchronizeCustomerParams) {
    return this.repository.synchronizeCustomer(params)
  }
}
