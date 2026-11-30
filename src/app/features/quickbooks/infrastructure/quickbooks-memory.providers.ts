import { EnvironmentProviders, makeEnvironmentProviders } from "@angular/core"
import { QUICKBOOKS_CONNECTION } from "../application/ports/quickbooks-connection.port"
import { QUICKBOOKS_CUSTOMERS } from "../application/ports/quickbooks-customers.port"
import { QUICKBOOKS_ORDERS } from "../application/ports/quickbooks-orders.port"
import {
  ConnectQuickbooksUseCase,
  DisconnectQuickbooksUseCase,
  GetQuickbooksStatusUseCase
} from "../application/use-cases/quickbooks-connection.use-cases"
import {
  ListQuickbooksCustomersUseCase,
  SynchronizeQuickbooksCustomerUseCase
} from "../application/use-cases/quickbooks-synchronization.use-cases"
import {
  GetQuickbooksOrderInvoiceUseCase,
  InvoiceQuickbooksOrderUseCase,
  ListQuickbooksOrdersUseCase,
  RefreshQuickbooksOrderPaymentUseCase
} from "../application/use-cases/quickbooks-orders.use-cases"
import {
  ListQuickbooksEventsUseCase,
  ListQuickbooksSynchronizationsUseCase,
  RetryQuickbooksSynchronizationUseCase
} from "../application/use-cases/quickbooks-history.use-cases"
import { QUICKBOOKS_REPOSITORY } from "../domain/repositories/quickbooks.repository"
import { QuickbooksRepositoryImpl } from "./repositories/quickbooks.repository-impl"
import { QuickbooksMemorySource } from "./source/quickbooks-memory.source"

/**
 * Feature-scoped composition: one mutable memory document per injector, no root provider and no
 * transport, storage or session dependency. The lazy QuickBooks route installs it in a later unit.
 */
export function provideQuickbooksMemory(): EnvironmentProviders {
  return makeEnvironmentProviders([
    QuickbooksMemorySource,
    QuickbooksRepositoryImpl,
    { provide: QUICKBOOKS_REPOSITORY, useExisting: QuickbooksRepositoryImpl },
    { provide: QUICKBOOKS_CONNECTION, useExisting: QuickbooksMemorySource },
    { provide: QUICKBOOKS_CUSTOMERS, useExisting: QuickbooksMemorySource },
    { provide: QUICKBOOKS_ORDERS, useExisting: QuickbooksMemorySource },
    GetQuickbooksStatusUseCase,
    DisconnectQuickbooksUseCase,
    ConnectQuickbooksUseCase,
    ListQuickbooksCustomersUseCase,
    SynchronizeQuickbooksCustomerUseCase,
    ListQuickbooksOrdersUseCase,
    InvoiceQuickbooksOrderUseCase,
    GetQuickbooksOrderInvoiceUseCase,
    RefreshQuickbooksOrderPaymentUseCase,
    ListQuickbooksSynchronizationsUseCase,
    ListQuickbooksEventsUseCase,
    RetryQuickbooksSynchronizationUseCase
  ])
}
