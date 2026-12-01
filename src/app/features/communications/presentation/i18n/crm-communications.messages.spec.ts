import { describe, expect, it } from "vitest"
import { crmCommunicationMessage } from "./crm-communications.messages"

// T5b/S1: the CRM notes/email copy keeps its own catalog instead of growing the shared one.
describe("CRM communications copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(crmCommunicationMessage("es", "notes.title")).toBe("Notas")
    expect(crmCommunicationMessage("en", "notes.title")).toBe("Notes")
    expect(crmCommunicationMessage("es", "emails.compose")).toBe("Redactar correo")
    expect(crmCommunicationMessage("en", "emails.compose")).toBe("Compose email")
    expect(crmCommunicationMessage("es", "common.notRegistered")).toBe("No registrado")
    expect(crmCommunicationMessage("en", "common.notRegistered")).toBe("Not registered")
  })

  it("interpolates documented placeholders and leaves an unsupplied one literal", () => {
    expect(crmCommunicationMessage("es", "noteEditor.maxLength", { max: 4000 })).toBe(
      "Usa como máximo 4000 caracteres."
    )
    expect(crmCommunicationMessage("en", "noteEditor.maxLength", { max: 4000 })).toBe(
      "Use at most 4000 characters."
    )
    const date = "2026-03-02T12:00:00.000Z"
    expect(crmCommunicationMessage("es", "notes.byline", { authorId: 7, date })).toBe(
      "Autor (ID) 7 · Registro (UTC) 2026-03-02T12:00:00.000Z"
    )
    expect(crmCommunicationMessage("en", "notes.byline", { authorId: 7, date })).toBe(
      "Author (ID) 7 · Registered (UTC) 2026-03-02T12:00:00.000Z"
    )
    expect(crmCommunicationMessage("es", "notes.range", { start: 1, end: 2, total: 2 })).toBe(
      "Notas 1–2 de 2"
    )
    expect(crmCommunicationMessage("en", "emails.range", { start: 0, end: 0, total: 0 })).toBe(
      "Emails 0–0 of 0"
    )
    // A placeholder supplied by another call site is never rendered as `undefined`.
    expect(crmCommunicationMessage("en", "emails.range")).toBe("Emails {start}–{end} of {total}")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(crmCommunicationMessage("fr" as never, "notes.title")).toBe("Notas")
  })
})
