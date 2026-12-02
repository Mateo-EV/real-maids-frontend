import { describe, expect, it } from "vitest"
import {
  OPERATIONS_REQUEST_DIALOGS_ENGLISH_MESSAGES,
  OPERATIONS_REQUEST_DIALOGS_SOURCE_MESSAGES,
  operationsRequestCancelErrorKey,
  operationsRequestDialogsMessage,
  operationsRequestEditorErrorKey,
  operationsRequestOrderCreateErrorKey
} from "./operations-request-dialogs.messages"

/**
 * T7/S1: the request workflow dialogs (create/edit, cancellation and order creation) own one
 * bilingual catalog. Spanish is the source; the English catalog is typed as complete, so a key
 * added here cannot ship half-translated. Backend content never travels through this file.
 */
describe("operations request dialogs catalog", () => {
  it("keeps every source key translated and resolves placeholders in both locales", () => {
    expect(Object.keys(OPERATIONS_REQUEST_DIALOGS_ENGLISH_MESSAGES).sort()).toEqual(
      Object.keys(OPERATIONS_REQUEST_DIALOGS_SOURCE_MESSAGES).sort()
    )
    expect(operationsRequestDialogsMessage("es", "common.missing", { label: "Propiedad" })).toBe(
      "Propiedad no disponible en el catálogo actual"
    )
    expect(operationsRequestDialogsMessage("en", "common.missing", { label: "Property" })).toBe(
      "Property not available in the current catalog"
    )
    expect(
      operationsRequestDialogsMessage("en", "editor.selectedCustomer", { name: "Ana", id: 8 })
    ).toBe("Selected customer: Ana · ID 8")
  })

  it("does not print an unresolved placeholder and falls back to Spanish for an unsupported locale", () => {
    expect(operationsRequestDialogsMessage("en", "editor.selectedCustomer")).not.toContain(
      "undefined"
    )
    expect(operationsRequestDialogsMessage("fr" as never, "editor.titleCreate")).toBe(
      "Crear solicitud"
    )
  })

  it("maps documented write failures to their own copy keys", () => {
    expect(operationsRequestEditorErrorKey("FORBIDDEN")).toBe("editor.errorForbidden")
    expect(operationsRequestEditorErrorKey("NOT_FOUND")).toBe("editor.errorNotFound")
    expect(operationsRequestEditorErrorKey("UNKNOWN")).toBe("editor.errorUnconfirmed")
    expect(operationsRequestCancelErrorKey("FORBIDDEN")).toBe("cancel.errorForbidden")
    expect(operationsRequestCancelErrorKey("CONFLICT")).toBe("cancel.errorConflict")
    expect(operationsRequestCancelErrorKey("UNKNOWN")).toBe("cancel.errorUnconfirmed")
    expect(operationsRequestOrderCreateErrorKey("FORBIDDEN")).toBe("orderCreate.errorForbidden")
    expect(operationsRequestOrderCreateErrorKey("CONFLICT")).toBe("orderCreate.errorConflict")
    expect(operationsRequestOrderCreateErrorKey("UNKNOWN")).toBe("orderCreate.errorUnconfirmed")
  })

  it("keeps each dialog's own copy distinct instead of sharing one message", () => {
    expect(operationsRequestDialogsMessage("es", "cancel.title")).toBe("Cancelar solicitud")
    expect(operationsRequestDialogsMessage("es", "orderCreate.title")).toBe("Crear orden")
    expect(operationsRequestDialogsMessage("en", "cancel.title")).toBe("Cancel request")
    expect(operationsRequestDialogsMessage("en", "orderCreate.title")).toBe("Create order")
  })
})
