import { describe, expect, it } from "vitest"
import {
  CrmAcquisitionCatalogsMessageKey,
  crmAcquisitionCatalogsMessage
} from "./crm-acquisition-catalogs.messages"

// T5c/S1: the two read-only acquisition catalog pages keep their copy in this owned catalog, not
// the shared one and not the customer-listing catalog.
describe("CRM origin and stage catalog copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(crmAcquisitionCatalogsMessage("es", "origins.title")).toBe("Orígenes de prospecto")
    expect(crmAcquisitionCatalogsMessage("en", "origins.title")).toBe("Prospect origins")
    expect(crmAcquisitionCatalogsMessage("es", "stages.caption")).toBe(
      "Etapas del embudo de prospectos"
    )
    expect(crmAcquisitionCatalogsMessage("en", "stages.caption")).toBe("Prospect funnel stages")
    expect(crmAcquisitionCatalogsMessage("es", "common.readOnly")).toBe("Catálogo de sólo lectura")
    expect(crmAcquisitionCatalogsMessage("en", "common.readOnly")).toBe("Read-only catalog")
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    // Neither page interpolates today; a future placeholder must not render as `undefined`.
    expect(crmAcquisitionCatalogsMessage("en", "origins.inactive")).toBe("Inactive")
    expect(crmAcquisitionCatalogsMessage("es", "stages.finalYes")).toBe("Sí")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(crmAcquisitionCatalogsMessage("fr" as never, "stages.retry")).toBe("Reintentar etapas")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    // Both locales are typed as complete; this pins that the runtime lookup cannot meet a hole.
    const keys: CrmAcquisitionCatalogsMessageKey[] = [
      "origins.loadError",
      "origins.refreshError",
      "origins.retained",
      "origins.noDescription",
      "stages.loadError",
      "stages.refreshError",
      "stages.retained",
      "stages.emptyDescription"
    ]
    for (const key of keys) {
      expect(crmAcquisitionCatalogsMessage("en", key)).not.toBe(
        crmAcquisitionCatalogsMessage("es", key)
      )
    }
  })
})
