import { describe, expect, it } from "vitest"
import { HrShellMessageKey, hrShellMessage } from "./hr-shell.messages"

// T8/S1: the RRHH frame keeps its copy in this owned catalog, not the shared one.
describe("HR shell copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(hrShellMessage("es", "navigation.label")).toBe("Secciones de RRHH")
    expect(hrShellMessage("en", "navigation.label")).toBe("HR sections")
    expect(hrShellMessage("es", "navigation.staff")).toBe("Personal")
    expect(hrShellMessage("en", "navigation.staff")).toBe("Staff")
    expect(hrShellMessage("es", "navigation.absences")).toBe("Ausencias")
    expect(hrShellMessage("en", "navigation.absences")).toBe("Absences")
    expect(hrShellMessage("es", "metrics.label")).toBe("Resumen de RRHH")
    expect(hrShellMessage("en", "metrics.label")).toBe("HR summary")
    expect(hrShellMessage("es", "metrics.stale")).toBe("Los totales pueden estar desactualizados.")
    expect(hrShellMessage("en", "metrics.stale")).toBe("The totals may be out of date.")
  })

  it("resolves the per-card label placeholder in both locales", () => {
    expect(hrShellMessage("es", "metrics.retry", { label: "Personal" })).toBe("Reintentar Personal")
    expect(hrShellMessage("en", "metrics.loadError", { label: "Pending absences" })).toBe(
      "The total for Pending absences could not be loaded."
    )
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    expect(hrShellMessage("en", "metrics.loadError")).toBe(
      "The total for {label} could not be loaded."
    )
    expect(hrShellMessage("es", "metrics.retry")).toBe("Reintentar {label}")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(hrShellMessage("fr" as never, "metrics.unverified")).toBe("Estadísticas sin verificar")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    const keys: HrShellMessageKey[] = [
      "navigation.label",
      "navigation.staff",
      "navigation.absences",
      "metrics.label",
      "metrics.staff",
      "metrics.activeStaff",
      "metrics.pendingAbsences",
      "metrics.approvedAbsences",
      "metrics.serverTotal",
      "metrics.loading",
      "metrics.unverified",
      "metrics.refreshing",
      "metrics.stale",
      "metrics.loadError",
      "metrics.retry"
    ]
    for (const key of keys) {
      expect(hrShellMessage("en", key), key).not.toBe(hrShellMessage("es", key))
    }
  })
})
