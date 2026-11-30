import { QuickbooksError } from "../../domain/errors/quickbooks.error"

/**
 * Connecting and disconnecting own the browser document. Server rendering only reads it, so a
 * mutation requested there fails closed with the confirmed error contract and changes nothing.
 */
export class QuickbooksServerMutationError extends QuickbooksError {
  constructor() {
    super("UNCONFIGURED", "La conexión de QuickBooks se administra en el navegador.")
  }
}
