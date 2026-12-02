import { describe, expect, it } from "vitest"
import {
  SupportDialogsMessageKey,
  supportCreateErrorKey,
  supportDialogsMessage,
  supportMessageErrorKey,
  supportStateErrorKey
} from "./support-admin-dialogs.messages"

// T8/S1 — the three staff overlays keep their copy in this owned catalog: the shared `core/i18n`
// catalog does not grow per feature, the page catalog next to it stays with the pages, and the
// portal keeps its own file.
describe("support dialog copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(supportDialogsMessage("es", "create.title")).toBe("Crear atención")
    expect(supportDialogsMessage("en", "create.title")).toBe("Create case")
    expect(supportDialogsMessage("es", "message.title")).toBe("Agregar mensaje")
    expect(supportDialogsMessage("en", "message.title")).toBe("Add message")
    expect(supportDialogsMessage("es", "state.title")).toBe("Cambiar estado")
    expect(supportDialogsMessage("en", "state.title")).toBe("Change status")
    expect(supportDialogsMessage("en", "common.cancel")).toBe("Cancel")
  })

  it("resolves the authored placeholders of the copy it interpolates", () => {
    expect(supportDialogsMessage("es", "create.subjectHelp", { max: 150 })).toBe(
      "Hasta 150 caracteres. Se omiten espacios al inicio y al final."
    )
    expect(supportDialogsMessage("en", "create.descriptionHelp", { max: 4000 })).toBe(
      "Up to 4000 characters. Leading and trailing spaces are trimmed."
    )
    expect(supportDialogsMessage("en", "message.description", { id: 17, subject: "Subject" })).toBe(
      "Case #17 · Subject. The server records the author and the date, and decides whether the message moves the status."
    )
    expect(
      supportDialogsMessage("es", "state.description", {
        id: 17,
        subject: "Asunto",
        state: "RECIBIDA",
        stateName: "Recibida"
      })
    ).toContain("Atención #17 · Asunto. Estado actual: RECIBIDA · Recibida.")
    // A placeholder supplied by another call site is never rendered as `undefined`.
    expect(supportDialogsMessage("en", "create.maxLength")).toBe("Use {max} characters at most.")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(supportDialogsMessage("fr" as never, "common.cancel")).toBe("Cancelar")
  })

  it("keeps the English catalog complete for every copy family", () => {
    // Both locales are typed as complete; this pins that the runtime lookup cannot meet a hole.
    const keys: SupportDialogsMessageKey[] = [
      "common.session",
      "common.conflict",
      "common.unavailable",
      "create.description",
      "create.legend",
      "create.customerError",
      "create.customerUnavailable",
      "create.typeEmpty",
      "create.submitting",
      "create.catalogsStale",
      "create.validation",
      "create.unconfirmed",
      "message.description",
      "message.legend",
      "message.help",
      "message.required",
      "message.forbidden",
      "message.unconfirmed",
      "state.description",
      "state.targetPlaceholder",
      "state.messageHelp",
      "state.targetRequired",
      "state.validation",
      "state.unconfirmed"
    ]
    for (const key of keys) {
      expect(supportDialogsMessage("en", key)).not.toBe(supportDialogsMessage("es", key))
    }
  })

  it("maps each documented write failure to its own copy key", () => {
    // The store/domain message is never printed: only the documented code selects the copy.
    expect(supportCreateErrorKey("FORBIDDEN")).toBe("create.forbidden")
    expect(supportCreateErrorKey("VALIDATION")).toBe("create.validation")
    expect(supportCreateErrorKey("NOT_FOUND")).toBe("create.notFound")
    expect(supportCreateErrorKey("CONFLICT")).toBe("common.conflict")
    expect(supportCreateErrorKey("UNAUTHENTICATED")).toBe("common.session")
    expect(supportCreateErrorKey("UNAVAILABLE")).toBe("common.unavailable")
    expect(supportCreateErrorKey("INVALID_RESPONSE")).toBe("create.unconfirmed")

    expect(supportMessageErrorKey("FORBIDDEN")).toBe("message.forbidden")
    expect(supportMessageErrorKey("NOT_FOUND")).toBe("message.notFound")
    expect(supportMessageErrorKey("VALIDATION")).toBe("message.validation")
    expect(supportMessageErrorKey("CONFLICT")).toBe("common.conflict")

    expect(supportStateErrorKey("FORBIDDEN")).toBe("state.forbidden")
    expect(supportStateErrorKey("NOT_FOUND")).toBe("state.notFound")
    expect(supportStateErrorKey("VALIDATION")).toBe("state.validation")
    expect(supportStateErrorKey("UNAVAILABLE")).toBe("common.unavailable")

    // Each overlay keeps its own refusal copy instead of sharing one generic sentence.
    expect(supportCreateErrorKey("FORBIDDEN")).not.toBe(supportMessageErrorKey("FORBIDDEN"))
    expect(supportMessageErrorKey("FORBIDDEN")).not.toBe(supportStateErrorKey("FORBIDDEN"))
    expect(supportStateErrorKey("NOT_FOUND")).not.toBe(supportMessageErrorKey("NOT_FOUND"))
  })
})
