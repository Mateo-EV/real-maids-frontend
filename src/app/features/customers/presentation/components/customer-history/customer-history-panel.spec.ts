import { TestBed } from "@angular/core/testing"
import { BehaviorSubject, EMPTY } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { SESSION_LANGUAGE_SOURCE } from "@/app/core/i18n/locale-scope"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { ReadResourceState } from "@/app/shared/state/read-resource"
import { CustomerHistory } from "../../../domain/entities/customer-history"
import { customerFixture } from "../../../domain/customer.fixture"
import { CustomerError } from "../../../domain/errors/customer.error"
import { CustomerHistoryStore } from "../../state/customer-history.store"
import { CustomerHistoryPanel } from "./customer-history-panel"

const stamp = new Date("2026-01-01T00:00:00Z")
const history = (): CustomerHistory => ({
  customer: customerFixture(7, "Cliente 7"),
  requests: {
    items: [
      {
        id: 9,
        customerId: 7,
        customer: "Cliente 7",
        propertyId: 3,
        property: "Casa",
        serviceTypeId: 2,
        serviceType: "Limpieza",
        description: null,
        desiredDate: null,
        status: "Registrada",
        registeredBy: null,
        registeredAt: stamp,
        updatedAt: null
      }
    ],
    total: 1,
    offset: 0,
    limit: 20
  },
  orders: {
    items: [
      {
        id: 4,
        code: "ORD-4",
        status: "PENDIENTE",
        statusName: "Pendiente",
        requestId: 9,
        customerId: 7,
        customer: "Cliente 7",
        propertyId: 3,
        property: "Casa",
        serviceTypeId: null,
        serviceType: null,
        estimatedMinutes: null,
        estimatedAmount: "100.50",
        observation: null,
        schedule: null,
        assignees: [],
        createdAt: stamp,
        updatedAt: null
      }
    ],
    total: 1,
    offset: 0,
    limit: 20
  },
  support: {
    items: [
      {
        id: 2,
        customerId: 7,
        customer: "Cliente 7",
        orderId: null,
        orderCode: null,
        typeId: 1,
        type: "Consulta",
        requiresResponse: false,
        status: "RECIBIDA",
        statusName: "Recibida",
        subject: "Asunto",
        description: "Descripción suministrada",
        registeredAt: stamp,
        closedAt: null
      }
    ],
    total: 1,
    offset: 0,
    limit: 20
  }
})

type HistoryRead = ReadResourceState<CustomerHistory | null, CustomerError>

/** Mounts the panel with the projection state under test; reads are answered by the owner store. */
function setup(read: HistoryRead, locale?: () => AppLocale) {
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Test", "test@example.test", null, Date.now() + 600000, 7)
  )
  const store = {
    selectHistory: vi.fn(() => read),
    loadHistory: vi.fn(() => EMPTY)
  }
  TestBed.configureTestingModule({
    imports: [CustomerHistoryPanel],
    providers: [
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      { provide: CustomerHistoryStore, useValue: store },
      ...(locale ? [{ provide: SESSION_LANGUAGE_SOURCE, useValue: locale }] : [])
    ]
  })
  const fixture = TestBed.createComponent(CustomerHistoryPanel)
  fixture.componentRef.setInput("customerId", 7)
  fixture.componentRef.setInput("ownerChanged$", EMPTY)
  fixture.detectChanges()
  const root = fixture.nativeElement as HTMLElement
  return { fixture, root, store }
}

const loaded = (data: CustomerHistory): HistoryRead => ({
  data,
  loaded: true,
  pendingReads: 0,
  refreshing: false,
  expires: 0,
  error: undefined
})
const failed = (code: CustomerError["code"], data: CustomerHistory | null): HistoryRead => ({
  data,
  loaded: data !== null,
  pendingReads: 0,
  refreshing: false,
  expires: 0,
  error: new CustomerError(code)
})

afterEach(() => vi.restoreAllMocks())

// T5/S1: the panel's own copy travels through the owned catalog; the supplied projections and the
// permission/error/empty distinctions stay exactly as they were.
describe("WP5 customer history copy and distinctions", () => {
  it("renders its own copy in English while supplied records stay literal", () => {
    const { root } = setup(loaded(history()), () => "en")
    expect(root.textContent).toContain("Service requests")
    expect(root.textContent).toContain("Service orders")
    expect(root.textContent).toContain("Customer support")
    expect(root.textContent).toContain("Records 1–1 of 1")
    expect(root.textContent).toContain("Request #9")
    expect(root.textContent).toContain("Desired date:")
    expect(root.textContent).toContain("Registered (UTC):")
    expect(root.textContent).toContain("Estimated amount:")
    expect(root.textContent).toContain("Closed (UTC):")
    expect(root.textContent).toContain("Not registered")
    // Supplied content never travels through the catalog.
    expect(root.textContent).toContain("Casa")
    expect(root.textContent).toContain("Registrada")
    expect(root.textContent).toContain("Limpieza")
    expect(root.textContent).toContain("Pendiente")
    expect(root.textContent).toContain("100.50")
    expect(root.textContent).toContain("ORD-4")
    expect(root.textContent).toContain("Descripción suministrada")
    expect(root.textContent).toContain("Recibida")
    expect(root.textContent).not.toContain("Solicitudes de servicio")
  })

  it("keeps the definitive absence distinct and offers no retry for it", () => {
    const { root } = setup(failed("CUSTOMER_NOT_FOUND", null), () => "en")
    const alert = root.querySelector("[role='alert']")!
    expect(alert.getAttribute("data-history-unavailable")).toBe("")
    expect(alert.textContent).toContain("The history is no longer available.")
    expect(alert.textContent).toContain(
      "The customer does not exist or is not available for this session. Loading it again will not change the result."
    )
    expect(root.textContent).not.toContain("The history could not be loaded.")
    expect([...root.querySelectorAll("button")].map(b => b.textContent?.trim())).not.toContain(
      "Retry history"
    )
    expect(root.querySelector("section")).toBeNull()
  })

  it("keeps a transient failure retryable, retains verified records and names the staleness", () => {
    const { root, store } = setup(failed("FORBIDDEN", history()), () => "en")
    const alert = root.querySelector("[role='alert']")!
    expect(alert.getAttribute("data-history-unavailable")).toBeNull()
    expect(alert.textContent).toContain("The history could not be loaded.")
    expect(alert.textContent).toContain(
      "It may not be available for your session. Retry the request."
    )
    expect(alert.textContent).toContain("The data may be out of date.")
    // Verified rows survive a failed revalidation instead of turning into a false empty result.
    expect(root.textContent).toContain("Request #9")
    const retry = [...root.querySelectorAll("button")].find(
      b => b.textContent?.trim() === "Retry history"
    )
    expect(retry).toBeDefined()
    retry!.click()
    expect(store.loadHistory).toHaveBeenCalledWith(7, 20, true)
  })

  it("keeps the authored Spanish when nothing applies another locale", () => {
    const { root } = setup(loaded(history()))
    expect(root.textContent).toContain("Solicitudes de servicio")
    expect(root.textContent).toContain("Registros 1–1 de 1")
    expect(root.textContent).toContain("Fecha deseada:")
    expect(root.textContent).toContain("Cierre (UTC):")
    expect(root.textContent).toContain("No registrado")
  })
})
