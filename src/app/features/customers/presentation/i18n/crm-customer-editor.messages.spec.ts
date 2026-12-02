import { describe, expect, it } from "vitest"
import {
  CustomerEditorMessageKey,
  customerEditorFieldFailure,
  customerEditorWriteErrorKey,
  crmCustomerEditorMessage
} from "./crm-customer-editor.messages"

// T5f/S1: the customer create/edit dialog keeps its copy in this owned catalog, not the shared one
// and not the customer-listing catalog.
describe("CRM customer editor copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(crmCustomerEditorMessage("es", "editor.createTitle")).toBe("Crear cliente")
    expect(crmCustomerEditorMessage("en", "editor.createTitle")).toBe("Create customer")
    expect(crmCustomerEditorMessage("es", "account.legend")).toBe("Cuenta del portal")
    expect(crmCustomerEditorMessage("en", "account.legend")).toBe("Portal account")
    expect(crmCustomerEditorMessage("es", "editor.save")).toBe("Guardar cliente")
    expect(crmCustomerEditorMessage("en", "editor.save")).toBe("Save customer")
  })

  it("interpolates the account state and leaves an unsupplied placeholder literal", () => {
    expect(crmCustomerEditorMessage("en", "account.currentState", { state: "active" })).toBe(
      "Current account state: active."
    )
    // The placeholder is part of the authored copy; a missing value must not print `undefined`.
    expect(crmCustomerEditorMessage("en", "account.currentState")).toBe(
      "Current account state: {state}."
    )
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(crmCustomerEditorMessage("fr" as never, "validation.nameRequired")).toBe(
      "Ingresa el nombre."
    )
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    // Both locales are typed as complete; this pins that the runtime lookup cannot meet a hole.
    const keys: CustomerEditorMessageKey[] = [
      "editor.editTitle",
      "editor.errorTitle",
      "editor.emailHelp",
      "account.stateUnknown",
      "account.retireConfirmAction",
      "account.passwordHelp",
      "validation.invalid",
      "error.generic"
    ]
    for (const key of keys) {
      expect(crmCustomerEditorMessage("en", key)).not.toBe(crmCustomerEditorMessage("es", key))
    }
  })

  it("maps each documented write failure to its own key, never to the server text", () => {
    expect(customerEditorWriteErrorKey("CONFLICT")).toBe("error.conflict")
    expect(customerEditorWriteErrorKey("UNAUTHENTICATED")).toBe("error.session")
    expect(customerEditorWriteErrorKey("CUSTOMER_NOT_FOUND")).toBe("error.customerMissing")
    expect(customerEditorWriteErrorKey("UNEXPECTED")).toBe("error.generic")
  })

  it("binds only the field-specific markers to their input", () => {
    expect(customerEditorFieldFailure("EMAIL_RESERVED")).toEqual({
      field: "email",
      key: "error.emailReserved"
    })
    expect(customerEditorFieldFailure("ACCOUNT_PASSWORD_REQUIRED")).toEqual({
      field: "password",
      key: "validation.passwordRequired"
    })
    expect(customerEditorFieldFailure("FORBIDDEN")).toBeNull()
    expect(customerEditorFieldFailure("CONFLICT")).toBeNull()
  })
})
