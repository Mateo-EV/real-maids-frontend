import { InjectionToken } from "@angular/core"
import { SynchronizationSummary } from "../../domain/models/quickbooks.models"

/**
 * Feature-local customer directory of the in-memory document. The confirmed backend contract
 * has no customer listing, so this projection belongs to the feature instead of the domain
 * repository: it reads the synthetic customers and the synchronization record each one holds.
 */
export interface QuickbooksCustomerRow {
  id: number
  name: string
  email: string | null
  document: string | null
  /** Null until a synchronization record exists for this customer. */
  synchronizationId: string | null
  /** The stored record, as supplied: never an inferred state or a created field. */
  synchronization: SynchronizationSummary | null
}

export interface QuickbooksCustomerDirectory {
  readCustomers(): QuickbooksCustomerRow[]
}

export const QUICKBOOKS_CUSTOMERS = new InjectionToken<QuickbooksCustomerDirectory>(
  "quickbooks.customers"
)
