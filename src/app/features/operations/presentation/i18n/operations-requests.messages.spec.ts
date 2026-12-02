import { describe, expect, it } from "vitest"
import { operationsRequestMessage } from "./operations-requests.messages"

// T7b/S1: the request list/detail keep their copy in this owned catalog, not the shared one.
describe("operations request copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(operationsRequestMessage("es", "requests.title")).toBe("Solicitudes internas")
    expect(operationsRequestMessage("en", "requests.title")).toBe("Internal requests")
    expect(operationsRequestMessage("es", "request.title")).toBe("Detalle de solicitud")
    expect(operationsRequestMessage("en", "request.title")).toBe("Request detail")
  })

  it("interpolates documented placeholders and leaves an unsupplied one literal", () => {
    expect(operationsRequestMessage("es", "requests.range", { start: 1, end: 20, total: 45 })).toBe(
      "1–20 de 45 registros"
    )
    expect(operationsRequestMessage("en", "requests.range", { start: 1, end: 20, total: 45 })).toBe(
      "1–20 of 45 records"
    )
    expect(operationsRequestMessage("en", "requests.mobileId", { id: 17 })).toBe("Request #17")
    expect(
      operationsRequestMessage("es", "requests.viewDetailLabel", {
        id: 17,
        customer: "Cliente"
      })
    ).toBe("Ver detalle de la solicitud 17 de Cliente")
    expect(
      operationsRequestMessage("en", "requests.viewDetailLabel", {
        id: 17,
        customer: "Cliente"
      })
    ).toBe("View detail of request 17 from Cliente")
    // A placeholder supplied by another call site is never rendered as `undefined`.
    expect(operationsRequestMessage("en", "requests.range")).toBe(
      "{start}–{end} of {total} records"
    )
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(operationsRequestMessage("fr" as never, "common.retry")).toBe("Reintentar")
  })

  it("maps documented read/write failures to their own copy in both locales", () => {
    expect(operationsRequestMessage("en", "requests.readForbidden")).toBe(
      "You do not have permission to view requests."
    )
    expect(operationsRequestMessage("en", "request.notFound")).toBe("The request was not found.")
    expect(operationsRequestMessage("en", "toast.cancelled")).toBe("Request cancelled")
    expect(operationsRequestMessage("es", "toast.cancelled")).toBe(
      "Solicitud cancelada correctamente."
    )
  })
})
