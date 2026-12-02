import { describe, expect, it } from "vitest"
import {
  OperationsOrderEvidenceMessageKey,
  operationsOrderEvidenceMessage,
  orderEvidenceImageErrorKey,
  orderEvidenceListErrorKey
} from "./operations-order-evidence.messages"

// T7/S1: the WP7 evidence panel keeps its copy in this flow-owned catalog, not the shared one.
describe("Order evidence copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(operationsOrderEvidenceMessage("es", "panel.summary")).toBe("Fotos de evidencia")
    expect(operationsOrderEvidenceMessage("en", "panel.summary")).toBe("Evidence photos")
    expect(operationsOrderEvidenceMessage("es", "photo.start")).toBe("Inicio (llegada)")
    expect(operationsOrderEvidenceMessage("en", "photo.start")).toBe("Start (arrival)")
    expect(operationsOrderEvidenceMessage("es", "field.unregistered")).toBe("No registrado")
    expect(operationsOrderEvidenceMessage("en", "field.unregistered")).toBe("Not recorded")
  })

  it("resolves the photo and stage placeholders in both locales", () => {
    expect(operationsOrderEvidenceMessage("es", "photo.showLabel", { kind: "inicio" })).toBe(
      "Ver foto de inicio"
    )
    expect(operationsOrderEvidenceMessage("en", "photo.hideLabel", { kind: "end" })).toBe(
      "Hide end photo"
    )
    expect(operationsOrderEvidenceMessage("en", "photo.alt", { kind: "start" })).toBe(
      "Evidence photo of the start stage"
    )
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    expect(operationsOrderEvidenceMessage("es", "photo.showLabel")).toBe("Ver foto de {kind}")
    expect(operationsOrderEvidenceMessage("en", "photo.alt")).toBe(
      "Evidence photo of the {kind} stage"
    )
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(operationsOrderEvidenceMessage("fr" as never, "panel.summary")).toBe(
      "Fotos de evidencia"
    )
  })

  it("maps every typed list failure to authored copy, never server text", () => {
    expect(orderEvidenceListErrorKey("NOT_FOUND")).toBe("error.listNotFound")
    expect(orderEvidenceListErrorKey("UNAUTHENTICATED")).toBe("error.session")
    expect(orderEvidenceListErrorKey("INVALID_RESPONSE")).toBe("error.listInvalidResponse")
    expect(orderEvidenceListErrorKey("UNAVAILABLE")).toBe("error.listUnavailable")
    expect(orderEvidenceListErrorKey("UNCONFIGURED")).toBe("error.listUnavailable")
    expect(orderEvidenceListErrorKey("UNKNOWN")).toBe("error.listUnexpected")
  })

  it("maps every typed photo failure to authored copy, never server text", () => {
    expect(orderEvidenceImageErrorKey("NOT_FOUND")).toBe("error.photoNotFound")
    expect(orderEvidenceImageErrorKey("UNAUTHENTICATED")).toBe("error.session")
    expect(orderEvidenceImageErrorKey("INVALID_RESPONSE")).toBe("error.photoInvalidResponse")
    expect(orderEvidenceImageErrorKey("UNKNOWN")).toBe("error.photoUnexpected")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    const keys: OperationsOrderEvidenceMessageKey[] = [
      "panel.summary",
      "panel.description",
      "panel.loading",
      "panel.loadingLabel",
      "panel.deniedTitle",
      "panel.deniedDescription",
      "panel.stale",
      "panel.retry",
      "panel.emptyTitle",
      "panel.emptyDescription",
      "photo.start",
      "photo.end",
      "photo.startName",
      "photo.endName",
      "photo.show",
      "photo.hide",
      "photo.loading",
      "photo.loadingLabel",
      "photo.retry",
      "photo.alt",
      "photo.showLabel",
      "photo.hideLabel",
      "field.uploader",
      "field.registeredAt",
      "field.unregistered",
      "error.session"
    ]
    for (const key of keys) {
      expect(operationsOrderEvidenceMessage("en", key)).not.toBe(
        operationsOrderEvidenceMessage("es", key)
      )
    }
  })
})
