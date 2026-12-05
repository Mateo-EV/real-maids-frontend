import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { Component, PLATFORM_ID } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter, Router } from "@angular/router"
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
import { agendaWeekWindow, civilToday } from "../../navigation/agenda-calendar"
import { agendaDto } from "../../state/agenda.testing"
import { WeeklyOwnAgendaPage } from "./weekly-own-agenda-page"

@Component({ selector: "app-agenda-own-destination", template: "Detail destination" })
class Destination {}

const ownApi = "https://api.example.test/api/agenda/propia"
const operationsApi = "https://api.example.test/api/agenda"
const caller = (id = 19, deadline = 4102444800000) =>
  AuthSession.create("Caller", `caller${id}@example.test`, "CLIENTE", deadline, id)

/** The two real route configurations this page is mounted with, one per private experience. */
const portalData = { ownAgenda: { read: "own", detail: "/portal/services" } }
const staffData = { ownAgenda: { read: "operations", detail: "/staff/services" } }

async function setup(
  options: {
    platform?: "browser" | "server"
    guest?: boolean
    session?: BehaviorSubject<AuthSession | null>
    locale?: () => AppLocale | null
    data?: unknown
  } = {}
) {
  const session = options.session ?? new BehaviorSubject<AuthSession | null>(caller())
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideOperationsRequestReads(),
      provideRouter([
        {
          path: "portal/agenda",
          component: WeeklyOwnAgendaPage,
          data: options.data ?? portalData
        },
        { path: "portal/services/:id", component: Destination },
        { path: "staff/agenda", component: WeeklyOwnAgendaPage, data: options.data ?? staffData },
        { path: "staff/services/:id", component: Destination }
      ]),
      { provide: API_URL, useValue: "https://api.example.test" },
      { provide: PLATFORM_ID, useValue: options.platform ?? "browser" },
      { provide: AuthStore, useFactory: () => ({ session: () => session.value }) },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      ...(options.locale ? provideLocaleScope(() => options.locale!) : [])
    ]
  })
  const target = options.data === staffData ? "/staff/agenda" : "/portal/agenda"
  const harness = await RouterTestingHarness.create(target)
  const settle = async () => {
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }
  await settle()
  return {
    harness,
    element: harness.routeNativeElement as HTMLElement,
    http: TestBed.inject(HttpTestingController),
    session,
    settle
  }
}

/** A different civil day of the SAME Monday→Sunday week: the range does not change. */
function sameWeekDate(element: HTMLElement, value: string): void {
  const control = element.querySelector("input[type='date']") as HTMLInputElement
  control.value = value
  control.dispatchEvent(new Event("input"))
}

function retryButton(element: HTMLElement): HTMLButtonElement {
  const button = Array.from(element.querySelectorAll("button")).find(candidate =>
    candidate.textContent?.includes("Reintentar")
  )
  if (!button) throw new Error("Expected the explicit retry action")
  return button as HTMLButtonElement
}

/** The seeded window: the Monday→Sunday week of the browser's own civil day. */
function currentWeek(): { from: string; until: string } {
  const week = agendaWeekWindow(civilToday())
  if (!week) throw new Error("Expected a current civil week")
  return week
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/**
 * T3/S3–S5 — one reusable weekly view for both private portals.
 *
 * It is literally the same component mounted by `/portal/agenda` and `/staff/agenda`: only the route
 * data decides which documented read serves the window and where an order opens. The board,
 * geometry, response decoder and store are the ones Operations already uses, so nothing here copies
 * the calendar.
 */
describe("WeeklyOwnAgendaPage — customer portal", () => {
  /** A Sunday, so the seeded window proves the week closes on its own Sunday, not the next Monday. */
  const sunday = () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date(2026, 9, 11, 10, 30, 0))
  }

  it("opens on the Monday→Sunday week of the browser's civil day with only the range", async () => {
    sunday()
    const s = await setup()
    expect(currentWeek()).toEqual({ from: "2026-10-05", until: "2026-10-11" })

    const request = s.http.expectOne(r => r.url === ownApi)
    expect(request.request.method).toBe("GET")
    expect(request.request.params.keys().sort()).toEqual(["desde", "hasta"])
    expect(request.request.params.get("desde")).toBe("2026-10-05")
    expect(request.request.params.get("hasta")).toBe("2026-10-11")
    // No customer, staff or permission claim travels: the backend resolves the caller.
    expect(request.request.params.has("idCliente")).toBe(false)
    expect(request.request.params.has("idPersonal")).toBe(false)

    const element = s.element
    expect(element.querySelector("app-catalog-frame")?.textContent).toContain("Mi agenda")
    expect(element.querySelector("input[type='date']")?.getAttribute("id")).toBe("own-agenda-date")
    expect(element.textContent).toContain("Semana de lunes a domingo")
    // Loading is announced while the read is in flight.
    expect(element.querySelector("[role='status']")?.textContent).toContain("Cargando agenda…")

    request.flush([])
    await s.settle()
    // Verified empty: the board draws the queried window instead of a no-results sentence...
    const board = element.querySelector(".agenda-board")
    expect(board?.getAttribute("data-agenda-empty")).toBe("true")
    expect(
      Array.from(element.querySelectorAll<HTMLElement>("[data-agenda-date]")).map(cell =>
        cell.getAttribute("data-agenda-date")
      )
    ).toEqual([
      "2026-10-05",
      "2026-10-06",
      "2026-10-07",
      "2026-10-08",
      "2026-10-09",
      "2026-10-10",
      "2026-10-11"
    ])
    // ...and the verified absence is stated in words too.
    expect(element.textContent).toContain("No hay servicios programados en esta semana.")
    s.http.expectNone(() => true)
  })

  it("prints the verified range, the supplied cards and opens the portal detail of an order", async () => {
    sunday()
    const s = await setup()
    s.http
      .expectOne(r => r.url === ownApi)
      .flush([{ ...agendaDto(), fecha: "2026-10-07", asignados: [] }])
    await s.settle()
    const element = s.element
    expect(element.textContent).toContain("Semana · 2026-10-05 → 2026-10-11")
    const card = element.querySelector('[data-agenda-order-id="17"]') as HTMLElement
    expect(card).not.toBeNull()
    expect(card.textContent).toContain("OS-17")
    expect(card.textContent).toContain("Cliente suministrado")
    // The customer projection never receives the team, so it never claims one is missing.
    expect(card.textContent).not.toContain("Sin personal asignado")
    expect(card.getAttribute("aria-label")).not.toContain("Sin personal asignado")

    card.click()
    await s.settle()
    expect(TestBed.inject(Router).url).toBe("/portal/services/17")
    s.http.expectNone(() => true)
  })

  it("keeps the reference date as the only way to move the week and drops unrelated rows", async () => {
    sunday()
    const s = await setup()
    s.http
      .expectOne(r => r.url === ownApi)
      .flush([{ ...agendaDto(), fecha: "2026-10-07", asignados: [] }])
    await s.settle()
    expect(s.element.querySelector('[data-agenda-order-id="17"]')).not.toBeNull()

    const control = s.element.querySelector("input[type='date']") as HTMLInputElement
    control.value = "2026-10-14"
    control.dispatchEvent(new Event("input"))
    await s.settle()
    // A different window clears the previous week and shows loading, never an old projection.
    expect(s.element.querySelector('[data-agenda-order-id="17"]')).toBeNull()
    const request = s.http.expectOne(r => r.url === ownApi)
    expect(request.request.params.get("desde")).toBe("2026-10-12")
    expect(request.request.params.get("hasta")).toBe("2026-10-18")
    request.flush([{ ...agendaDto(), fecha: "2026-10-14", asignados: [] }])
    await s.settle()
    expect(s.element.textContent).toContain("Semana · 2026-10-12 → 2026-10-18")
    expect(s.element.querySelector('[data-agenda-order-id="17"]')).not.toBeNull()
    s.http.expectNone(() => true)
  })

  it("renders the documented 403 with no previous record as a permission outcome plus an explicit retry", async () => {
    sunday()
    const s = await setup()
    const forbidden = () =>
      s.http
        .expectOne(r => r.url === ownApi)
        .flush({ mensaje: "PRIVATE DETAIL" }, { status: 403, statusText: "Forbidden" })
    forbidden()
    await s.settle()
    const element = s.element
    const alert = element.querySelector('[role="alert"]')!
    expect(alert.textContent).toContain("No tienes permiso para ver esta agenda.")
    expect(alert.textContent).not.toContain("PRIVATE DETAIL")
    expect(element.querySelector(".agenda-board")).toBeNull()
    // Nothing is invented as an empty agenda or an absence.
    expect(element.textContent).not.toContain("No hay servicios programados en esta semana.")

    const retry = Array.from(element.querySelectorAll("button")).find(button =>
      button.textContent?.includes("Reintentar")
    ) as HTMLButtonElement
    expect(retry).not.toBeUndefined()
    retry.click()
    await s.settle()
    const again = s.http.expectOne(r => r.url === ownApi)
    expect(again.request.params.get("desde")).toBe("2026-10-05")
    again.flush([])
    await s.settle()
    expect(s.element.querySelector('[role="alert"]')).toBeNull()
    expect(s.element.textContent).toContain("No hay servicios programados en esta semana.")
    s.http.expectNone(() => true)
  })

  it("retires a previously verified week when a read is denied, and never restores it later", async () => {
    sunday()
    const s = await setup()
    s.http
      .expectOne(r => r.url === ownApi)
      .flush([{ ...agendaDto(), fecha: "2026-10-07", asignados: [] }])
    await s.settle()
    expect(s.element.querySelector('[data-agenda-order-id="17"]')).not.toBeNull()

    // Another civil day of the same week keeps the range, so the verified week is retained while the
    // revalidation is in flight: exactly the state a denial must not leave on screen.
    sameWeekDate(s.element, "2026-10-08")
    await s.settle()
    const denied = s.http.expectOne(r => r.url === ownApi)
    expect(denied.request.params.get("desde")).toBe("2026-10-05")
    expect(denied.request.params.get("hasta")).toBe("2026-10-11")
    denied.flush({ mensaje: "PRIVATE DETAIL" }, { status: 403, statusText: "Forbidden" })
    await s.settle()

    // The denial is authoritative here: no card, no order link, no board and no supplied value.
    expect(s.element.querySelector('[data-agenda-order-id="17"]')).toBeNull()
    expect(s.element.querySelector(".agenda-board")).toBeNull()
    expect(s.element.textContent).not.toContain("Cliente suministrado")
    expect(s.element.querySelector('[role="alert"]')!.textContent).toContain(
      "No tienes permiso para ver esta agenda."
    )

    // A later transient failure cannot bring the denied records back either.
    retryButton(s.element).click()
    await s.settle()
    s.http
      .expectOne(r => r.url === ownApi)
      .flush({ mensaje: "PRIVATE DETAIL" }, { status: 500, statusText: "Server Error" })
    await s.settle()
    expect(s.element.querySelector('[data-agenda-order-id="17"]')).toBeNull()
    expect(s.element.querySelector(".agenda-board")).toBeNull()
    expect(s.element.textContent).not.toContain("Cliente suministrado")

    // Only a successful authorized read re-renders the week (here: a verified empty one).
    retryButton(s.element).click()
    await s.settle()
    s.http.expectOne(r => r.url === ownApi).flush([])
    await s.settle()
    expect(s.element.querySelector('[role="alert"]')).toBeNull()
    expect(s.element.textContent).toContain("No hay servicios programados en esta semana.")
    expect(s.element.querySelector(".agenda-board")).not.toBeNull()
    s.http.expectNone(() => true)
  })

  it("keeps the verified week with a stale notice when the same window fails transiently", async () => {
    sunday()
    const s = await setup()
    s.http
      .expectOne(r => r.url === ownApi)
      .flush([{ ...agendaDto(), fecha: "2026-10-07", asignados: [] }])
    await s.settle()
    sameWeekDate(s.element, "2026-10-08")
    await s.settle()
    s.http
      .expectOne(r => r.url === ownApi)
      .flush({ mensaje: "PRIVATE DETAIL" }, { status: 500, statusText: "Server Error" })
    await s.settle()
    // A transient failure is not a denial: the verified week stays, with retryable stale feedback.
    expect(s.element.querySelector('[data-agenda-order-id="17"]')).not.toBeNull()
    expect(s.element.querySelector('[role="alert"]')!.textContent).toContain(
      "Los datos pueden estar desactualizados."
    )
    expect(s.element.textContent).toContain("Cliente suministrado")
    s.http.expectNone(() => true)
  })

  it("renders its copy in English for an English session and keeps the values literal", async () => {
    sunday()
    const s = await setup({ locale: () => "en" })
    s.http
      .expectOne(r => r.url === ownApi)
      .flush([{ ...agendaDto(), fecha: "2026-10-07", asignados: [] }])
    await s.settle()
    const element = s.element
    expect(element.textContent).toContain("My schedule")
    expect(element.textContent).toContain(
      "The Monday-to-Sunday week that contains the reference date."
    )
    expect(element.textContent).toContain("Cliente suministrado")
    expect(
      Array.from(element.querySelectorAll(".agenda-board__weekday")).map(node =>
        node.textContent?.trim()
      )
    ).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])
  })

  it("dispatches nothing on the server, where no reference date exists", async () => {
    const s = await setup({ platform: "server" })
    s.http.expectNone(() => true)
    expect(s.element.querySelector(".agenda-board")).toBeNull()
    expect(s.element.textContent).toContain(
      "Elige una fecha de referencia para consultar tu agenda."
    )
  })

  it("dispatches nothing when the route declares no usable configuration", async () => {
    const s = await setup({ data: { ownAgenda: { read: "own", detail: "portal/services" } } })
    s.http.expectNone(() => true)
    expect(s.element.querySelector(".agenda-board")).toBeNull()
  })

  it("clears on session replacement and keeps the latest read across same-session renewal", async () => {
    sunday()
    const session = new BehaviorSubject<AuthSession | null>(caller())
    const s = await setup({ session })
    s.http
      .expectOne(r => r.url === ownApi)
      .flush([{ ...agendaDto(), fecha: "2026-10-07", asignados: [] }])
    await s.settle()
    expect(s.element.querySelector('[data-agenda-order-id="17"]')).not.toBeNull()

    // Same identity and deadline: the renewal is not a replacement.
    session.next(caller())
    await s.settle()
    expect(s.element.querySelector('[data-agenda-order-id="17"]')).not.toBeNull()
    s.http.expectNone(() => true)

    // A replaced session owns nothing: the old week disappears before the new read answers.
    session.next(caller(20))
    await s.settle()
    expect(s.element.querySelector('[data-agenda-order-id="17"]')).toBeNull()
    const request = s.http.expectOne(r => r.url === ownApi)
    request.flush([])
    await s.settle()
    expect(s.element.textContent).toContain("No hay servicios programados en esta semana.")
    s.http.expectNone(() => true)
  })
})

describe("WeeklyOwnAgendaPage — field staff", () => {
  it("reads the existing date-only operations window and opens the staff detail", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date(2026, 9, 11, 10, 30, 0))
    const s = await setup({ data: staffData })
    const request = s.http.expectOne(r => r.url === operationsApi)
    expect(request.request.params.keys().sort()).toEqual(["desde", "hasta"])
    // The backend scopes `GET /api/agenda` to the caller; no staff id is sent or invented.
    expect(request.request.params.has("idPersonal")).toBe(false)
    request.flush([{ ...agendaDto(), fecha: "2026-10-07" }])
    await s.settle()
    const element = s.element
    // Staff is Spanish-authored and keeps the supplied team projection, as Operations does.
    expect(element.textContent).toContain("Mi agenda")
    expect(element.textContent).toContain("Semana · 2026-10-05 → 2026-10-11")
    const card = element.querySelector('[data-agenda-order-id="17"]') as HTMLElement
    expect(card.textContent).toContain("Personal suministrado")
    card.click()
    await s.settle()
    expect(TestBed.inject(Router).url).toBe("/staff/services/17")
    s.http.expectNone(() => true)
  })
})
