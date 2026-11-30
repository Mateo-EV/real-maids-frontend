import { QuickbooksError } from "../../domain/errors/quickbooks.error"

/**
 * Repository actions this unit deliberately leaves unwired: the connection, the customer and
 * order synchronization/invoicing, the invoice and payment reads settle in memory, while the
 * authorization request and the explicit retry are later units.
 */
export type QuickbooksPendingAction =
  "requestAuthorization" | "synchronizeCustomer" | "retrySynchronization"

/** Contained refusal: the caller keeps the confirmed error contract and no side effect happens. */
export class QuickbooksPendingActionError extends QuickbooksError {
  constructor(readonly action: QuickbooksPendingAction) {
    super("UNCONFIGURED", "Acción de QuickBooks no disponible.")
  }
}
