import { describe, expect, it } from "vitest"
import {
  SupportAdminMessageKey,
  supportAdminDetailErrorKey,
  supportAdminInboxErrorKey,
  supportAdminMessage
} from "./support-admin.messages"

// T8/S1 — the staff audience of the support module keeps its copy in this owned catalog: the
// shared `core/i18n` catalog does not grow per feature and the portal keeps its own file.
describe("support admin copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(supportAdminMessage("es", "inbox.title")).toBe("Soporte al cliente")
    expect(supportAdminMessage("en", "inbox.title")).toBe("Customer support")
    expect(supportAdminMessage("es", "detail.title")).toBe("Detalle de atención")
    expect(supportAdminMessage("en", "detail.title")).toBe("Case detail")
    expect(supportAdminMessage("es", "metrics.received")).toBe("Recibidas")
    expect(supportAdminMessage("en", "metrics.received")).toBe("Received")
    expect(supportAdminMessage("en", "common.retry")).toBe("Retry")
  })

  it("resolves the authored placeholders of the copy it interpolates", () => {
    expect(supportAdminMessage("es", "inbox.range", { start: 21, end: 40, total: 45 })).toBe(
      "21–40 de 45 registros"
    )
    expect(supportAdminMessage("en", "inbox.range", { start: 1, end: 20, total: 45 })).toBe(
      "1–20 of 45 records"
    )
    expect(supportAdminMessage("en", "inbox.viewDetailLabel", { id: 17, customer: "ACME" })).toBe(
      "View case 17 detail for ACME"
    )
    expect(supportAdminMessage("es", "common.caseId", { id: 4 })).toBe("Atención #4")
    expect(supportAdminMessage("en", "common.utc", { value: "2026-03-02T09:30:00.000Z" })).toBe(
      "2026-03-02T09:30:00.000Z (UTC)"
    )
    expect(supportAdminMessage("en", "metrics.retry", { label: "Resolved" })).toBe("Retry Resolved")
    // A placeholder supplied by another call site is never rendered as `undefined`.
    expect(supportAdminMessage("en", "inbox.range")).toBe("{start}–{end} of {total} records")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(supportAdminMessage("fr" as never, "common.retry")).toBe("Reintentar")
  })

  it("keeps the English catalog complete for every copy family", () => {
    // Both locales are typed as complete; this pins that the runtime lookup cannot meet a hole.
    const keys: SupportAdminMessageKey[] = [
      "common.stale",
      "common.session",
      "common.requiresResponseYes",
      "metrics.summary",
      "metrics.unverified",
      "metrics.error",
      "inbox.description",
      "inbox.loading",
      "inbox.caption",
      "inbox.colSubject",
      "inbox.customerRetained",
      "inbox.typeError",
      "inbox.emptyTitle",
      "inbox.clearFilters",
      "inbox.unverified",
      "inbox.pagination",
      "detail.description",
      "detail.loading",
      "detail.redactedAuthor",
      "detail.timelineEmptyDescription",
      "detail.forbidden",
      "detail.readError"
    ]
    for (const key of keys) {
      expect(supportAdminMessage("en", key)).not.toBe(supportAdminMessage("es", key))
    }
  })

  it("maps each documented read failure to its own copy key", () => {
    // The store's message is never printed: only the documented code selects the copy.
    expect(supportAdminInboxErrorKey("FORBIDDEN")).toBe("inbox.readForbidden")
    expect(supportAdminInboxErrorKey("UNAUTHENTICATED")).toBe("common.session")
    expect(supportAdminInboxErrorKey("UNAVAILABLE")).toBe("inbox.unavailable")
    expect(supportAdminInboxErrorKey("INVALID_RESPONSE")).toBe("inbox.readError")
    expect(supportAdminInboxErrorKey(undefined)).toBe("inbox.readError")

    expect(supportAdminDetailErrorKey("NOT_FOUND")).toBe("detail.notFound")
    expect(supportAdminDetailErrorKey("FORBIDDEN")).toBe("detail.forbidden")
    expect(supportAdminDetailErrorKey("INVALID_RESPONSE")).toBe("detail.invalidResponse")
    expect(supportAdminDetailErrorKey("VALIDATION")).toBe("detail.invalidId")
    expect(supportAdminDetailErrorKey("UNAVAILABLE")).toBe("detail.unavailable")
    expect(supportAdminDetailErrorKey(undefined)).toBe("detail.readError")
    // The denial is its own message, not the generic read failure and not the session one.
    expect(supportAdminDetailErrorKey("FORBIDDEN")).not.toBe(supportAdminInboxErrorKey("FORBIDDEN"))
  })
})
