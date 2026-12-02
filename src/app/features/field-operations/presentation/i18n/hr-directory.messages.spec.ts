import { describe, expect, it } from "vitest"
import {
  hrDirectoryErrorKey,
  hrDirectoryMessage,
  hrProfileErrorKey,
  hrStaffFieldErrorKey,
  hrStaffWriteErrorKey
} from "./hr-directory.messages"

// T8/S1: the RRHH admin workflow keeps its copy in this owned catalog, not the shared one.
describe("RRHH directory copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(hrDirectoryMessage("es", "directory.title")).toBe("Personal de campo")
    expect(hrDirectoryMessage("en", "directory.title")).toBe("Field staff")
    expect(hrDirectoryMessage("es", "profile.fieldCreatedAt")).toBe("Creación (UTC)")
    expect(hrDirectoryMessage("en", "profile.fieldCreatedAt")).toBe("Created (UTC)")
    expect(hrDirectoryMessage("es", "account.none")).toBe("Sin cuenta de acceso")
    expect(hrDirectoryMessage("en", "account.none")).toBe("No access account")
    expect(hrDirectoryMessage("es", "editor.cancel")).toBe("Cancelar")
    expect(hrDirectoryMessage("en", "editor.cancel")).toBe("Cancel")
  })

  it("resolves the authored placeholders in both locales", () => {
    expect(hrDirectoryMessage("es", "directory.range", { start: 1, end: 20, total: 45 })).toBe(
      "1–20 de 45 registros"
    )
    expect(hrDirectoryMessage("en", "directory.range", { start: 1, end: 20, total: 45 })).toBe(
      "1–20 of 45 records"
    )
    expect(hrDirectoryMessage("en", "common.viewDetailLabel", { name: "Nombre real" })).toBe(
      "View detail for Nombre real"
    )
    expect(
      hrDirectoryMessage("en", "editor.accountState", { state: "active", description: "text" })
    ).toBe("Current account state: active. text")
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    expect(hrDirectoryMessage("en", "directory.range")).toBe("{start}–{end} of {total} records")
    expect(hrDirectoryMessage("es", "directory.range")).toBe("{start}–{end} de {total} registros")
    expect(hrDirectoryMessage("en", "editor.accountState")).toBe(
      "Current account state: {state}. {description}"
    )
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(hrDirectoryMessage("fr" as never, "directory.create")).toBe("Crear empleado")
  })

  it("keeps the English catalog complete for every key that carries copy", () => {
    // `directory.language` is `Idioma`/`Language` by design; every other key differs in English.
    expect(hrDirectoryMessage("en", "directory.language")).toBe("Language")
    expect(hrDirectoryMessage("es", "directory.language")).toBe("Idioma")
    expect(hrDirectoryMessage("en", "directory.statusAll")).not.toBe(
      hrDirectoryMessage("es", "directory.statusAll")
    )
    expect(hrDirectoryMessage("en", "error.session")).not.toBe(
      hrDirectoryMessage("es", "error.session")
    )
  })

  it("maps every documented read and write failure to its own key", () => {
    expect(hrDirectoryErrorKey("FORBIDDEN")).toBe("error.directoryForbidden")
    expect(hrDirectoryErrorKey("UNAUTHENTICATED")).toBe("error.session")
    expect(hrDirectoryErrorKey("UNCONFIGURED")).toBe("error.unconfigured")
    expect(hrDirectoryErrorKey("UNAVAILABLE")).toBe("error.directoryUnavailable")
    expect(hrDirectoryErrorKey("UNKNOWN")).toBe("error.directoryLoad")
    expect(hrProfileErrorKey("NOT_FOUND")).toBe("error.profileNotFound")
    expect(hrProfileErrorKey("FORBIDDEN")).toBe("error.profileForbidden")
    expect(hrProfileErrorKey("INVALID_RESPONSE")).toBe("error.profileInvalid")
    expect(hrProfileErrorKey("UNAVAILABLE")).toBe("error.profileLoad")
    expect(hrStaffWriteErrorKey("INVALID_DATA")).toBe("error.writeInvalidData")
    expect(hrStaffWriteErrorKey("FORBIDDEN")).toBe("error.writeForbidden")
    expect(hrStaffWriteErrorKey("CONFLICT")).toBe("error.writeConflict")
    expect(hrStaffWriteErrorKey("NOT_FOUND")).toBe("error.writeNotFound")
    expect(hrStaffWriteErrorKey("UNAVAILABLE")).toBe("error.writeUnavailable")
    expect(hrStaffWriteErrorKey("UNKNOWN")).toBe("error.writeUnknown")
  })

  it("binds each documented account marker to its own input and copy", () => {
    expect(hrStaffFieldErrorKey("EMAIL_RESERVED")).toEqual({
      field: "email",
      key: "error.fieldEmailReserved"
    })
    expect(hrStaffFieldErrorKey("ACCOUNT_EMAIL_REQUIRED")).toEqual({
      field: "email",
      key: "validation.accountEmailRequired"
    })
    expect(hrStaffFieldErrorKey("ACCOUNT_PASSWORD_REQUIRED")).toEqual({
      field: "password",
      key: "validation.accountPasswordRequired"
    })
    expect(hrStaffFieldErrorKey("ACCOUNT_PASSWORD_WITHOUT_ACCOUNT")).toEqual({
      field: "password",
      key: "error.fieldPasswordWithoutAccount"
    })
    // The reserved-email copy never promises a new employee or a merge.
    const reserved = hrDirectoryMessage("en", "error.fieldEmailReserved")
    expect(reserved).toContain("already belongs to another record or account")
    expect(reserved).toContain("no other employee was created or merged")
  })
})
