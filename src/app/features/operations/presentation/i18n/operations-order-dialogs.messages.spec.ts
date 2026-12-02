import { describe, expect, it } from "vitest"
import type { OperationsErrorCode } from "../../domain/errors/operations.error"
import {
  OperationsOrderDialogsMessageKey,
  operationsOrderDialogsMessage,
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
      "error.unconfirmed"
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
})
