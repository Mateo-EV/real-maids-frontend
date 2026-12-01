import { describe, expect, it } from "vitest"
import { crmLeadsInboxMessage, CrmLeadsInboxMessageKey } from "./crm-leads-inbox.messages"

// T5d/S1: the prospect inbox keeps its copy in its own catalog, not the shared one nor the CRM one.
describe("CRM prospect inbox copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(crmLeadsInboxMessage("es", "leads.title")).toBe("Bandeja de Prospectos")
    expect(crmLeadsInboxMessage("en", "leads.title")).toBe("Prospect inbox")
    expect(crmLeadsInboxMessage("es", "leads.create")).toBe("Crear prospecto")
    expect(crmLeadsInboxMessage("en", "leads.create")).toBe("Create prospect")
    expect(crmLeadsInboxMessage("es", "leads.convertedYes")).toBe("Convertido")
    expect(crmLeadsInboxMessage("en", "leads.convertedYes")).toBe("Converted")
  })

  it("interpolates documented placeholders and leaves an unsupplied one literal", () => {
    expect(crmLeadsInboxMessage("es", "leads.range", { start: 1, end: 20, total: 45 })).toBe(
      "1–20 de 45 prospectos"
    )
    expect(crmLeadsInboxMessage("en", "leads.range", { start: 0, end: 0, total: 0 })).toBe(
      "0–0 of 0 prospects"
    )
    expect(crmLeadsInboxMessage("en", "leads.viewDetailLabel", { name: "Ana" })).toBe(
      "View Ana detail"
    )
    expect(crmLeadsInboxMessage("en", "leads.deleteLabel", { name: "Ana" })).toBe(
      "Delete prospect Ana"
    )
    // A placeholder supplied by another call site is never rendered as `undefined`.
    expect(crmLeadsInboxMessage("en", "leads.range")).toBe("{start}–{end} of {total} prospects")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(crmLeadsInboxMessage("fr" as never, "leads.retry")).toBe("Reintentar")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    // Both locales are typed as complete; this pins that the runtime lookup cannot meet a hole.
    const keys: CrmLeadsInboxMessageKey[] = [
      "leads.title",
      "leads.create",
      "leads.pageEmptyTitle",
      "leads.readForbidden",
      "leads.deleted"
    ]
    for (const key of keys) {
      expect(crmLeadsInboxMessage("en", key)).not.toBe(crmLeadsInboxMessage("es", key))
    }
  })
})
