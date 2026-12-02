import { signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter } from "@angular/router"
import { EMPTY, of, Subject } from "rxjs"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { HotToastService } from "@ngxpert/hot-toast"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { Result } from "@/app/shared/utils/result"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { USER_SESSION_REPOSITORY } from "../../../domain/repositories/user-session.repository"
import { UserSession } from "../../../domain/entities/user-session.entity"
import { UserSessionError } from "../../../domain/errors/user-session.error"
import { UserStore } from "../../state/user.store"
import { RevokeSessionContext } from "../revoke-session-dialog/revoke-session-dialog"
import { UserSessions } from "./user-sessions"

/**
 * T6d/S1: the sessions list, its filters and its disclosure details speak the locale `/admin`
 * installs. Supplied owner/session values (name, email, id, device, IP, instants, count) stay
 * literal in both locales, and the owner/current-session handling is untouched.
 */
const sessions = [true, false].map((actual, index) =>
  UserSession.create(
    71 + index,
    842,
    "192.0.2.1",
    "Navegador",
    new Date("2025-01-01T10:00:00Z"),
    new Date("2025-02-01T10:00:00Z"),
    actual,
    "Persona del servidor",
    "real@example.test"
  )
)
const owners = Array.from({ length: 5 }, (_, i) => ({
  id: 842 + i,
  name: `Persona ${i}`,
  email: `persona${i}@example.test`,
  sessionCount: i === 0 ? 9 : 0
}))
const page = { items: owners, total: 7, offset: 0, limit: 5 }
type Page = typeof page

describe("T6d sessions list copy", () => {
  let repository: Record<string, ReturnType<typeof vi.fn>>
  beforeEach(() => {
    repository = {
      getSessionOwners: vi.fn(() => of(Result.success(page))),
      getSessionCount: vi.fn(() => of(Result.success(1007))),
      getUserSessionsByUser: vi.fn(() => of(Result.success(sessions))),
      revokeUserSession: vi.fn(() => of(Result.success(undefined))),
      revokeUserSessions: vi.fn(() => of(Result.success(undefined)))
    }
  })

  function setup(locale = signal<AppLocale>("en")) {
    TestBed.resetTestingModule()
    TestBed.configureTestingModule({
      imports: [UserSessions],
      providers: [
        provideRouter([]),
        {
          provide: AuthStore,
          useValue: {
            session: signal(AuthSession.create("Test", "test@example.test", null, null, 1))
          }
        },
        { provide: ObserveAuthSessionUseCase, useValue: { execute: () => EMPTY } },
        { provide: USER_SESSION_REPOSITORY, useValue: repository },
        { provide: UserStore, useValue: { mutationRevision: () => 0 } },
        { provide: HotToastService, useValue: { success: vi.fn() } },
        provideLocaleScope(() => () => locale())
      ]
    })
    const fixture = TestBed.createComponent(UserSessions)
    fixture.detectChanges()
    return {
      fixture,
      component: fixture.componentInstance,
      element: fixture.nativeElement as HTMLElement,
      locale,
      toast: TestBed.inject(HotToastService).success
    }
  }
  function open(element: HTMLElement, id = 842) {
    const details = element.querySelector<HTMLDetailsElement>(`[data-session-user="${id}"]`)!
    details.open = true
    details.dispatchEvent(new Event("toggle"))
    return details
  }

  it("renders its own chrome in the applied locale and keeps supplied values literal", () => {
    const { element } = setup()
    const text = element.textContent ?? ""
    expect(text).toContain("Sessions by user")
    expect(text).toContain("Open a user to see their server connections.")
    expect(text).toContain("Search name or email")
    expect(element.querySelector('[placeholder="Search name or email…"]')).not.toBeNull()
    expect(text).toContain("With sessions")
    expect(text).toContain("All")
    expect(text).not.toContain("Sesiones por usuario")
    expect(text).not.toContain("Con sesiones")
    // Supplied owner values stay exactly as the server returned them.
    expect(element.querySelector("summary")?.textContent).toContain("Persona 0")
    expect(element.querySelector("summary")?.textContent).toContain("#USR-842")
    expect(element.querySelector("summary")?.textContent).toContain("persona0@example.test")
    expect(element.querySelector("summary")?.textContent).toContain("9 sessions")
    expect(element.querySelectorAll("summary")[1].textContent).toContain("No sessions")
    expect(text).toContain("Showing 1–5 of 7 filtered users")
    expect(element.querySelector('nav[aria-label="Sessions by user pagination"]')).not.toBeNull()
  })

  it("keeps the loading, empty and read-failure states in the applied locale", () => {
    const ownersRead = new Subject<Result<Page, UserSessionError>>()
    repository["getSessionOwners"].mockReturnValueOnce(ownersRead.asObservable())
    const pending = setup()
    expect(pending.element.textContent).toContain("Loading sessions… Counts are unverified.")
    ownersRead.next(Result.success(page))
    ownersRead.complete()
    pending.fixture.detectChanges()
    expect(pending.element.textContent).not.toContain("Loading sessions…")

    repository["getSessionOwners"].mockReturnValueOnce(
      of(Result.success({ ...page, items: [], total: 0 }))
    )
    const empty = setup()
    expect(empty.element.textContent).toContain("No users for these filters")
    expect(empty.element.textContent).toContain("Try another search or reset the filters.")

    repository["getSessionOwners"].mockReturnValueOnce(
      of(Result.failure(new UserSessionError("FORBIDDEN")))
    )
    const failed = setup()
    const text = failed.element.textContent ?? ""
    expect(text).toContain("We could not load the users with sessions")
    expect(text).toContain("Retry the read; confirmed closures are not repeated.")
    expect(text).toContain("Retry sessions")
    // The domain error code stays literal; it is not routed through the catalog.
    expect(text).toContain("FORBIDDEN")
    expect(text).not.toContain("No pudimos cargar los usuarios con sesiones")
  })

  it("localizes the disclosure details, their states and their actions", () => {
    const { element, fixture } = setup()
    open(element)
    fixture.detectChanges()
    const text = element.textContent ?? ""
    expect(text).toContain("Refresh Persona 0's connections")
    expect(text).toContain("Your current session")
    expect(text).toContain("Use Sign out to close it.")
    expect(text).toContain("Close session")
    expect(text).toContain("IP address")
    expect(text).toContain("Start · UTC")
    expect(text).toContain("Expires · UTC")
    expect(
      element.querySelector('[aria-label="Close Persona del servidor\'s session on Navegador"]')
    ).not.toBeNull()
    // Supplied session values keep their literal text and instant layout.
    expect(text).toContain("192.0.2.1")
    expect(text).toContain("Navegador")
    expect(text).toContain("01/01/2025 10:00")
    expect(text).not.toContain("Tu sesión actual")
    expect(text).not.toContain("Dirección IP")
  })

  it("localizes the empty and failed detail feedback without hiding the owner summaries", () => {
    repository["getUserSessionsByUser"].mockReturnValueOnce(of(Result.success([])))
    const { element, fixture } = setup()
    open(element)
    fixture.detectChanges()
    expect(element.textContent).toContain("No active connections in this query.")
    expect(element.querySelectorAll("summary")).toHaveLength(5)

    repository["getUserSessionsByUser"].mockReturnValueOnce(
      of(Result.failure(new UserSessionError("NETWORK")))
    )
    const failed = setup()
    open(failed.element)
    failed.fixture.detectChanges()
    const text = failed.element.textContent ?? ""
    expect(text).toContain("We could not load the connections")
    expect(text).toContain("Retry Persona 0's connections")
    expect(text).toContain("NETWORK")
    expect(failed.element.querySelectorAll("summary")).toHaveLength(5)
    expect(text).not.toContain("No pudimos cargar las conexiones")
  })

  it("keeps the verified-detail stale notice in the applied locale", () => {
    const { element, fixture, component } = setup()
    open(element)
    fixture.detectChanges()
    const pending = new Subject<Result<UserSession[], UserSessionError>>()
    repository["getUserSessionsByUser"].mockReturnValueOnce(pending.asObservable())
    component.refreshDetail(842)
    fixture.detectChanges()
    expect(element.textContent).toContain("Refreshing connections…")
    pending.next(Result.failure(new UserSessionError("NETWORK")))
    pending.complete()
    fixture.detectChanges()
    expect(element.textContent).toContain("The retained connections may be out of date.")
    expect(element.querySelectorAll("article")).toHaveLength(2)
    expect(element.textContent).not.toContain("pueden estar desactualizadas")
  })

  it("re-renders a confirmed locale change without a remount", () => {
    const { element, fixture, locale } = setup()
    expect(element.textContent).toContain("Sessions by user")
    locale.set("es")
    fixture.detectChanges()
    expect(element.textContent).toContain("Sesiones por usuario")
    expect(element.textContent).not.toContain("Sessions by user")
  })

  it("hands the reactive locale and localized confirmed feedback to the revoke dialog", () => {
    const { element, fixture, component, locale, toast } = setup()
    open(element)
    fixture.detectChanges()
    const dialog = vi
      .spyOn(TestBed.inject(HlmDialogService), "open")
      .mockReturnValue(undefined as never)
    element.querySelector<HTMLButtonElement>("article button")!.click()
    const context = dialog.mock.calls[0][1]!.context as RevokeSessionContext
    expect(context.locale?.()).toBe("en")
    locale.set("es")
    expect(context.locale?.()).toBe("es")
    context.onRevoked()
    expect(toast).toHaveBeenCalledWith("Sesión de Persona del servidor cerrada")
    // The current session keeps its existing guard: no second confirmation is opened.
    component.revoke(sessions[0])
    expect(dialog).toHaveBeenCalledOnce()
    fixture.detectChanges()
  })

  it("changes no read or write when the applied locale changes", () => {
    const { element, fixture, locale } = setup()
    open(element)
    fixture.detectChanges()
    locale.set("es")
    fixture.detectChanges()
    locale.set("en")
    fixture.detectChanges()
    expect(repository["getUserSessionsByUser"]).toHaveBeenCalledOnce()
    expect(repository["getSessionOwners"]).toHaveBeenCalledOnce()
    expect(repository["revokeUserSession"]).not.toHaveBeenCalled()
  })
})
