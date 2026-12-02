import { describe, expect, it } from "vitest"
import { OperationsShellMessageKey, operationsShellMessage } from "./operations-shell.messages"

// T7a/S1: the Operaciones frame keeps its copy in this owned catalog, not the shared one.
describe("Operations shell copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(operationsShellMessage("es", "navigation.label")).toBe("Secciones de operaciones")
    expect(operationsShellMessage("en", "navigation.label")).toBe("Operations sections")
    expect(operationsShellMessage("es", "metrics.ordersInProgress")).toBe("Órdenes en proceso")
    expect(operationsShellMessage("en", "metrics.ordersInProgress")).toBe("Orders in progress")
    expect(operationsShellMessage("es", "metrics.stale")).toBe(
      "Las estadísticas pueden estar desactualizadas."
    )
    expect(operationsShellMessage("en", "metrics.stale")).toBe("The statistics may be out of date.")
  })

  it("resolves the per-card label placeholder in both locales", () => {
    expect(operationsShellMessage("es", "metrics.retry", { label: "Agenda" })).toBe(
      "Reintentar Agenda"
    )
    expect(operationsShellMessage("en", "metrics.loadError", { label: "Scheduled orders" })).toBe(
      "The total for Scheduled orders could not be loaded."
    )
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    expect(operationsShellMessage("en", "metrics.loadError")).toBe(
      "The total for {label} could not be loaded."
    )
    expect(operationsShellMessage("es", "metrics.retry")).toBe("Reintentar {label}")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(operationsShellMessage("fr" as never, "metrics.unverified")).toBe(
      "Estadísticas sin verificar"
    )
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    const keys: OperationsShellMessageKey[] = [
      "navigation.label",
      "navigation.requests",
      "navigation.orders",
      "metrics.label",
      "metrics.requestsPending",
      "metrics.ordersToSchedule",
      "metrics.ordersScheduled",
      "metrics.serverTotal",
      "metrics.loading",
      "metrics.refreshing"
    ]
    for (const key of keys) {
      expect(operationsShellMessage("en", key)).not.toBe(operationsShellMessage("es", key))
    }
  })
})
