import { afterEach, describe, expect, it, vi } from "vitest"
import { HttpTestingController } from "@angular/common/http/testing"
import { TestBed } from "@angular/core/testing"
import {
  properties,
  requestDto,
  setupUpdate,
  typeDto,
  types,
  propertyDto
} from "../../components/service-request-editor/service-request-update.testing"

afterEach(() => {
  try {
    TestBed.inject(HttpTestingController).verify()
  } finally {
    vi.restoreAllMocks()
  }
})

/**
 * T7/S1: the detail page owns the request workflow dialogs it opens (edit, cancellation and order
 * creation). They are attached from the root injector, so the page hands each one the reactive
 * locale it renders; this file watches only that handoff through the public DOM.
 */
describe("T7 request detail dialog localization", () => {
  it("opens its three owned dialogs in the session locale, including edit and cancellation", async () => {
    const s = await setupUpdate({ locale: () => "en" })
    s.read().flush(requestDto())
    await s.settle()
    expect(s.root().textContent).toContain("Edit request")

    await s.click("Edit request")
    const editor = s.dialog()
    expect(editor.textContent).toContain("Edit request")
    expect(editor.textContent).toContain("The customer does not change.")
    expect(editor.textContent).not.toContain("Editar solicitud")
    s.http.expectOne(properties).flush([propertyDto()])
    s.http.expectOne(types).flush([typeDto()])
    await s.settle()
    await s.click("Cancel", editor)
    expect(s.editor()).toBeNull()

    await s.click("Cancel request")
    const cancel = document.querySelector<HTMLElement>("app-service-request-cancel-dialog")
    expect(cancel, "cancellation confirmation").not.toBeNull()
    expect(cancel!.textContent).toContain("Cancel request")
    expect(cancel!.textContent).toContain("Reason (required)")
    expect(cancel!.textContent).not.toContain("Motivo (obligatorio)")
    await s.click("Cancel", cancel!)
    expect(document.querySelector("app-service-request-cancel-dialog")).toBeNull()

    await s.click("Create order")
    const order = document.querySelector<HTMLElement>("app-service-order-create-dialog")
    expect(order, "order creation confirmation").not.toBeNull()
    expect(order!.textContent).toContain("Create order")
    expect(order!.textContent).toContain("Estimated amount (optional)")
    expect(order!.textContent).not.toContain("Importe estimado")
    s.http.expectNone(r => r.method === "POST")
  })
})
