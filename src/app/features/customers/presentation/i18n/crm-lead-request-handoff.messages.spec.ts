import { describe, expect, it } from "vitest"
import {
  CrmLeadRequestHandoffMessageKey,
  crmLeadRequestHandoffLocale,
  crmLeadRequestHandoffMessage
} from "./crm-lead-request-handoff.messages"

// T5f/S1: the guided prospect → request handoff keeps its copy in this owned catalog, not in the
// shared one and not in the prospect dialog/detail ones. The locale arrives through the dialog
// context because the overlay attaches the dialog from the root injector, outside the shell scope.
describe("CRM guided handoff copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(crmLeadRequestHandoffMessage("es", "handoff.title")).toBe(
      "Crear solicitud desde el prospecto"
    )
    expect(crmLeadRequestHandoffMessage("en", "handoff.title")).toBe(
      "Create a request from the prospect"
    )
    expect(crmLeadRequestHandoffMessage("es", "handoff.continue")).toBe("Continuar a la solicitud")
    expect(crmLeadRequestHandoffMessage("en", "handoff.continue")).toBe("Continue to request")
    expect(crmLeadRequestHandoffMessage("es", "handoff.cancel")).toBe("Cancelar")
    expect(crmLeadRequestHandoffMessage("en", "handoff.cancel")).toBe("Cancel")
  })

  it("resolves the documented placeholders and leaves an unsupplied one literal", () => {
    expect(
      crmLeadRequestHandoffMessage("es", "handoff.customer.identity", { name: "Cliente 9", id: 9 })
    ).toBe("Cliente Cliente 9 · ID 9")
    expect(
      crmLeadRequestHandoffMessage("en", "handoff.customer.identity", { name: "Cliente 9", id: 9 })
    ).toBe("Customer Cliente 9 · ID 9")
    // An unsupplied placeholder is printed literally instead of becoming `undefined`.
    expect(crmLeadRequestHandoffMessage("en", "handoff.customer.identity")).toContain("{name}")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(crmLeadRequestHandoffMessage("fr" as never, "handoff.seeds.title")).toBe(
      "Datos de la cotización web"
    )
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    const keys: CrmLeadRequestHandoffMessageKey[] = [
      "handoff.help",
      "handoff.customer.title",
      "handoff.customer.identity",
      "handoff.inactive.title",
      "handoff.inactive.description",
      "handoff.failed.title",
      "handoff.failed.description",
      "handoff.verifying",
      "handoff.verifying.text",
      "handoff.retry",
      "handoff.seeds.title",
      "handoff.seeds.serviceType",
      "handoff.seeds.preferredDay",
      "handoff.seeds.hint",
      "handoff.addProperty"
    ]
    for (const key of keys) {
      expect(crmLeadRequestHandoffMessage("en", key)).not.toBe(
        crmLeadRequestHandoffMessage("es", key)
      )
    }
  })

  it("keeps Spanish for a caller that supplies no locale reader", () => {
    expect(crmLeadRequestHandoffLocale()).toBe("es")
    expect(crmLeadRequestHandoffLocale(() => undefined)).toBe("es")
    expect(crmLeadRequestHandoffLocale(() => "en")).toBe("en")
  })
})
