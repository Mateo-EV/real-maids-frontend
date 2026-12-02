import { Component, getDebugNode, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { EMPTY, firstValueFrom, of, Subject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { AppLocale } from "@/app/core/i18n/locale"
import { Result } from "@/app/shared/utils/result"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { UserSessionError, UserSessionErrorCode } from "../../../domain/errors/user-session.error"
import { USER_SESSION_REPOSITORY } from "../../../domain/repositories/user-session.repository"
import { UserSession } from "../../../domain/entities/user-session.entity"
import { UserSessionsStore } from "../../state/user-sessions.store"
import { RevokeSessionContext, RevokeSessionDialog } from "./revoke-session-dialog"

/**
 * T6d/S1: the revoke confirmation is a root overlay, so it resolves the locale its consumer hands
 * over through `RevokeSessionContext`. Supplied owner/session values stay literal, a stored failure
 * is resolved in the current locale instead of a frozen string, and a consumer that hands nothing
 * keeps the authored Spanish.
 */
@Component({ template: "" })
class TestHost {}

describe("T6d revoke session dialog copy", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [
        {
          provide: AuthStore,
          useValue: {
            session: signal(AuthSession.create("Test", "test@example.test", null, null, 1))
          }
        },
        { provide: ObserveAuthSessionUseCase, useValue: { execute: () => EMPTY } },
        {
          provide: USER_SESSION_REPOSITORY,
          useValue: {
            getUserSessionsByUser: () =>
              of(
                Result.success(
                  [true, false].map((current, index) =>
                    UserSession.create(
                      90 + index,
                      42,
                      "192.0.2.1",
                      "Navegador real",
                      new Date(Date.now() - 1000),
                      new Date(Date.now() + 60000),
                      current,
                      "Persona real",
                      "real@example.test"
                    )
                  )
                )
              ),
            revokeUserSession: () => of(Result.success(undefined)),
            revokeUserSessions: () => of(Result.success(undefined))
          }
        }
      ]
    })
  })
  afterEach(() => {
    document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
  })

  async function setup(locale?: ReturnType<typeof signal<AppLocale>>) {
    const sessions = TestBed.inject(UserSessionsStore)
    await firstValueFrom(sessions.loadDetails(42))
    const user = { id: 42, name: "Persona real", email: "real@example.test" },
      session = sessions.details()[42].items.find(item => !item.isCurrent)!
    const fixture = TestBed.createComponent(TestHost)
    fixture.detectChanges()
    const changed = vi.fn()
    const context: RevokeSessionContext = { user, session, onRevoked: changed }
    if (locale) context.locale = locale
    const ref = TestBed.inject(HlmDialogService).open<void, RevokeSessionContext>(
      RevokeSessionDialog,
      { context, disableClose: true, showCloseButton: false }
    )
    await fixture.whenStable()
    const element = document.querySelector<HTMLElement>("app-revoke-session-dialog")!
    const injector = getDebugNode(element)!.injector
    return {
      sessions,
      changed,
      ref,
      element,
      fixture,
      dialog: injector.get(RevokeSessionDialog)
    }
  }

  it("renders its copy in the handed-over locale and keeps supplied values literal", async () => {
    const { element } = await setup(signal<AppLocale>("en"))
    const text = element.textContent ?? ""
    expect(element.querySelector('[data-slot="dialog-title"]')?.textContent).toBe("Close session")
    expect(text).toContain("Confirm the connection you want to close.")
    expect(text).toContain("Do you want to close this session?")
    expect(text).toContain("Cancel")
    expect(text).toContain("Confirm closure")
    expect(text).not.toContain("Cerrar sesión")
    expect(text).not.toContain("Confirmar cierre")
    // Supplied identity and session values stay exactly as the server returned them.
    expect(text).toContain("Persona real")
    expect(text).toContain("#USR-42")
    expect(text).toContain("Navegador real")
    expect(text).toContain("IP: 192.0.2.1")
    expect(text).not.toContain("real@example.test")
  })

  it("keeps the authored Spanish when the consumer hands no locale", async () => {
    const { element } = await setup()
    expect(element.querySelector('[data-slot="dialog-title"]')?.textContent).toBe("Cerrar sesión")
    expect(element.textContent).toContain("¿Quieres cerrar esta sesión?")
  })

  it("resolves a stored failure in the locale applied right now, not a frozen string", async () => {
    const locale = signal<AppLocale>("en")
    const { dialog, sessions, element, fixture } = await setup(locale)
    vi.spyOn(sessions, "revokeSession").mockReturnValue(
      of(Result.failure(new UserSessionError("UNEXPECTED")))
    )
    await dialog.confirm()
    fixture.detectChanges()
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      "The session was not closed"
    )
    expect(dialog.error()).toBe("We could not close the session. Please try again.")
    locale.set("es")
    fixture.detectChanges()
    expect(dialog.error()).toBe("No pudimos cerrar la sesión. Inténtalo de nuevo.")
    expect(element.querySelector('[role="alert"]')?.textContent).toContain("No se cerró la sesión")
  })

  it.each([
    ["CURRENT_SESSION", "To close your current session, use Sign out in the account menu."],
    ["SESSION_NOT_FOUND", "The session is no longer active. Close this and back to the list."],
    [
      "VALIDATION",
      "The server rejected the closure. The current session is only closed from Sign out."
    ],
    ["FORBIDDEN", "You are not allowed to close this session."],
    ["UNAUTHENTICATED", "Sign in again to continue."],
    ["NETWORK", "We could not close the session. Please try again."]
  ] as [UserSessionErrorCode, string][])(
    "maps %s to its copy in the applied locale",
    async (code, expected) => {
      const { dialog, sessions, element, fixture, changed } = await setup(signal<AppLocale>("en"))
      vi.spyOn(sessions, "revokeSession").mockReturnValue(
        of(Result.failure(new UserSessionError(code)))
      )
      await dialog.confirm()
      fixture.detectChanges()
      expect(dialog.error()).toBe(expected)
      expect(element.querySelector('[role="alert"]')?.textContent).toContain(expected)
      expect(changed).not.toHaveBeenCalled()
    }
  )

  it("keeps the pending copy in the applied locale", async () => {
    const { dialog, sessions, element } = await setup(signal<AppLocale>("en"))
    const pending = new Subject<Result<void, UserSessionError>>()
    vi.spyOn(sessions, "revokeSession").mockReturnValueOnce(pending.asObservable())
    const running = dialog.confirm()
    TestBed.tick()
    expect(element.textContent).toContain("Closing session…")
    expect(element.querySelector('hlm-spinner[aria-label="Closing session"]')).not.toBeNull()
    pending.complete()
    await running
  })
})
