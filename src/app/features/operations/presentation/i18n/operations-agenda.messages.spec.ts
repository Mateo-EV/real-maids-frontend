import { describe, expect, it } from "vitest"
import {
  AgendaText,
  AGENDA_WEEKDAY_KEYS,
  OperationsAgendaMessageKey,
  operationsAgendaMessage,
  spanishAgendaText
} from "./operations-agenda.messages"

// T7d/S1: the agenda page and board keep their copy in this flow-owned catalog instead of the
// shared one, so this file pins both locales and the documented fallback.
describe("operations agenda copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(operationsAgendaMessage("es", "page.title")).toBe("Agenda")
    expect(operationsAgendaMessage("en", "page.title")).toBe("Schedule")
    expect(operationsAgendaMessage("es", "view.week")).toBe("Semana")
    expect(operationsAgendaMessage("en", "view.week")).toBe("Week")
    expect(operationsAgendaMessage("es", "staff.all")).toBe("Todo el personal")
    expect(operationsAgendaMessage("en", "staff.all")).toBe("All staff")
    expect(operationsAgendaMessage("es", "entry.unassigned")).toBe("Sin personal asignado")
    expect(operationsAgendaMessage("en", "entry.unassigned")).toBe("No staff assigned")
    expect(operationsAgendaMessage("es", "entry.notRecorded")).toBe("No registrado")
    expect(operationsAgendaMessage("en", "entry.notRecorded")).toBe("Not recorded")
  })

  it("keeps the Spanish source identical to the copy the page already rendered", () => {
    // These are the exact strings the page/board/label produced before this catalog existed.
    expect(operationsAgendaMessage("es", "agenda.section")).toBe("Programación consultada")
    expect(operationsAgendaMessage("es", "agenda.loading")).toBe("Cargando agenda…")
    expect(operationsAgendaMessage("es", "agenda.refreshing")).toBe("Actualizando agenda…")
    expect(operationsAgendaMessage("es", "agenda.retry")).toBe("Reintentar")
    expect(operationsAgendaMessage("es", "date.label")).toBe("Fecha de referencia")
    expect(operationsAgendaMessage("es", "staff.label")).toBe("Personal asignado")
    expect(operationsAgendaMessage("es", "board.unplacedNote")).toBe(
      "Turnos devueltos sin horario utilizable en esta vista."
    )
    expect(operationsAgendaMessage("es", "label.status")).toBe("Estado")
    expect(operationsAgendaMessage("es", "entry.orderId")).toBe("Orden ID")
    expect(operationsAgendaMessage("es", "label.staffId")).toBe("ID")
  })

  it("interpolates the documented placeholders and leaves an unsupplied one literal", () => {
    expect(operationsAgendaMessage("es", "agenda.outOfRangeMany", { count: 2 })).toBe(
      "2 turnos devueltos están fuera del rango solicitado y no se dibujan."
    )
    expect(operationsAgendaMessage("en", "agenda.outOfRangeMany", { count: 2 })).toBe(
      "2 returned shifts are outside the requested range and are not drawn."
    )
    expect(operationsAgendaMessage("es", "agenda.outOfRangeOne")).toBe(
      "1 turno devuelto está fuera del rango solicitado y no se dibuja."
    )
    expect(operationsAgendaMessage("en", "agenda.outOfRangeOne")).toBe(
      "1 returned shift is outside the requested range and is not drawn."
    )
    expect(operationsAgendaMessage("en", "staff.retained", { label: "Ana" })).toBe(
      "Ana · not available on this page"
    )
    expect(operationsAgendaMessage("es", "agenda.outOfRangeMany")).toContain("{count}")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(operationsAgendaMessage("fr" as never, "agenda.retry")).toBe("Reintentar")
  })

  it("keeps the English catalog complete and distinct for every authored key", () => {
    // Both locales are typed as complete: an added key cannot ship half-translated.
    const keys: OperationsAgendaMessageKey[] = [
      "page.description",
      "view.label",
      "view.day",
      "view.month",
      "date.label",
      "staff.label",
      "staff.empty",
      "staff.searchPlaceholder",
      "staff.loadError",
      "staff.retained",
      "range.required",
      "agenda.loading",
      "agenda.refreshing",
      "agenda.errorTitle",
      "agenda.stale",
      "agenda.retryHint",
      "agenda.retry",
      "agenda.section",
      "board.unplacedNote",
      "label.customer",
      "label.property",
      "label.service",
      "label.staff",
      "entry.orderId"
    ]
    for (const key of keys) {
      expect(operationsAgendaMessage("en", key), key).not.toBe(operationsAgendaMessage("es", key))
    }
  })

  it("orders the weekday short names Monday-first in both locales", () => {
    expect(AGENDA_WEEKDAY_KEYS).toEqual([
      "weekday.mon",
      "weekday.tue",
      "weekday.wed",
      "weekday.thu",
      "weekday.fri",
      "weekday.sat",
      "weekday.sun"
    ])
    expect(AGENDA_WEEKDAY_KEYS.map(key => operationsAgendaMessage("es", key))).toEqual([
      "lun",
      "mar",
      "mié",
      "jue",
      "vie",
      "sáb",
      "dom"
    ])
    expect(AGENDA_WEEKDAY_KEYS.map(key => operationsAgendaMessage("en", key))).toEqual([
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
      "Sun"
    ])
  })

  it("exposes the Spanish source as the default translator of the label helpers", () => {
    const text: AgendaText = spanishAgendaText()
    expect(text("entry.unassigned")).toBe("Sin personal asignado")
    expect(text("entry.notRecorded")).toBe("No registrado")
    expect(text("label.status")).toBe("Estado")
  })
})
