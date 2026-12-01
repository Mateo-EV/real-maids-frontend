import { describe, expect, it } from "vitest"
import { portalSupportMessage } from "./portal-support.messages"

// T4/S1: the support workflow keeps its copy in this owned catalog instead of the shared one.
describe("portal support copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(portalSupportMessage("es", "support.title")).toBe("Soporte")
    expect(portalSupportMessage("en", "support.title")).toBe("Support")
    expect(portalSupportMessage("es", "detail.title")).toBe("Detalle de atención")
    expect(portalSupportMessage("en", "detail.title")).toBe("Case detail")
    expect(portalSupportMessage("en", "common.retry")).toBe("Retry")
  })

  it("interpolates documented placeholders and leaves an unsupplied one literal", () => {
    expect(portalSupportMessage("es", "support.range", { start: 1, end: 12, total: 12 })).toBe(
      "1–12 de 12 registros"
    )
    expect(portalSupportMessage("en", "support.range", { start: 0, end: 0, total: 0 })).toBe(
      "0–0 of 0 records"
    )
    expect(portalSupportMessage("es", "support.viewDetailLabel", { id: 17 })).toBe(
      "Ver detalle de la atención 17"
    )
    expect(portalSupportMessage("en", "support.viewDetailLabel", { id: 17 })).toBe(
      "View case 17 detail"
    )
    expect(portalSupportMessage("en", "support.mobileId", { id: 4 })).toBe("Case #4")
    // A placeholder supplied by another call site is never rendered as `undefined`.
    expect(portalSupportMessage("en", "support.range")).toBe("{start}–{end} of {total} records")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(portalSupportMessage("fr" as never, "common.retry")).toBe("Reintentar")
  })
})
