import { describe, expect, it } from "vitest"
import { ReportsMessageKey, reportsMessage } from "./reports.messages"

// T8/S1: the reports screen keeps its copy in this owned catalog, not the shared one.
describe("Reports copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(reportsMessage("es", "table.title")).toBe("Reporte generado")
    expect(reportsMessage("en", "table.title")).toBe("Generated report")
    expect(reportsMessage("es", "history.stale")).toBe("El historial puede estar desactualizado.")
    expect(reportsMessage("en", "history.stale")).toBe("The history may be out of date.")
    expect(reportsMessage("es", "toast.downloadStarted")).toBe("Descarga del reporte iniciada.")
    expect(reportsMessage("en", "toast.downloadStarted")).toBe("Report download started.")
  })

  it("resolves the supplied placeholders in both locales", () => {
    expect(reportsMessage("es", "history.range", { start: 1, end: 20, total: 42 })).toBe(
      "Mostrando 1–20 de 42"
    )
    expect(reportsMessage("en", "history.range", { start: 1, end: 20, total: 42 })).toBe(
      "Showing 1–20 of 42"
    )
    expect(reportsMessage("es", "report.period", { title: "Clientes" })).toBe(
      "Clientes · período devuelto por el servidor:"
    )
    expect(reportsMessage("en", "report.period", { title: "Clientes" })).toBe(
      "Clientes · period returned by the server:"
    )
    expect(reportsMessage("es", "toast.generated", { title: "Clientes" })).toBe(
      'Reporte "Clientes" generado correctamente.'
    )
    expect(reportsMessage("en", "fields.typeUnavailable", { type: "ORDENES" })).toBe(
      "ORDENES · not available"
    )
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    expect(reportsMessage("en", "history.range")).toBe("Showing {start}–{end} of {total}")
    expect(reportsMessage("es", "report.period")).toBe(
      "{title} · período devuelto por el servidor:"
    )
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(reportsMessage("fr" as never, "report.empty")).toBe(
      "Todavía no generaste un reporte para este tipo y período."
    )
  })

  it("keeps the English catalog complete for every Spanish key that differs", () => {
    const keys: ReportsMessageKey[] = [
      "table.title",
      "table.description",
      "action.generate",
      "action.download",
      "fields.type",
      "fields.typePlaceholder",
      "period.hint",
      "types.loading",
      "types.refreshing",
      "types.retry",
      "types.empty",
      "download.loading",
      "generate.loading",
      "generate.errorNote",
      "generate.retry",
      "report.period",
      "report.caption",
      "report.noRows",
      "report.empty",
      "history.title",
      "history.description",
      "history.refresh",
      "history.loading",
      "history.refreshing",
      "history.stale",
      "history.retry",
      "history.empty",
      "history.caption",
      "history.columnType",
      "history.columnFormat",
      "history.columnParameters",
      "history.columnUser",
      "history.columnGenerated",
      "history.range",
      "history.noRows",
      "history.unverified",
      "history.pagination",
      "download.noteUnknown",
      "download.noteRegistered",
      "download.conflict",
      "download.validation",
      "download.unsupported",
      "download.invalidResponse",
      "download.unexpected",
      "toast.generated",
      "toast.downloadStarted",
      "error.validation",
      "error.unauthenticated",
      "error.forbidden",
      "error.network",
      "error.notFound",
      "error.conflict",
      "error.invalidResponse",
      "error.unexpected",
      "error.unsupported",
      "error.invalidPeriod"
    ]
    for (const key of keys) {
      expect(reportsMessage("en", key), key).not.toBe(reportsMessage("es", key))
    }
  })
})
