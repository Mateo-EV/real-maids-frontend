import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { Component, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { BehaviorSubject, EMPTY } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { CustomersStore } from "@/app/features/customers/presentation/state/customers.store"
import { FieldStaffStore } from "@/app/features/field-operations/presentation/state/field-staff.store"
import { provideOperationsRequestReads } from "../../../operations.providers"
import { ServiceOrdersPage } from "./service-orders-page"
import { ordersDtoPage } from "./service-orders-page.testing"

// T7c/S1: the order inbox resolves its authored copy through the operations-orders catalog and the
// `LocaleScope` the admin shell installs. Backend values never travel through that catalog.
const api = "https://api.example.test/api/ordenes"
const inbox = "/admin/operations/orders"
const deadline = 4102444800000

@Component({ template: "<p>Future destination</p>" })
class NavigationTarget {}

/** The pickers read real catalog stores in production; this leaf stubs their page. */
const customersStub = {
  selectQuery: () => ({ result: undefined, loading: false, refreshing: false, error: undefined }),
  observeQuery: () => EMPTY
}
const staffStub = {
  selectStaff: () => ({ result: undefined, loading: false, refreshing: false, error: undefined }),
  observeStaff: () => EMPTY
}

async function setup(options: { locale?: AppLocale; total?: number } = {}) {
  TestBed.resetTestingModule()
  const locale = signal<AppLocale>(options.locale ?? "en")
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Caller", "caller@example.test", null, deadline, 19)
  )
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideOperationsRequestReads(),
      provideLocaleScope(() => () => locale()),
      provideRouter([
        { path: "admin/operations/orders", component: ServiceOrdersPage },
        { path: "admin/operations/orders/:id", component: NavigationTarget }
      ]),
      { provide: CustomersStore, useValue: customersStub },
      { provide: FieldStaffStore, useValue: staffStub },
      { provide: API_URL, useValue: "https://api.example.test" },
      { provide: AuthStore, useValue: { session: () => session.value } },
      {
        provide: ObserveAuthSessionUseCase,
        useValue: { execute: () => session.asObservable() }
      }
    ]
  })
  const harness = await RouterTestingHarness.create(inbox)
  const settle = async () => {
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }
  await settle()
  const element = harness.routeNativeElement!
  const http = TestBed.inject(HttpTestingController)
  /** Missing behavior fails here synchronously; no polling or timeouts. */
  const request = () => {
    const pending = http.expectOne(r => r.url === api)
    expect(pending.request.method).toBe("GET")
    return pending
  }
  const text = () => element.textContent ?? ""
  return { locale, element, text, http, settle, request }
}

afterEach(() => {
  try {
    TestBed.inject(HttpTestingController).verify()
  } finally {
    vi.restoreAllMocks()
  }
})

describe("ServiceOrdersPage locale copy", () => {
  it("renders its authored English copy while backend values stay literal", async () => {
    const page = await setup()
    expect(page.element.querySelector("h1")?.textContent).toContain("Service orders")
    expect(page.text()).toMatch(/Loading orders/)
    expect(page.element.querySelector("hlm-spinner")?.getAttribute("aria-label")).toBe(
      "Loading orders"
    )
    page.request().flush(ordersDtoPage(0, 20, 45))
    await page.settle()
    const records = page.element.querySelector("[catalogMobile]")!
    expect(records.getAttribute("aria-label")).toBe("Registered service orders")
    for (const authored of [
      "Order / customer",
      "Property",
      "Service",
      "Status",
      "Schedule",
      "Estimated amount",
      "Actions",
      "View detail",
      "1–20 of 45 records",
      "Estado suministrado",
      "Cliente suministrado",
      "Oficina norte",
      "08:15:00.123456789"
    ])
      expect(page.text()).toContain(authored)
    // The supplied service type is the one shared presentation label: translated, not literal.
    expect(page.text()).toContain("Deep Cleaning")
    expect(page.text()).not.toContain("Limpieza profunda")
    const detail = page.element.querySelector<HTMLAnchorElement>(`a[href^="${inbox}/17"]`)!
    expect(detail.getAttribute("aria-label")).toBe(
      "View order OS-17 detail for Cliente suministrado"
    )
    expect(page.element.querySelector("nav[aria-label]")?.getAttribute("aria-label")).toBe(
      "Order pagination"
    )
    const customer = page.element.querySelector<HTMLButtonElement>("button#orders-filter-customer")!
    expect(customer.getAttribute("aria-label")).toBe("Customer")
    expect(customer.textContent?.trim()).toBe("All customers")
    const staff = page.element.querySelector<HTMLButtonElement>("button#orders-filter-staff")!
    expect(staff.getAttribute("aria-label")).toBe("Staff")
    expect(staff.textContent?.trim()).toBe("All staff")
    const status = page.element.querySelector<HTMLSelectElement>("select#orders-filter-status")!
    expect(
      Array.from(status.options).map(option => [option.value, option.textContent?.trim()])
    ).toEqual([
      ["", "All states"],
      ["PENDIENTE", "Pending"],
      ["PROGRAMADA", "Scheduled"],
      ["EN_PROCESO", "In progress"],
      ["COMPLETADA", "Completed"],
      ["PAGADO", "Paid"],
      ["CANCELADA", "Cancelled"]
    ])
    page.http.expectNone(() => true)
  })

  it("re-renders a confirmed locale change without another server read", async () => {
    const page = await setup()
    page.request().flush(ordersDtoPage(0, 20, 45))
    await page.settle()
    expect(page.text()).toContain("1–20 of 45 records")
    expect(page.text()).toContain("Deep Cleaning")
    page.locale.set("es")
    await page.settle()
    expect(page.element.querySelector("h1")?.textContent).toContain("Órdenes de servicio")
    expect(page.text()).toContain("1–20 de 45 registros")
    // The same supplied type now prints its Spanish label: one label, two languages.
    expect(page.text()).toContain("Limpieza profunda")
    expect(page.text()).not.toContain("Deep Cleaning")
    page.http.expectNone(() => true)
  })

  it("keeps failure copy in English without printing the server text", async () => {
    const page = await setup()
    page
      .request()
      .flush({ mensaje: "Private backend message" }, { status: 403, statusText: "Failure" })
    await page.settle()
    const alert = page.element.querySelector('[role="alert"]')
    expect(alert?.textContent).toContain("You do not have permission to consult orders.")
    // A first failed read has no retained data, so no stale notice is claimed.
    expect(alert?.textContent).not.toContain("The data may be out of date.")
    expect(page.text()).toContain("Retry")
    expect(page.text()).toContain("Unverified results")
    expect(page.text()).not.toContain("Private backend message")
  })

  it("states a verified empty page in English", async () => {
    const page = await setup({ total: 0 })
    page.request().flush(ordersDtoPage(0, 20, 0))
    await page.settle()
    expect(page.text()).toContain("No orders")
    expect(page.text()).toContain("The server returned no orders for this query.")
    expect(page.text()).toContain("0–0 of 0 records")
    page.http.expectNone(() => true)
  })
})
