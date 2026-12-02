import { describe, expect, it } from "vitest"
import {
  IamUserDialogsMessageKey,
  iamUserDeleteErrorKey,
  iamUserDialogsMessage,
  iamUserFieldErrorKey,
  iamUserSavedToastKey,
  iamUserStatusErrorKey,
  iamUserWriteErrorKey
} from "./iam-user-dialogs.messages"

// T6e/S1 — the editor, the status confirmation and the delete confirmation keep their copy in this
// owned catalog: the shared `core/i18n` catalog does not grow per feature, and the page catalog
// (`iam-users.messages.ts`) stays scoped to the list it renders.
describe("IAM user dialogs copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(iamUserDialogsMessage("es", "editor.titleCreate")).toBe("Nuevo usuario")
    expect(iamUserDialogsMessage("en", "editor.titleCreate")).toBe("New user")
    expect(iamUserDialogsMessage("es", "editor.titleEdit")).toBe("Editar usuario")
    expect(iamUserDialogsMessage("en", "editor.titleEdit")).toBe("Edit user")
    expect(iamUserDialogsMessage("es", "status.deactivateTitle")).toBe("Desactivar usuario")
    expect(iamUserDialogsMessage("en", "status.deactivateTitle")).toBe("Deactivate user")
    expect(iamUserDialogsMessage("es", "delete.title")).toBe("Eliminar usuario")
    expect(iamUserDialogsMessage("en", "delete.title")).toBe("Delete user")
  })

  it("resolves the authored placeholders of the copy it interpolates", () => {
    expect(iamUserDialogsMessage("es", "toast.savedWithCustomerId", { id: 12 })).toBe(
      "Usuario y cliente creados · Cliente #12"
    )
    expect(iamUserDialogsMessage("en", "toast.savedWithCustomerId", { id: 12 })).toBe(
      "User and customer created · Customer #12"
    )
    // A placeholder that was not supplied stays literal instead of printing `undefined`.
    expect(iamUserDialogsMessage("en", "toast.savedWithCustomerId")).toBe(
      "User and customer created · Customer #{id}"
    )
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(iamUserDialogsMessage("fr" as never, "editor.save")).toBe("Guardar usuario")
    expect(iamUserDialogsMessage("fr" as never, "delete.confirm")).toBe("Confirmar eliminación")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    // Both locales are typed as complete; this pins that the runtime lookup cannot meet a hole.
    const keys: IamUserDialogsMessageKey[] = [
      "editor.passwordHelpEdit",
      "editor.customerNoticeDescription",
      "editor.staffNoticeDescription",
      "validation.passwordPolicy",
      "error.customerPermission",
      "status.questionDeactivate",
      "delete.question",
      "toast.saved"
    ]
    for (const key of keys) {
      expect(iamUserDialogsMessage("en", key)).not.toBe(iamUserDialogsMessage("es", key))
    }
  })

  it("maps each documented write failure to its copy key", () => {
    expect(iamUserWriteErrorKey("USER_NOT_FOUND", { customerCreated: false })).toBe(
      "error.userNotFound"
    )
    expect(iamUserWriteErrorKey("PARTIAL_UPDATE", { customerCreated: false })).toBe(
      "error.partialUpdate"
    )
    expect(iamUserWriteErrorKey("FORBIDDEN", { customerCreated: false })).toBe("error.forbidden")
    // A 403 on the CLIENTE alta also needs CLIENTE_CREAR: it is its own explanation.
    expect(iamUserWriteErrorKey("FORBIDDEN", { customerCreated: true })).toBe(
      "error.customerPermission"
    )
    expect(iamUserWriteErrorKey("EMAIL_ALREADY_EXISTS", { customerCreated: false })).toBe(
      "error.emailInUse"
    )
    expect(iamUserWriteErrorKey("UNEXPECTED", { customerCreated: false })).toBe("error.saveFailed")
    expect(iamUserWriteErrorKey("NETWORK", { customerCreated: true })).toBe("error.saveFailed")
  })

  it("keeps the email conflict on its input and the other failures general", () => {
    expect(iamUserFieldErrorKey("EMAIL_ALREADY_EXISTS")).toBe("error.emailInUse")
    expect(iamUserFieldErrorKey("FORBIDDEN")).toBeNull()
    expect(iamUserFieldErrorKey("UNEXPECTED")).toBeNull()
  })

  it("selects the confirmation failure without inventing a missing-user absence", () => {
    expect(iamUserStatusErrorKey("USER_NOT_FOUND")).toBe("error.userNotFound")
    expect(iamUserStatusErrorKey("UNEXPECTED")).toBe("status.errorFailed")
    expect(iamUserDeleteErrorKey("USER_NOT_FOUND")).toBe("error.userNotFound")
    expect(iamUserDeleteErrorKey("UNEXPECTED")).toBe("delete.errorFailed")
  })

  it("mentions the created customer only when the alta returned it", () => {
    expect(iamUserSavedToastKey()).toBe("toast.saved")
    expect(iamUserSavedToastKey({ customerCreated: false, customerId: 12 })).toBe("toast.saved")
    expect(iamUserSavedToastKey({ customerCreated: true, customerId: null })).toBe(
      "toast.savedWithCustomer"
    )
    expect(iamUserSavedToastKey({ customerCreated: true, customerId: 12 })).toBe(
      "toast.savedWithCustomerId"
    )
  })
})
