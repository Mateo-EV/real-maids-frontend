import { describe, expect, it } from "vitest"
import { portalRequestMessage } from "./portal-requests.messages"

// T4/S1: the request workflow keeps its copy in this owned catalog instead of the shared one.
describe("portal request copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(portalRequestMessage("es", "requests.title")).toBe("Mis solicitudes")
    expect(portalRequestMessage("en", "requests.title")).toBe("My requests")
    expect(portalRequestMessage("es", "common.retry")).toBe("Reintentar")
    expect(portalRequestMessage("en", "common.retry")).toBe("Retry")
  })

  it("interpolates documented placeholders and leaves an unsupplied one literal", () => {
    expect(portalRequestMessage("es", "requests.range", { start: 1, end: 12, total: 12 })).toBe(
      "1–12 de 12 registros"
    )
    expect(portalRequestMessage("en", "requests.range", { start: 0, end: 0, total: 0 })).toBe(
      "0–0 of 0 records"
    )
    expect(portalRequestMessage("es", "requests.viewDetailLabel", { id: 17 })).toBe(
      "Ver detalle de la solicitud 17"
    )
    expect(portalRequestMessage("en", "requests.viewDetailLabel", { id: 17 })).toBe(
      "View request 17 detail"
    )
    // A placeholder supplied by another call site is never rendered as `undefined`.
    expect(portalRequestMessage("en", "requests.range")).toBe("{start}–{end} of {total} records")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(portalRequestMessage("fr" as never, "common.retry")).toBe("Reintentar")
  })
})
