import { describe, expect, it } from "vitest"
import {
  HrAbsenceReviewMessageKey,
  hrAbsenceReviewActionKey,
  hrAbsenceReviewDialogConfirmKey,
  hrAbsenceReviewDialogTitleKey,
  hrAbsenceReviewMessage,
  hrAbsenceReviewStatusKey,
  hrAbsenceReviewWriteErrorKey
} from "./hr-absence-review.messages"

// T8/S1: the HR absence workflow keeps its copy in this owned catalog, not the shared one.
describe("HR absence review copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(hrAbsenceReviewMessage("es", "frame.title")).toBe("Ausencias del personal")
    expect(hrAbsenceReviewMessage("en", "frame.title")).toBe("Staff absences")
    expect(hrAbsenceReviewMessage("es", "read.forbidden")).toBe(
      "No tienes permiso para revisar las ausencias del personal."
    )
    expect(hrAbsenceReviewMessage("en", "read.forbidden")).toBe(
      "You do not have permission to review staff absences."
    )
    expect(hrAbsenceReviewMessage("es", "field.reason")).toBe("Motivo")
    expect(hrAbsenceReviewMessage("en", "field.reason")).toBe("Reason")
  })

  it("resolves the placeholders of the authored copy in both locales", () => {
    expect(hrAbsenceReviewMessage("es", "footer.range", { start: 1, end: 10, total: 30 })).toBe(
      "1–10 de 30 registros"
    )
    expect(hrAbsenceReviewMessage("en", "footer.range", { start: 1, end: 10, total: 30 })).toBe(
      "1–10 of 30 records"
    )
    expect(hrAbsenceReviewMessage("es", "common.daysComplete", { days: 3 })).toBe(
      "3 días completos"
    )
    expect(hrAbsenceReviewMessage("en", "common.daysComplete", { days: 3 })).toBe("3 complete days")
    expect(hrAbsenceReviewMessage("en", "detail.title", { id: 9 })).toBe("Absence detail 9")
    expect(hrAbsenceReviewMessage("en", "filters.staffInactive", { name: "Personal 22" })).toBe(
      "Personal 22 · Inactive"
    )
    expect(hrAbsenceReviewMessage("en", "dialog.observationHelp", { max: 250 })).toContain(
      "up to 250 characters"
    )
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    expect(hrAbsenceReviewMessage("en", "footer.range")).toBe("{start}–{end} of {total} records")
    expect(hrAbsenceReviewMessage("es", "common.daysComplete")).toBe("{days} días completos")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(hrAbsenceReviewMessage("fr" as never, "detail.close")).toBe("Cerrar detalle")
  })

  it("keeps the English catalog complete for every Spanish key that differs", () => {
    const keys: HrAbsenceReviewMessageKey[] = [
      "frame.title",
      "frame.description",
      "state.loading",
      "field.days",
      "list.viewDetail",
      "empty.pageTitle",
      "toast.approved",
      "error.conflict",
      "status.PENDIENTE",
      "action.RETIRADA"
    ]
    for (const key of keys) {
      expect(hrAbsenceReviewMessage("en", key)).not.toBe(hrAbsenceReviewMessage("es", key))
    }
  })

  it("maps every closed state and decision to its own authored key", () => {
    expect(hrAbsenceReviewStatusKey("PENDIENTE")).toBe("status.PENDIENTE")
    expect(hrAbsenceReviewStatusKey("RETIRADA")).toBe("status.RETIRADA")
    expect(hrAbsenceReviewActionKey("APROBADA")).toBe("action.APROBADA")
    expect(hrAbsenceReviewActionKey("RECHAZADA")).toBe("action.RECHAZADA")
    expect(hrAbsenceReviewDialogTitleKey("CANCELADA")).toBe("dialog.title.CANCELADA")
    expect(hrAbsenceReviewDialogConfirmKey("RETIRADA")).toBe("dialog.confirm.RETIRADA")
    expect(hrAbsenceReviewMessage("en", hrAbsenceReviewStatusKey("APROBADA"))).toBe("Approved")
  })

  it("maps each documented write refusal to project-owned copy", () => {
    expect(hrAbsenceReviewMessage("es", hrAbsenceReviewWriteErrorKey("CONFLICT"))).toContain(
      "conflicto"
    )
    expect(hrAbsenceReviewMessage("en", hrAbsenceReviewWriteErrorKey("CONFLICT"))).toContain(
      "conflicts"
    )
    expect(hrAbsenceReviewMessage("en", hrAbsenceReviewWriteErrorKey("NOT_FOUND"))).toBe(
      "The absence is no longer available. Close and refresh the list."
    )
    expect(hrAbsenceReviewWriteErrorKey("UNAUTHENTICATED")).toBe("error.session")
    // An unmapped code keeps the generic sentence that never claims the write did not happen.
    expect(hrAbsenceReviewWriteErrorKey("UNKNOWN")).toBe("error.generic")
    expect(hrAbsenceReviewMessage("en", hrAbsenceReviewWriteErrorKey("UNKNOWN"))).toContain(
      "may have been processed"
    )
  })
})
