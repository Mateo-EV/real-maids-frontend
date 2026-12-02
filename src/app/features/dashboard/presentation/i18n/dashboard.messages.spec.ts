import { describe, expect, it } from "vitest"
import { DashboardMessageKey, dashboardMessage } from "./dashboard.messages"

// T8/S1: the dashboard keeps its copy in this owned catalog, not the shared one.
describe("Dashboard copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(dashboardMessage("es", "page.title")).toBe("Panel operativo")
    expect(dashboardMessage("en", "page.title")).toBe("Operational dashboard")
    expect(dashboardMessage("es", "page.stale")).toBe("El panel puede estar desactualizado.")
    expect(dashboardMessage("en", "page.stale")).toBe("The dashboard may be out of date.")
    expect(dashboardMessage("es", "error.forbidden")).toContain("DASHBOARD_LEER")
    expect(dashboardMessage("en", "error.forbidden")).toContain("DASHBOARD_LEER")
  })

  it("resolves the per-day placeholders from supplied values in both locales", () => {
    expect(dashboardMessage("es", "charts.dayPoint", { date: "2026-02-11", count: 6 })).toBe(
      "2026-02-11: 6 servicios"
    )
    expect(dashboardMessage("en", "charts.dayPoint", { date: "2026-02-11", count: 6 })).toBe(
      "2026-02-11: 6 services"
    )
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    expect(dashboardMessage("en", "charts.dayPoint")).toBe("{date}: {count} services")
    expect(dashboardMessage("es", "charts.dayPoint")).toBe("{date}: {count} servicios")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(dashboardMessage("fr" as never, "page.unverified")).toBe("Panel sin verificar.")
  })

  it("keeps the English catalog complete for every Spanish key that differs", () => {
    // `metrics.complaints` and other loanwords are intentionally identical; every other key is not.
    const keys: DashboardMessageKey[] = [
      "page.title",
      "page.description",
      "page.refresh",
      "page.loading",
      "page.refreshing",
      "page.stale",
      "page.retry",
      "page.generated",
      "page.unverified",
      "current.title",
      "current.description",
      "period.title",
      "period.description",
      "period.label",
      "daily.title",
      "daily.description",
      "daily.empty",
      "daily.chartLabel",
      "states.title",
      "states.description",
      "states.empty",
      "states.chartLabel",
      "load.title",
      "load.description",
      "load.empty",
      "load.chartLabel",
      "dates.from",
      "dates.to",
      "metrics.servicesToday",
      "metrics.servicesNext7",
      "metrics.unscheduled",
      "metrics.requestsPending",
      "metrics.openSupport",
      "metrics.requestsRegistered",
      "metrics.ordersCreated",
      "metrics.ordersCompleted",
      "metrics.ordersCancelled",
      "metrics.complianceRate",
      "metrics.noClosures",
      "metrics.completedAmount",
      "error.validation",
      "error.unauthenticated",
      "error.forbidden",
      "error.unavailable",
      "error.invalidResponse",
      "error.unexpected",
      "error.invalidWindow"
    ]
    for (const key of keys) {
      expect(dashboardMessage("en", key), key).not.toBe(dashboardMessage("es", key))
    }
  })
})
