import { describe, expect, it } from "vitest"
import {
  CrmCustomerDetailMessageKey,
  crmCustomerDetailMessage,
  crmCustomerDetailWriteErrorKey
} from "./crm-customer-detail.messages"

// T5/S1: the customer detail flow keeps its copy in this owned catalog, not in the shared one.
describe("CRM customer detail copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(crmCustomerDetailMessage("es", "detail.titleFallback")).toBe("Detalle del cliente")
    expect(crmCustomerDetailMessage("en", "detail.titleFallback")).toBe("Customer detail")
    expect(crmCustomerDetailMessage("es", "properties.title")).toBe("Propiedades")
    expect(crmCustomerDetailMessage("en", "properties.title")).toBe("Properties")
    expect(crmCustomerDetailMessage("es", "propertyEditor.createTitle")).toBe("Nueva propiedad")
    expect(crmCustomerDetailMessage("en", "propertyEditor.createTitle")).toBe("New property")
    expect(crmCustomerDetailMessage("es", "common.cancel")).toBe("Cancelar")
    expect(crmCustomerDetailMessage("en", "common.cancel")).toBe("Cancel")
  })

  it("interpolates documented placeholders and leaves an unsupplied one literal", () => {
    expect(crmCustomerDetailMessage("es", "properties.editLabel", { name: "Casa" })).toBe(
      "Editar propiedad Casa"
    )
    expect(crmCustomerDetailMessage("en", "properties.deactivateLabel", { name: "Casa" })).toBe(
      "Deactivate property Casa"
    )
    expect(
      crmCustomerDetailMessage("es", "propertyEditor.description", { name: "Ana", id: 7 })
    ).toBe("Cliente: Ana · ID 7")
    expect(
      crmCustomerDetailMessage("en", "propertyEditor.description", { name: "Ana", id: 7 })
    ).toBe("Customer: Ana · ID 7")
    expect(crmCustomerDetailMessage("en", "propertyEditor.validationMax", { max: 200 })).toBe(
      "Use 200 characters at most."
    )
    // A placeholder supplied by another call site is never rendered as `undefined`.
    expect(crmCustomerDetailMessage("en", "propertyEditor.validationMax")).toBe(
      "Use {max} characters at most."
    )
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(crmCustomerDetailMessage("fr" as never, "properties.create")).toBe("Nueva propiedad")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    const keys: CrmCustomerDetailMessageKey[] = [
      "detail.titleFallback",
      "detail.invalidId",
      "detail.notFoundTitle",
      "properties.title",
      "properties.emptyTitle",
      "properties.created",
      "propertyEditor.editTitle",
      "propertyEditor.validationAddressRequired",
      "propertyStatus.deactivateTitle",
      "customerStatus.title",
      "common.cancel"
    ]
    for (const key of keys) {
      expect(crmCustomerDetailMessage("en", key)).not.toBe(crmCustomerDetailMessage("es", key))
    }
  })

  it("maps documented failure codes to copy keys instead of printing server text", () => {
    expect(crmCustomerDetailWriteErrorKey("INVALID_INPUT")).toBe("error.invalidInput")
    expect(crmCustomerDetailWriteErrorKey("FORBIDDEN")).toBe("error.forbidden")
    expect(crmCustomerDetailWriteErrorKey("UNAUTHENTICATED")).toBe("error.session")
    // An undocumented or out-of-flow code still resolves to authored generic copy.
    expect(crmCustomerDetailWriteErrorKey("INVALID_RESPONSE" as never)).toBe("error.generic")
  })
})
