import { QuickbooksError } from "../../domain/errors/quickbooks.error"

/**
 * Repository actions this unit deliberately leaves unwired: the connection, history and
 * invoice reads settle in memory, while synchronization, invoicing and retry are later units.
 */
export type QuickbooksPendingAction =
  | "requestAuthorization"
  | "synchronizeCustomer"
  | "invoiceOrder"
  | "refreshOrderPayment"
  | "retrySynchronization"

/** Contained refusal: the caller keeps the confirmed error contract and no side effect happens. */
export class QuickbooksPendingActionError extends QuickbooksError {
  constructor(readonly action: QuickbooksPendingAction) {
    super("UNCONFIGURED", "Acción de QuickBooks no disponible.")
  }
}
