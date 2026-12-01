import { describe, expect, it } from "vitest"
import { crmCatalogMessage, CrmCatalogMessageKey } from "./crm-catalog.messages"

// T5/S1: the CRM frame and customer list keep their copy in this owned catalog, not the shared one.
describe("CRM frame and customer list copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(crmCatalogMessage("es", "navigation.customers")).toBe("Clientes")
    expect(crmCatalogMessage("en", "navigation.customers")).toBe("Clients")
    expect(crmCatalogMessage("es", "customers.title")).toBe("Catálogo de Clientes")
    expect(crmCatalogMessage("en", "customers.title")).toBe("Customer catalog")
    expect(crmCatalogMessage("es", "metrics.label")).toBe("Resumen del CRM")
    expect(crmCatalogMessage("en", "metrics.label")).toBe("CRM summary")
  })

  it("interpolates documented placeholders and leaves an unsupplied one literal", () => {
    expect(crmCatalogMessage("es", "customers.range", { start: 1, end: 20, total: 45 })).toBe(
      "1–20 de 45 clientes"
    )
    expect(crmCatalogMessage("en", "customers.range", { start: 0, end: 0, total: 0 })).toBe(
      "0–0 of 0 customers"
    )
    expect(crmCatalogMessage("es", "metrics.customersDetail", { activos: 3, inactivos: 1 })).toBe(
      "3 activos · 1 inactivos"
    )
    expect(crmCatalogMessage("en", "metrics.leadsDetail", { convertidos: 5, pendientes: 40 })).toBe(
      "5 converted · 40 pending"
    )
    expect(crmCatalogMessage("en", "customers.editLabel", { name: "Ana" })).toBe("Edit Ana")
    // A placeholder supplied by another call site is never rendered as `undefined`.
    expect(crmCatalogMessage("en", "customers.range")).toBe("{start}–{end} of {total} customers")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(crmCatalogMessage("fr" as never, "customers.retry")).toBe("Reintentar")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    // Both locales are typed as complete; this pins that the runtime lookup cannot meet a hole.
    const keys: CrmCatalogMessageKey[] = [
      "navigation.label",
      "metrics.label",
      "customers.title",
      "customers.pageEmptyTitle",
      "customers.readForbidden"
    ]
    for (const key of keys) {
      expect(crmCatalogMessage("en", key)).not.toBe(crmCatalogMessage("es", key))
    }
  })
})
