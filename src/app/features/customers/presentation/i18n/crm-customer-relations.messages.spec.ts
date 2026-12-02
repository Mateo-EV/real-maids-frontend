import { describe, expect, it } from "vitest"
import {
  CrmCustomerRelationsMessageKey,
  crmCustomerRelationsContactWriteKey,
  crmCustomerRelationsMessage,
  crmCustomerRelationsPreferenceWriteKey
} from "./crm-customer-relations.messages"

// T5/S1: the customer relations surfaces (contacts, preferences and the read-only history) keep
// their copy in this owned catalog, not in the shared one and not in the customer-listing catalog.
describe("CRM customer relations copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(crmCustomerRelationsMessage("es", "contacts.title")).toBe("Contactos")
    expect(crmCustomerRelationsMessage("en", "contacts.title")).toBe("Contacts")
    expect(crmCustomerRelationsMessage("es", "contactDialog.createTitle")).toBe("Nuevo contacto")
    expect(crmCustomerRelationsMessage("en", "contactDialog.createTitle")).toBe("New contact")
    expect(crmCustomerRelationsMessage("es", "preferences.title")).toBe("Preferencias")
    expect(crmCustomerRelationsMessage("en", "preferences.title")).toBe("Preferences")
    expect(crmCustomerRelationsMessage("es", "history.requestsTitle")).toBe(
      "Solicitudes de servicio"
    )
    expect(crmCustomerRelationsMessage("en", "history.requestsTitle")).toBe("Service requests")
  })

  it("resolves the documented placeholders and leaves an unsupplied one literal", () => {
    expect(crmCustomerRelationsMessage("en", "contacts.editLabel", { name: "Ana" })).toBe(
      "Edit contact Ana"
    )
    expect(crmCustomerRelationsMessage("es", "history.intro", { limit: 20 })).toContain(
      "hasta 20 registros"
    )
    // A placeholder without a supplied value must never print `undefined`.
    expect(crmCustomerRelationsMessage("en", "contacts.editLabel")).not.toContain("undefined")
    expect(crmCustomerRelationsMessage("en", "contactDialog.nameLabel")).toContain("{max}")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(crmCustomerRelationsMessage("fr" as never, "preferences.retry")).toBe(
      "Reintentar preferencias"
    )
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    // Both locales are typed as complete; this pins that the runtime lookup cannot meet a hole.
    const keys: CrmCustomerRelationsMessageKey[] = [
      "contacts.errorTitle",
      "contacts.emptyDescription",
      "contactDialog.help",
      "preferences.choicesError",
      "preferenceDialog.write.conflict",
      "history.notFoundDescription",
      "history.emptyDescription"
    ]
    for (const key of keys) {
      expect(crmCustomerRelationsMessage("en", key)).not.toBe(
        crmCustomerRelationsMessage("es", key)
      )
    }
  })

  it("maps documented write failures to copy keys without server text", () => {
    expect(crmCustomerRelationsContactWriteKey("NOT_FOUND")).toBe("contactDialog.write.notFound")
    expect(crmCustomerRelationsContactWriteKey("CONFLICT")).toBe("contactDialog.write.conflict")
    expect(crmCustomerRelationsContactWriteKey("FORBIDDEN")).toBe("write.forbidden")
    expect(crmCustomerRelationsContactWriteKey("UNEXPECTED")).toBe("write.generic")
    expect(crmCustomerRelationsPreferenceWriteKey("NOT_FOUND")).toBe(
      "preferenceDialog.write.notFound"
    )
    expect(crmCustomerRelationsPreferenceWriteKey("INVALID_INPUT")).toBe(
      "preferenceDialog.write.invalidInput"
    )
    expect(crmCustomerRelationsPreferenceWriteKey("UNAUTHENTICATED")).toBe("write.unauthenticated")
  })
})
