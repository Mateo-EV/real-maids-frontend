import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { Component, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { BehaviorSubject } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { provideOperationsRequestReads } from "../../../operations.providers"
import { ServiceOrderDetailPage } from "./service-order-detail-page"
import {
  accessText,
  doorText,
  orderDetailApi,
  orderDetailDto,
  sessionDeadline
} from "./service-order-detail-page.testing"

// T7c/S1: authored copy of the order detail resolves through the operations-orders catalog and the
// `LocaleScope` the admin shell installs. Supplied order/property/schedule values stay literal, and
// the access fields keep their existing disclosure-only handling.
@Component({ template: "<p>Future destination</p>" })
class NavigationTarget {}

async function setup(options: { locale?: AppLocale } = {}) {
  TestBed.resetTestingModule()
  const locale = signal<AppLocale>(options.locale ?? "en")
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Session caller", "caller@example.test", null, sessionDeadline, 19)
  )
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: "admin/operations/orders", component: NavigationTarget },
        { path: "admin/operations/orders/:id", component: ServiceOrderDetailPage },
        { path: "admin/operations/requests/:id", component: NavigationTarget }
      ]),
      provideOperationsRequestReads(),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideLocaleScope(() => () => locale()),
      { provide: API_URL, useValue: "https://api.example.test" },
      { provide: AuthStore, useValue: { session: () => session.value } },
      {
        provide: ObserveAuthSessionUseCase,
        useValue: { execute: () => session.asObservable() }
      }
    ]
  })
  const http = TestBed.inject(HttpTestingController)
  const harness = await RouterTestingHarness.create("/admin/operations/orders/17")
  const settle = async () => {
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }
  await settle()
  const element = () => harness.routeNativeElement!
  const text = () => element().textContent ?? ""
  /** Missing behavior fails here synchronously; no polling or timeouts. */
  const pending = () => {
    const request = http.expectOne(`${orderDetailApi}/17`)
    expect(request.request.method).toBe("GET")
    return request
  }
  const field = (label: RegExp) => {
    const term = Array.from(element().querySelectorAll("dt")).find(item =>
      label.test(item.textContent ?? "")
    )
    expect(term, `Visible field ${label}`).toBeDefined()
    return term!.nextElementSibling!.textContent?.trim()
  }
  const disclosure = () => {
    const details = element().querySelector<HTMLDetailsElement>("details")
    expect(details, "Native property access disclosure").not.toBeNull()
    return details!
  }
  return { locale, text, element, http, settle, pending, field, disclosure }
}

afterEach(() => {
  try {
    TestBed.inject(HttpTestingController).verify()
  } finally {
    vi.restoreAllMocks()
    document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
  }
})

describe("ServiceOrderDetailPage locale copy", () => {
  it("renders its authored English copy while supplied values and access handling stay unchanged", async () => {
    const page = await setup()
    expect(page.element().querySelector("h1")?.textContent).toContain("Order detail")
    expect(page.text()).toMatch(/Loading order/)
    expect(page.element().querySelector("hlm-spinner")?.getAttribute("aria-label")).toBe(
      "Loading order"
    )
    page.pending().flush(orderDetailDto())
    await page.settle()
    for (const authored of [
      "Registered information for the service order",
      "Back to orders",
      "Schedule order",
      "Change team",
      "View source request",
      "Observation",
      "Current schedule",
      "Assigned staff",
      "Status history",
      "Schedules",
      "Access instructions and door code",
      "Estado suministrado",
      "OS-DET-17",
      "Cliente suministrado",
      "0.00"
    ])
      expect(page.text()).toContain(authored)
    for (const label of [
      /^order \(id\)$/i,
      /^code$/i,
      /^customer \(id\)$/i,
      /^property \(id\)$/i,
      /^service type \(id\)$/i,
      /^estimated amount$/i,
      /^created \(utc\)$/i,
      /^address$/i,
      /^area/i,
      /^pets$/i,
      /^property active$/i,
      /^staff \(id\)$/i,
      /^phone$/i,
      /^supplied role$/i,
      /^status \(code\)$/i,
      /^date \(utc\)$/i,
      /^registered by$/i
    ])
      expect(page.field(label)).toBeDefined()
    // Pets/status booleans are app copy resolved by value, not by the backend label.
    expect(page.field(/^pets$/i)).toBe("No")
    expect(page.field(/^property active$/i)).toBe("Inactive")
    // Sensitive access fields stay out of the DOM until the native disclosure is opened.
    expect(page.element().innerHTML).not.toContain("SYNTHETIC ACCESS")
    expect(page.disclosure().textContent).not.toContain(accessText)
    const details = page.disclosure()
    details.open = true
    details.dispatchEvent(new Event("toggle"))
    await page.settle()
    expect(details.textContent).toContain("Access instructions")
    expect(details.textContent).toContain("Door code")
    expect(details.textContent).toContain(accessText)
    expect(details.textContent).toContain(doorText)
    page.http.expectNone(() => true)
  })

  it("re-renders a confirmed locale change without another server read", async () => {
    const page = await setup()
    page.pending().flush(orderDetailDto())
    await page.settle()
    expect(page.text()).toContain("Status history")
    page.locale.set("es")
    await page.settle()
    expect(page.element().querySelector("h1")?.textContent).toContain("Detalle de orden")
    expect(page.text()).toContain("Historial de estados")
    page.http.expectNone(() => true)
  })

  it("prints a known service type in the applied language and follows a confirmed change", async () => {
    const page = await setup()
    const dto = orderDetailDto()
    dto.orden.tipoServicio = "Limpieza profunda"
    page.pending().flush(dto)
    await page.settle()
    // The supplied name is the shared presentation label; its supplied id stays literal.
    expect(page.field(/^service type$/i)).toBe("Deep Cleaning")
    expect(page.field(/^service type \(id\)$/i)).toBe("4")
    page.locale.set("es")
    await page.settle()
    expect(page.field(/^tipo de servicio$/i)).toBe("Limpieza profunda")
    expect(page.text()).not.toContain("Deep Cleaning")
    page.http.expectNone(() => true)
  })

  it("states verified-empty sections in English", async () => {
    const page = await setup()
    const dto = orderDetailDto()
    dto.historial = []
    dto.programaciones = []
    dto.orden.asignados = []
    dto.orden.programacion = null
    page.pending().flush(dto)
    await page.settle()
    expect(page.text()).toContain("No current schedule was returned.")
    expect(page.text()).toContain("No assigned staff was returned.")
    expect(page.text()).toContain("No statuses were returned.")
    expect(page.text()).toContain("No schedules were returned.")
    page.http.expectNone(() => true)
  })

  it("keeps denied copy in English without printing the server text", async () => {
    const page = await setup()
    page
      .pending()
      .flush({ mensaje: "Private backend message" }, { status: 403, statusText: "Failure" })
    await page.settle()
    expect(page.element().querySelector('[role="alert"]')?.textContent).toContain(
      "You do not have permission to consult this order."
    )
    expect(page.text()).toContain("Retry")
    expect(page.text()).not.toContain("Private backend message")
  })

  it("hands its reactive locale to the write dialogs it opens", async () => {
    const page = await setup()
    page.pending().flush(orderDetailDto())
    await page.settle()
    const launcher = [...page.element().querySelectorAll<HTMLButtonElement>("button")].find(
      button => button.textContent?.trim() === "Schedule order"
    )
    expect(launcher, "Schedule order launcher").toBeDefined()
    launcher!.click()
    await page.settle()
    const dialog = () => document.querySelector<HTMLElement>("app-service-order-schedule-dialog")!
    expect(dialog()).not.toBeNull()
    expect(dialog().textContent).toContain("Manual scheduling")
    expect(dialog().textContent).toContain("Confirm schedule")
    // The reason list is the same documented read; the copy does not depend on its outcome.
    page.http
      .expectOne(request => request.url.endsWith("/api/catalogos/motivos-reprogramacion"))
      .flush([])
    await page.settle()
    expect(dialog().textContent).toContain("No active reasons were returned.")
    page.locale.set("es")
    await page.settle()
    expect(dialog().textContent).toContain("Programación manual")
    expect(dialog().textContent).toContain("Confirmar programación")
    expect(dialog().textContent).not.toContain("Confirm schedule")
  })
})
