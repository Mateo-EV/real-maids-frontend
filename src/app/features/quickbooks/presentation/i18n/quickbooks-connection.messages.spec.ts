import { describe, expect, it } from "vitest"
import type { QuickbooksErrorCode } from "../../domain/errors/quickbooks.error"
import {
  quickbooksActionErrorKey,
  quickbooksConnectionMessage,
  quickbooksReadErrorKey
} from "./quickbooks-connection.messages"

// T8/S1: the QuickBooks connection screen keeps its copy in this owned catalog, not the shared one.
describe("QuickBooks connection copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(quickbooksConnectionMessage("es", "page.description")).toBe(
      "Estado de la conexión de la empresa con QuickBooks."
    )
    expect(quickbooksConnectionMessage("en", "page.description")).toBe(
      "The company's QuickBooks connection status."
    )
    expect(quickbooksConnectionMessage("es", "state.connected")).toBe("Conectado")
    expect(quickbooksConnectionMessage("en", "state.disconnected")).toBe("Disconnected")
    expect(quickbooksConnectionMessage("es", "action.disconnect")).toBe("Desconectar QuickBooks")
    expect(quickbooksConnectionMessage("en", "action.refresh")).toBe("Refresh status")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    const keys = [
      "page.description",
      "page.loading",
      "page.refreshing",
      "page.stale",
      "page.retry",
      "page.pendingConnect",
      "page.pendingDisconnect",
      "page.actionNotice",
      "card.title",
      "card.connectedDescription",
      "card.disconnectedDescription",
      "card.disconnectedHint",
      "state.connected",
      "state.disconnected",
      "field.company",
      "field.environment",
      "field.realm",
      "field.authorizedBy",
      "field.lastConnected",
      "field.lastSynchronized",
      "field.accessExpires",
      "field.notRecorded",
      "action.refresh",
      "action.connect",
      "action.disconnect"
    ] as const
    for (const key of keys) {
      expect(quickbooksConnectionMessage("en", key)).not.toBe(
        quickbooksConnectionMessage("es", key)
      )
    }
  })

  it("maps every read failure code to its own deterministic key", () => {
    const codes: QuickbooksErrorCode[] = [
      "UNAUTHENTICATED",
      "FORBIDDEN",
      "NETWORK",
      "UNCONFIGURED",
      "NOT_FOUND",
      "VALIDATION",
      "INTEGRATION_REJECTED",
      "INVALID_RESPONSE",
      "UNEXPECTED"
    ]
    const keys = codes.map(quickbooksReadErrorKey)
    expect(new Set(keys).size).toBe(codes.length)
    expect(quickbooksConnectionMessage("en", quickbooksReadErrorKey("FORBIDDEN"))).toBe(
      "You do not have permission to view the QuickBooks connection."
    )
    expect(quickbooksConnectionMessage("es", quickbooksReadErrorKey("UNEXPECTED"))).toBe(
      "Ocurrió un error inesperado al consultar la conexión."
    )
  })

  it("names the refused action for a permission failure and the generic case otherwise", () => {
    expect(quickbooksActionErrorKey("connect", "FORBIDDEN")).toBe("actionError.FORBIDDEN_CONNECT")
    expect(quickbooksActionErrorKey("disconnect", "FORBIDDEN")).toBe(
      "actionError.FORBIDDEN_DISCONNECT"
    )
    expect(quickbooksActionErrorKey("connect", "NETWORK")).toBe("actionError.NETWORK")
    expect(quickbooksActionErrorKey("connect", "INTEGRATION_REJECTED")).toBe(
      "actionError.CONNECT_FAILED"
    )
    expect(quickbooksActionErrorKey("disconnect", "INTEGRATION_REJECTED")).toBe(
      "actionError.DISCONNECT_FAILED"
    )
    expect(
      quickbooksConnectionMessage("en", quickbooksActionErrorKey("connect", "FORBIDDEN"))
    ).toBe("You do not have permission to connect QuickBooks.")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(quickbooksConnectionMessage("fr" as never, "page.retry")).toBe("Reintentar")
  })
})
