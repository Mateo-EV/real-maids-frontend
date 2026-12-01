import { describe, expect, it } from "vitest"
import { portalServiceMessage } from "./portal-services.messages"

// T4/S1: the service workflow keeps its copy in this owned catalog instead of the shared one.
describe("portal service copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(portalServiceMessage("es", "services.title")).toBe("Mis servicios")
    expect(portalServiceMessage("en", "services.title")).toBe("My services")
    expect(portalServiceMessage("es", "common.retry")).toBe("Reintentar")
    expect(portalServiceMessage("en", "common.retry")).toBe("Retry")
    expect(portalServiceMessage("es", "service.sectionStaff")).toBe("Equipo asignado")
    expect(portalServiceMessage("en", "service.sectionStaff")).toBe("Assigned team")
  })

  it("interpolates documented placeholders and leaves an unsupplied one literal", () => {
    expect(portalServiceMessage("es", "services.range", { start: 1, end: 12, total: 12 })).toBe(
      "1–12 de 12 registros"
    )
    expect(portalServiceMessage("en", "services.range", { start: 0, end: 0, total: 0 })).toBe(
      "0–0 of 0 records"
    )
    expect(portalServiceMessage("es", "services.viewDetailLabel", { id: 17 })).toBe(
      "Ver detalle del servicio 17"
    )
    expect(portalServiceMessage("en", "services.viewDetailLabel", { id: 17 })).toBe(
      "View service 17 detail"
    )
    // A placeholder supplied by another call site is never rendered as `undefined`.
    expect(portalServiceMessage("en", "services.range")).toBe("{start}–{end} of {total} records")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(portalServiceMessage("fr" as never, "common.retry")).toBe("Reintentar")
  })
})
