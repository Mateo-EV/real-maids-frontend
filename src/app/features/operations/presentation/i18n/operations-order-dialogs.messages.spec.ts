import { describe, expect, it } from "vitest"
import type { OperationsErrorCode } from "../../domain/errors/operations.error"
import {
  OperationsOrderDialogsMessageKey,
  operationsOrderDialogsMessage,
  operationsOrderWriteErrorCopy,
  operationsOrderWriteErrorKey
} from "./operations-order-dialogs.messages"

// T7d/S1: the two order write dialogs keep their copy in this owned catalog, not the shared one.
describe("Order write dialogs copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(operationsOrderDialogsMessage("es", "schedule.title")).toBe("Programar orden")
    expect(operationsOrderDialogsMessage("en", "schedule.title")).toBe("Schedule order")
    expect(operationsOrderDialogsMessage("es", "team.title")).toBe("Reemplazar equipo")
    expect(operationsOrderDialogsMessage("en", "team.title")).toBe("Replace team")
    expect(operationsOrderDialogsMessage("es", "common.cancel")).toBe("Cancelar")
    expect(operationsOrderDialogsMessage("en", "common.cancel")).toBe("Cancel")
  })

  it("resolves every authored placeholder in both locales", () => {
    expect(
      operationsOrderDialogsMessage("es", "common.orderContext", {
        id: 17,
        code: "OS-17",
        customer: "Cliente"
      })
    ).toBe("Orden 17 · OS-17 · Cliente")
    expect(
      operationsOrderDialogsMessage("en", "common.orderContext", {
        id: 17,
        code: "OS-17",
        customer: "Customer"
      })
    ).toBe("Order 17 · OS-17 · Customer")
    expect(operationsOrderDialogsMessage("es", "team.originalSummary", { count: 2 })).toBe(
      "Equipo original capturado (2)"
    )
    expect(operationsOrderDialogsMessage("en", "team.removeLabel", { name: "Ana" })).toBe(
      "Remove Ana"
    )
    expect(
      operationsOrderDialogsMessage("en", "team.pageSummary", {
        total: 21,
        offset: 0,
        limit: 20
      })
    ).toBe("21 results · 0 of 21 · size 20")
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    expect(operationsOrderDialogsMessage("en", "team.roleLabel")).toBe("Role for {name}")
    expect(operationsOrderDialogsMessage("es", "common.orderContext")).toBe(
      "Orden {id} · {code} · {customer}"
    )
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(operationsOrderDialogsMessage("fr" as never, "schedule.title")).toBe("Programar orden")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    const keys: OperationsOrderDialogsMessageKey[] = [
      "common.orderContext",
      "common.cancel",
      "common.saving",
      "schedule.title",
      "schedule.help",
      "schedule.errorTitle",
      "schedule.legend",
      "schedule.dateLabel",
      "schedule.startLabel",
      "schedule.startHelp",
      "schedule.endLabel",
      "schedule.reasonLabel",
      "schedule.reasonNone",
      "schedule.reasonMissing",
      "schedule.reasonsLoading",
      "schedule.reasonsRetry",
      "schedule.reasonsEmpty",
      "schedule.reasonsError",
      "schedule.reasonInvalid",
      "schedule.submit",
      "schedule.submitBusy",
      "schedule.validationDate",
      "schedule.validationStart",
      "schedule.validationEnd",
      "team.title",
      "team.warning",
      "team.originalSummary",
      "team.staffId",
      "team.originalEmpty",
      "team.errorTitle",
      "team.legend",
      "team.help",
      "team.receivedRole",
      "team.roleLabel",
      "team.roleNone",
      "team.remove",
      "team.removeLabel",
      "team.emptyTeam",
      "team.searchLabel",
      "team.searchPlaceholder",
      "team.searchInputPlaceholder",
      "team.searchFallback",
      "team.searchEmpty",
      "team.loading",
      "team.refreshing",
      "team.staffReadFailed",
      "team.staffReadStale",
      "team.staffRetry",
      "team.add",
      "team.pageSummary",
      "team.pageEmpty",
      "team.previousPage",
      "team.nextPage",
      "team.confirmReplace",
      "team.confirmEmpty",
      "team.confirmHelp",
      "team.submit",
      "team.submitBusy",
      "team.revalidate",
      "team.validationTeam",
      "team.validationConfirm",
      "error.forbidden",
      "error.notFound",
      "error.invalidData",
      "error.conflict",
      "error.session",
      "error.unconfirmed",
      "error.agendaAvailability",
      "error.agendaOverlap",
      "error.agendaAbsence"
    ]
    for (const key of keys)
      expect(operationsOrderDialogsMessage("en", key), `${key} authored in English`).not.toBe(
        operationsOrderDialogsMessage("es", key)
      )
  })

  it("maps every documented write failure to authored copy", () => {
    const codes: OperationsErrorCode[] = [
      "NOT_FOUND",
      "FORBIDDEN",
      "CONFLICT",
      "INVALID_DATA",
      "UNAVAILABLE",
      "UNKNOWN",
      "UNCONFIGURED",
      "UNAUTHENTICATED",
      "INVALID_RESPONSE",
      "UNSUPPORTED"
    ]
    const keys = codes.map(code => operationsOrderWriteErrorKey(code))
    expect(keys.every(key => typeof key === "string" && key.length > 0)).toBe(true)
    expect(operationsOrderWriteErrorKey("FORBIDDEN")).toBe("error.forbidden")
    expect(operationsOrderWriteErrorKey("NOT_FOUND")).toBe("error.notFound")
    expect(operationsOrderWriteErrorKey("INVALID_DATA")).toBe("error.invalidData")
    expect(operationsOrderWriteErrorKey("CONFLICT")).toBe("error.conflict")
    expect(operationsOrderWriteErrorKey("UNAUTHENTICATED")).toBe("error.session")
    // Anything the dialog cannot classify keeps the unchanged, retry-safe sentence.
    expect(operationsOrderWriteErrorKey("UNKNOWN")).toBe("error.unconfirmed")
    expect(operationsOrderWriteErrorKey("UNAVAILABLE")).toBe("error.unconfirmed")
    expect(operationsOrderWriteErrorKey("UNCONFIGURED")).toBe("error.unconfirmed")
    expect(operationsOrderWriteErrorKey("INVALID_RESPONSE")).toBe("error.unconfirmed")
    expect(operationsOrderWriteErrorKey("UNSUPPORTED")).toBe("error.unconfirmed")
  })

  // T2/S7 — the documented `errores.agenda` discriminator becomes actionable project copy; the
  // human `mensaje`, the staff name and every id stay out of it, and an unknown, mismatched or
  // absent marker keeps the original mapping.
  it("maps each documented agenda refusal to its own actionable copy in both locales", () => {
    expect(operationsOrderWriteErrorKey("INVALID_DATA", "FUERA_DE_DISPONIBILIDAD")).toBe(
      "error.agendaAvailability"
    )
    expect(operationsOrderWriteErrorKey("INVALID_DATA", "CHOQUE_DE_HORARIO")).toBe(
      "error.agendaOverlap"
    )
    expect(operationsOrderWriteErrorKey("CONFLICT", "AUSENCIA_APROBADA")).toBe(
      "error.agendaAbsence"
    )
    for (const key of [
      "error.agendaAvailability",
      "error.agendaOverlap",
      "error.agendaAbsence"
    ] as const) {
      const es = operationsOrderDialogsMessage("es", key)
      const en = operationsOrderDialogsMessage("en", key)
      expect(es.length, `${key} authored in Spanish`).toBeGreaterThan(20)
      expect(en.length, `${key} authored in English`).toBeGreaterThan(20)
      expect(en, `${key} translated`).not.toBe(es)
      // Project copy: it never echoes backend text, a name or an identifier.
      expect(`${es} ${en}`).not.toMatch(/RAW-SENSITIVE|\{name\}|\{id\}/)
    }
    expect(operationsOrderDialogsMessage("es", "error.agendaAvailability")).toContain("horario")
    expect(operationsOrderDialogsMessage("en", "error.agendaOverlap")).toContain("time")
  })

  it("keeps the original mapping for a mismatched, unknown or absent agenda marker", () => {
    expect(operationsOrderWriteErrorKey("INVALID_DATA", null)).toBe("error.invalidData")
    expect(operationsOrderWriteErrorKey("CONFLICT", null)).toBe("error.conflict")
    // A marker can only explain the two write codes its refusals use.
    expect(operationsOrderWriteErrorKey("FORBIDDEN", "FUERA_DE_DISPONIBILIDAD")).toBe(
      "error.forbidden"
    )
    expect(operationsOrderWriteErrorKey("UNKNOWN", "AUSENCIA_APROBADA")).toBe("error.unconfirmed")
    // An unknown runtime marker is not trusted and never renders an invented reason.
    expect(operationsOrderWriteErrorKey("INVALID_DATA", "OTRO_RECHAZO" as never)).toBe(
      "error.invalidData"
    )
  })

  // S1/S7 — «no me muestra el tipo de error»: the visible failure is a heading plus a body, and a
  // heading is what tells the typed refusal, the unmarked 400 and the uncertain outcome apart.
  it("gives every detected write reason its own localized heading", () => {
    const samples = [
      ["FORBIDDEN", null],
      ["NOT_FOUND", null],
      ["CONFLICT", null],
      ["INVALID_DATA", null],
      ["UNAUTHENTICATED", null],
      ["UNKNOWN", null],
      ["INVALID_DATA", "FUERA_DE_DISPONIBILIDAD"],
      ["INVALID_DATA", "CHOQUE_DE_HORARIO"],
      ["CONFLICT", "AUSENCIA_APROBADA"]
    ] as const
    const titles = samples.map(
      ([code, marker]) => operationsOrderWriteErrorCopy(code, marker).title
    )
    expect(new Set(titles).size).toBe(samples.length)
    for (const [code, marker] of samples) {
      const { title } = operationsOrderWriteErrorCopy(code, marker)
      const es = operationsOrderDialogsMessage("es", title)
      const en = operationsOrderDialogsMessage("en", title)
      expect(es.length, `${code}/${marker} authored in Spanish`).toBeGreaterThan(10)
      expect(en, `${code}/${marker} translated`).not.toBe(es)
      // Project copy: never backend text, a name or an identifier.
      expect(`${es} ${en}`).not.toMatch(/RAW-SENSITIVE|\{name\}|\{id\}/)
    }
    expect(
      operationsOrderDialogsMessage("es", operationsOrderWriteErrorCopy("INVALID_DATA").title)
    ).toContain("El servidor rechazó")
    expect(
      operationsOrderDialogsMessage("es", operationsOrderWriteErrorCopy("UNKNOWN").title)
    ).toContain("No se pudo confirmar")
  })

  it("names a markerless 400 as a server refusal instead of inventing a reason", () => {
    const unmarked = operationsOrderWriteErrorCopy("INVALID_DATA")
    expect(unmarked.body).toBe("error.invalidDataUnmarked")
    expect(operationsOrderDialogsMessage("es", unmarked.body)).toContain("sin indicar el motivo")
    expect(operationsOrderDialogsMessage("en", unmarked.body)).toContain("without stating a reason")
    // The documented marker keeps its own reason and its actionable sentence.
    expect(operationsOrderWriteErrorCopy("INVALID_DATA", "FUERA_DE_DISPONIBILIDAD").body).toBe(
      "error.agendaAvailability"
    )
    expect(operationsOrderWriteErrorCopy("INVALID_DATA", "FUERA_DE_DISPONIBILIDAD").title).not.toBe(
      unmarked.title
    )
    expect(operationsOrderWriteErrorCopy("CONFLICT", "AUSENCIA_APROBADA").body).toBe(
      "error.agendaAbsence"
    )
    // An absent marker on a 409 keeps the generic conflict copy, and uncertainty keeps its own.
    expect(operationsOrderWriteErrorCopy("CONFLICT").body).toBe("error.conflict")
    expect(operationsOrderWriteErrorCopy("UNKNOWN").body).toBe("error.unconfirmed")
    expect(operationsOrderWriteErrorCopy("UNAVAILABLE").body).toBe("error.unconfirmed")
    expect(operationsOrderWriteErrorCopy("UNKNOWN").title).not.toBe(unmarked.title)
  })
})
