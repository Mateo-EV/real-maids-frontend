import { AuthError } from "@/app/features/auth/domain/errors/auth.error"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { Result } from "@/app/shared/utils/result"
import { TestBed } from "@angular/core/testing"
import { firstValueFrom, of, Subject } from "rxjs"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { GetCurrentUserUseCase } from "../../application/use-cases/get-current-user.use-case"
import { InvalidateAuthSessionUseCase } from "../../application/use-cases/invalidate-auth-session.use-case"
import { LoginUseCase } from "../../application/use-cases/login.use-case"
import { LogoutUseCase } from "../../application/use-cases/logout.use-case"
import { ObserveAuthSessionUseCase } from "../../application/use-cases/observe-auth-session.use-case"
import { UpdateLanguageUseCase } from "../../application/use-cases/update-language.use-case"
import { AuthStore } from "./auth.store"

const spanish = AuthSession.create(
  "Cliente Portal",
  "cliente@example.test",
  "Cliente",
  null,
  12,
  4,
  "es",
  [],
  false
)
const english = AuthSession.create(
  "Cliente Portal",
  "cliente@example.test",
  "Cliente",
  null,
  12,
  4,
  "en",
  [],
  false
)
const params = { language: "en" as const }

describe("AuthStore own language preference", () => {
  const updateLanguage = vi.fn()
  const login = vi.fn()
  const logout = vi.fn()
  const me = vi.fn()
  const invalidate = vi.fn()
  let changes: Subject<AuthSession | null>
  let store: InstanceType<typeof AuthStore>

  beforeEach(() => {
    updateLanguage.mockReset()
    login.mockReset()
    logout.mockReset()
    me.mockReset()
    invalidate.mockReset()
    changes = new Subject()
    TestBed.configureTestingModule({
      providers: [
        AuthStore,
        { provide: ObserveAuthSessionUseCase, useValue: { execute: () => changes } },
        { provide: InvalidateAuthSessionUseCase, useValue: { execute: invalidate } },
        { provide: LoginUseCase, useValue: { execute: login } },
        { provide: LogoutUseCase, useValue: { execute: logout } },
        { provide: GetCurrentUserUseCase, useValue: { execute: me } },
        { provide: UpdateLanguageUseCase, useValue: { execute: updateLanguage } }
      ]
    })
    store = TestBed.inject(AuthStore)
  })

  it("publishes the confirmed locale carried by the returned profile", async () => {
    changes.next(spanish)
    expect(store.language()).toBe("es")
    updateLanguage.mockReturnValue(of(Result.success(english)))

    const result = await firstValueFrom(store.updateLanguage(params))

    expect(updateLanguage).toHaveBeenCalledOnce()
    expect(updateLanguage).toHaveBeenCalledWith(params)
    expect(result).toMatchObject({ success: true })
    expect(store.session()).toBe(english)
    expect(store.language()).toBe("en")
    expect(store.isAuthenticated()).toBe(true)
    expect(logout).not.toHaveBeenCalled()
    expect(invalidate).not.toHaveBeenCalled()
    expect(store.languageUpdating()).toBe(false)
  })

  it("exposes the pending state while the write is in flight", async () => {
    changes.next(spanish)
    const response = new Subject<Result<AuthSession, AuthError>>()
    updateLanguage.mockReturnValue(response)

    const pending = firstValueFrom(store.updateLanguage(params))
    expect(store.languageUpdating()).toBe(true)
    expect(store.language()).toBe("es")
    // No optimistic update: the previous locale stays published until the write is confirmed.
    expect(store.session()).toBe(spanish)

    response.next(Result.success(english))
    expect(await pending).toMatchObject({ success: true })
    expect(store.languageUpdating()).toBe(false)
    expect(store.language()).toBe("en")
  })

  it("refuses a duplicate submission while a write is pending", async () => {
    changes.next(spanish)
    const response = new Subject<Result<AuthSession, AuthError>>()
    updateLanguage.mockReturnValue(response)

    const pending = firstValueFrom(store.updateLanguage(params))
    expect(await firstValueFrom(store.updateLanguage(params))).toMatchObject({
      success: false,
      error: { code: "CONFLICT" }
    })
    expect(updateLanguage).toHaveBeenCalledOnce()

    response.next(Result.success(english))
    expect(await pending).toMatchObject({ success: true })
    expect(store.languageUpdating()).toBe(false)
  })

  it("refuses an unknown language before dispatch", async () => {
    changes.next(spanish)

    const result = await firstValueFrom(
      store.updateLanguage({ language: "fr" } as unknown as { language: "en" })
    )

    expect(result).toMatchObject({ success: false, error: { code: "INVALID_LANGUAGE" } })
    expect(updateLanguage).not.toHaveBeenCalled()
    expect(store.session()).toBe(spanish)
    expect(store.language()).toBe("es")
    expect(store.languageUpdating()).toBe(false)
  })

  it("keeps the verified session and locale when the write is refused", async () => {
    changes.next(spanish)
    updateLanguage.mockReturnValue(of(Result.failure(new AuthError("FORBIDDEN"))))

    const result = await firstValueFrom(store.updateLanguage(params))

    expect(result).toMatchObject({ success: false, error: { code: "FORBIDDEN" } })
    expect(store.session()).toBe(spanish)
    expect(store.language()).toBe("es")
    expect(store.languageUpdating()).toBe(false)
    expect(invalidate).not.toHaveBeenCalled()
    expect(logout).not.toHaveBeenCalled()
  })

  it("keeps the verified session when the source fails closed before dispatch", async () => {
    changes.next(spanish)
    // The stored credentials stopped belonging to the verified profile: the transport refuses
    // without dispatching, and that refusal is not a logout.
    updateLanguage.mockReturnValue(of(Result.failure(new AuthError("INVALID_CREDENTIALS"))))

    const result = await firstValueFrom(store.updateLanguage(params))

    expect(result).toMatchObject({ success: false, error: { code: "INVALID_CREDENTIALS" } })
    expect(store.session()).toBe(spanish)
    expect(store.language()).toBe("es")
    expect(store.languageUpdating()).toBe(false)
    expect(invalidate).not.toHaveBeenCalled()
    expect(logout).not.toHaveBeenCalled()
  })

  it("keeps a pending write through a same-session renewal and applies its confirmation", async () => {
    changes.next(spanish)
    const response = new Subject<Result<AuthSession, AuthError>>()
    updateLanguage.mockReturnValue(response)
    const pending = firstValueFrom(store.updateLanguage(params))

    // An access-credential renewal republishes the same session; it is not a replacement.
    changes.next(spanish)
    expect(store.languageUpdating()).toBe(true)

    response.next(Result.success(english))
    expect(await pending).toMatchObject({ success: true })
    expect(store.language()).toBe("en")
  })

  it("rejects a late confirmation after logout", async () => {
    changes.next(spanish)
    const response = new Subject<Result<AuthSession, AuthError>>()
    updateLanguage.mockReturnValue(response)
    const pending = firstValueFrom(store.updateLanguage(params))

    store.logout()
    response.next(Result.success(english))

    expect(await pending).toMatchObject({ success: false, error: { code: "CANCELLED" } })
    expect(store.session()).toBeNull()
    expect(store.language()).toBeNull()
    expect(store.languageUpdating()).toBe(false)
  })

  it("rejects a late confirmation from a replaced session", async () => {
    changes.next(spanish)
    const response = new Subject<Result<AuthSession, AuthError>>()
    updateLanguage.mockReturnValue(response)
    const pending = firstValueFrom(store.updateLanguage(params))

    const replaced = AuthSession.create(
      "Otra Persona",
      "otra@example.test",
      "Administrador",
      null,
      13,
      1,
      "es",
      [],
      false
    )
    login.mockReturnValue(of(Result.success(replaced)))
    store.login({ email: replaced.email, password: "Definitiva2" }).subscribe()
    response.next(Result.success(english))

    expect(await pending).toMatchObject({ success: false, error: { code: "CANCELLED" } })
    expect(store.session()).toBe(replaced)
    expect(store.language()).toBe("es")
    expect(store.languageUpdating()).toBe(false)
  })
})
