import { describe, expect, it } from "vitest"
import {
  IamSessionsMessageKey,
  iamSessionRevokeErrorKey,
  iamSessionsMessage
} from "./iam-sessions.messages"

// T6d/S1: the IAM sessions flow keeps its copy in this flow-owned catalog, not in the shared
// `core/i18n` one. Spanish is the source; English must be complete for every key.
describe("IAM sessions copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(iamSessionsMessage("es", "sessions.title")).toBe("Sesiones por usuario")
    expect(iamSessionsMessage("en", "sessions.title")).toBe("Sessions by user")
    expect(iamSessionsMessage("es", "dialog.title")).toBe("Cerrar sesión")
    expect(iamSessionsMessage("en", "dialog.title")).toBe("Close session")
    expect(iamSessionsMessage("es", "sessions.range", { start: 1, end: 5, total: 7 })).toBe(
      "Mostrando 1–5 de 7 usuarios filtrados"
    )
    expect(iamSessionsMessage("en", "sessions.range", { start: 1, end: 5, total: 7 })).toBe(
      "Showing 1–5 of 7 filtered users"
    )
  })

  it("resolves the placeholders the components interpolate", () => {
    expect(iamSessionsMessage("en", "sessions.count", { count: 9 })).toBe("9 sessions")
    expect(iamSessionsMessage("es", "sessions.count", { count: 9 })).toBe("9 sesiones")
    expect(iamSessionsMessage("en", "sessions.detailRetry", { name: "Ana" })).toBe(
      "Retry Ana's connections"
    )
    expect(iamSessionsMessage("es", "sessions.detailRefresh", { name: "Ana" })).toBe(
      "Actualizar conexiones de Ana"
    )
    expect(
      iamSessionsMessage("en", "sessions.revokeLabel", { name: "Ana", device: "Chrome" })
    ).toBe("Close Ana's session on Chrome")
    expect(iamSessionsMessage("es", "sessions.toastRevoked", { name: "Ana" })).toBe(
      "Sesión de Ana cerrada"
    )
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    expect(iamSessionsMessage("en", "sessions.count")).toBe("{count} sessions")
    expect(iamSessionsMessage("en", "sessions.range", { start: 1 })).toBe(
      "Showing 1–{end} of {total} filtered users"
    )
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(iamSessionsMessage("fr" as never, "sessions.verifyAction")).toBe("Consultar sesiones")
  })

  it("maps only the documented revocation codes to copy keys", () => {
    expect(iamSessionRevokeErrorKey("CURRENT_SESSION")).toBe("dialog.errorCurrentSession")
    expect(iamSessionRevokeErrorKey("SESSION_NOT_FOUND")).toBe("dialog.errorSessionNotFound")
    expect(iamSessionRevokeErrorKey("VALIDATION")).toBe("dialog.errorValidation")
    expect(iamSessionRevokeErrorKey("FORBIDDEN")).toBe("dialog.errorForbidden")
    expect(iamSessionRevokeErrorKey("UNAUTHENTICATED")).toBe("dialog.errorUnauthenticated")
    expect(iamSessionRevokeErrorKey("NETWORK")).toBe("dialog.errorUnexpected")
    expect(iamSessionRevokeErrorKey("UNEXPECTED")).toBe("dialog.errorUnexpected")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    const keys: IamSessionsMessageKey[] = [
      "sessions.title",
      "sessions.description",
      "sessions.searchLabel",
      "sessions.searchPlaceholder",
      "sessions.presenceLabel",
      "sessions.presenceAll",
      "sessions.presenceWith",
      "sessions.noSessions",
      "sessions.loading",
      "sessions.errorTitle",
      "sessions.errorDescription",
      "sessions.errorStale",
      "sessions.errorRetry",
      "sessions.unverified",
      "sessions.verifyAction",
      "sessions.refreshing",
      "sessions.count",
      "sessions.detailLoading",
      "sessions.detailRefreshing",
      "sessions.detailErrorTitle",
      "sessions.detailStale",
      "sessions.detailRetry",
      "sessions.detailRefresh",
      "sessions.currentBadge",
      "sessions.currentHelp",
      "sessions.revokeAction",
      "sessions.revokeLabel",
      "sessions.ip",
      "sessions.start",
      "sessions.expiry",
      "sessions.emptyDetail",
      "sessions.detailUnverified",
      "sessions.emptyTitle",
      "sessions.emptyDescription",
      "sessions.range",
      "sessions.paginationLabel",
      "sessions.toastRevoked",
      "dialog.title",
      "dialog.description",
      "dialog.question",
      "dialog.errorTitle",
      "dialog.cancel",
      "dialog.pending",
      "dialog.confirm",
      "dialog.busy",
      "dialog.errorCurrentSession",
      "dialog.errorSessionNotFound",
      "dialog.errorValidation",
      "dialog.errorForbidden",
      "dialog.errorUnauthenticated",
      "dialog.errorUnexpected"
    ]
    for (const key of keys) {
      const english = iamSessionsMessage("en", key)
      expect(english.length).toBeGreaterThan(0)
      expect(english).not.toBe(key)
      expect(english).not.toBe(iamSessionsMessage("es", key))
    }
  })
})
