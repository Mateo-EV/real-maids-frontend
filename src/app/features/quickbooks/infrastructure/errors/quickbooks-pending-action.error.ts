import { QuickbooksError } from "../../domain/errors/quickbooks.error"

/**
 * Repository actions this unit deliberately leaves unwired: every connection, synchronization,
 * invoicing, invoice read, payment consultation, retry and history read settles in memory, while
 * the authorization request stays a contained refusal because it would need a redirect.
 */
export type QuickbooksPendingAction = "requestAuthorization"

/** Contained refusal: the caller keeps the confirmed error contract and no side effect happens. */
export class QuickbooksPendingActionError extends QuickbooksError {
  constructor(readonly action: QuickbooksPendingAction) {
    super("UNCONFIGURED", "Acción de QuickBooks no disponible.")
  }
}
