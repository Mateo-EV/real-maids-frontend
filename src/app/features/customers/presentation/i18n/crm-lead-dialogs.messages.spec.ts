import { describe, expect, it } from "vitest"
import {
  CrmLeadDialogsMessageKey,
  crmLeadDialogsLocale,
  crmLeadDialogsMessage
} from "./crm-lead-dialogs.messages"

// T5e/S1: the two prospect dialogs keep their copy in this owned catalog, not in the shared one and
// not in the inbox/acquisition ones. The locale arrives through the dialog context because the
// overlay attaches the dialog from the root injector, outside the `/admin` shell scope.
describe("CRM prospect dialog copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(crmLeadDialogsMessage("es", "leadDialog.title.create")).toBe("Crear prospecto")
    expect(crmLeadDialogsMessage("en", "leadDialog.title.create")).toBe("Create prospect")
    expect(crmLeadDialogsMessage("es", "leadDelete.confirm")).toBe("Confirmar eliminación")
    expect(crmLeadDialogsMessage("en", "leadDelete.confirm")).toBe("Confirm deletion")
    expect(crmLeadDialogsMessage("es", "leadDialog.cancel")).toBe("Cancelar")
    expect(crmLeadDialogsMessage("en", "leadDialog.cancel")).toBe("Cancel")
  })

  it("resolves the documented placeholders and leaves an unsupplied one literal", () => {
    expect(crmLeadDialogsMessage("es", "leadDialog.error.maxLength", { max: 120 })).toBe(
      "Usa como máximo 120 caracteres."
    )
    expect(crmLeadDialogsMessage("en", "leadDialog.error.maxLength", { max: 30 })).toBe(
      "Use at most 30 characters."
    )
    expect(crmLeadDialogsMessage("en", "leadDialog.catalog.loading", { name: "origins" })).toBe(
      "Loading origins…"
    )
    // An unsupplied placeholder is printed literally instead of becoming `undefined`.
    expect(crmLeadDialogsMessage("en", "leadDialog.catalog.loadError")).toContain("{name}")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(crmLeadDialogsMessage("fr" as never, "leadDelete.title")).toBe("Eliminar prospecto")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    const keys: CrmLeadDialogsMessageKey[] = [
      "leadDialog.description.edit",
      "leadDialog.select.unavailable",
      "leadDialog.stageUnknown.description",
      "leadDialog.motivo.helpRequired",
      "leadDialog.field.observation.help",
      "leadDialog.email.conflictLead",
      "leadDialog.error.motivo",
      "leadDialog.unconfirmed",
      "leadDelete.irreversible",
      "leadDelete.conflict",
      "leadWrite.forbidden",
      "leadWrite.generic"
    ]
    for (const key of keys) {
      expect(crmLeadDialogsMessage("en", key)).not.toBe(crmLeadDialogsMessage("es", key))
    }
  })

  it("keeps Spanish for a caller that supplies no locale reader", () => {
    expect(crmLeadDialogsLocale()).toBe("es")
    expect(crmLeadDialogsLocale(() => "en")).toBe("en")
    expect(crmLeadDialogsLocale(() => "es")).toBe("es")
    // An unsupported value is Spanish, never a third locale.
    expect(crmLeadDialogsLocale(() => "fr" as never)).toBe("es")
    expect(crmLeadDialogsLocale(() => undefined)).toBe("es")
  })
})
