import { LoginUseCase } from "@/app/features/auth/application/use-cases/login.use-case"
import { LogoutUseCase } from "@/app/features/auth/application/use-cases/logout.use-case"
import { Result } from "@/app/shared/utils/result"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { LoginParams } from "@/app/features/auth/domain/params/login.params"
import { ChangePasswordParams } from "@/app/features/auth/domain/params/change-password.params"
import {
  UpdateLanguageParams,
  isLanguagePreference
} from "@/app/features/auth/domain/params/update-language.params"
import { computed, DestroyRef, inject, Injector } from "@angular/core"
import { AuthError } from "../../domain/errors/auth.error"
import { patchState, signalStore, withComputed, withMethods, withState } from "@ngrx/signals"
import { catchError, defaultIfEmpty, defer, finalize, map, Observable, of, take, tap } from "rxjs"
import { GetCurrentUserUseCase } from "../../application/use-cases/get-current-user.use-case"
import { ObserveAuthSessionUseCase } from "../../application/use-cases/observe-auth-session.use-case"
import { InvalidateAuthSessionUseCase } from "../../application/use-cases/invalidate-auth-session.use-case"
import { ChangePasswordUseCase } from "../../application/use-cases/change-password.use-case"
import { UpdateLanguageUseCase } from "../../application/use-cases/update-language.use-case"

interface AuthState {
  readonly session: AuthSession | null
  /** One own-preference write at a time; the shell disables the control from this signal. */
  readonly languageUpdating: boolean
}

const initialState: AuthState = {
  session: null,
  languageUpdating: false
}

export const AuthStore = signalStore(
  { providedIn: "root" },
  withState(initialState),
  withComputed(({ session }) => ({
    isAuthenticated: computed(() => session() !== null),
    /** A provisional password still has to be replaced before any other authenticated screen. */
    mustChangePassword: computed(() => session()?.mustChangePassword === true),
    /** Published own language of the loaded profile; `null` means there is no verified session. */
    language: computed(() => session()?.language ?? null)
  })),
  withMethods(
    (
      store,
      loginUseCase = inject(LoginUseCase),
      logoutUseCase = inject(LogoutUseCase),
      getCurrentUserUseCase = inject(GetCurrentUserUseCase),
      observeSessionUseCase = inject(ObserveAuthSessionUseCase),
      invalidateSessionUseCase = inject(InvalidateAuthSessionUseCase)
    ) => {
      // The password-change graph is resolved only when the forced step is used: read consumers and
      // existing auth flows never initialize it.
      const injector = inject(Injector)
      // Login/logout invalidate restoration snapshots without exposing extra store state.
      let sessionRevision = 0
      let expiryTimer: ReturnType<typeof setTimeout> | undefined
      const clear = (remote = false) => {
        sessionRevision++
        clearTimeout(expiryTimer)
        expiryTimer = undefined
        if (remote) logoutUseCase.execute()
        else invalidateSessionUseCase.execute()
        patchState(store, initialState)
      }
      const scheduleExpiry = () => {
        clearTimeout(expiryTimer)
        const expiry = store.session()?.expiresAt
        if (expiry == null) return
        if (expiry <= Date.now()) {
          clear()
          return
        }
        expiryTimer = setTimeout(scheduleExpiry, Math.min(expiry - Date.now(), 2147483647))
      }
      const sessionSubscription = observeSessionUseCase.execute().subscribe(session => {
        patchState(store, { session })
        scheduleExpiry()
      })
      inject(DestroyRef).onDestroy(() => {
        clearTimeout(expiryTimer)
        sessionSubscription.unsubscribe()
      })

      return {
        restoreSession() {
          return defer(() => {
            const loaded = store.session()
            if (loaded?.expiresAt != null && loaded.expiresAt <= Date.now()) clear()
            const revision = sessionRevision
            return defer(() => {
              const session = store.session()
              return session ? of(Result.success(session)) : getCurrentUserUseCase.execute()
            }).pipe(
              take(1),
              map(result => (result.success ? result.data : null)),
              defaultIfEmpty(null),
              catchError(() => of(null)),
              map(session => {
                if (revision !== sessionRevision) return store.session()
                patchState(store, { session })
                scheduleExpiry()
                return store.session()
              })
            )
          })
        },
        /**
         * Re-reads the profile without dropping the verified session when the read fails: a
         * transient failure must not log the person out or cancel the pending change step.
         */
        refreshSession(): Observable<AuthSession | null> {
          return defer(() => {
            const revision = sessionRevision
            return defer(() => getCurrentUserUseCase.execute(true)).pipe(
              take(1),
              map(result => (result.success ? result.data : null)),
              defaultIfEmpty(null),
              catchError(() => of(null)),
              map(session => {
                if (revision !== sessionRevision) return store.session()
                if (session !== null) {
                  patchState(store, { session })
                  scheduleExpiry()
                }
                return store.session()
              })
            )
          })
        },
        /**
         * Confirmed own password change. The use case already re-read the profile, so success carries
         * the refreshed session; a rejection keeps the current session and its pending flag.
         */
        changePassword(params: ChangePasswordParams) {
          return defer(() => {
            const revision = sessionRevision
            return injector
              .get(ChangePasswordUseCase)
              .execute(params)
              .pipe(
                map(result =>
                  revision === sessionRevision ? result : Result.failure(new AuthError("CANCELLED"))
                ),
                tap(result => {
                  if (result.success) {
                    patchState(store, { session: result.data })
                    scheduleExpiry()
                  }
                })
              )
          })
        },
        /**
         * Own language preference. Only a confirmed answer publishes a new locale: no optimistic
         * switch, no local preference storage, no automatic retry. `languageUpdating` lets the shell
         * disable its control, and a second submission is refused while one is in flight. A late
         * completion from a replaced/logged-out session is `CANCELLED` and changes nothing.
         */
        updateLanguage(params: UpdateLanguageParams): Observable<Result<AuthSession, AuthError>> {
          return defer(() => {
            if (!isLanguagePreference(params?.language))
              return of(Result.failure(new AuthError("INVALID_LANGUAGE")))
            if (store.languageUpdating()) return of(Result.failure(new AuthError("CONFLICT")))
            const revision = sessionRevision
            patchState(store, { languageUpdating: true })
            return injector
              .get(UpdateLanguageUseCase)
              .execute(params)
              .pipe(
                take(1),
                defaultIfEmpty(Result.failure(new AuthError("INVALID_RESPONSE"))),
                catchError((error: unknown) =>
                  of(
                    Result.failure(error instanceof AuthError ? error : new AuthError("UNEXPECTED"))
                  )
                ),
                map(result =>
                  revision === sessionRevision ? result : Result.failure(new AuthError("CANCELLED"))
                ),
                tap(result => {
                  if (result.success) {
                    patchState(store, { session: result.data })
                    scheduleExpiry()
                  }
                }),
                finalize(() => {
                  if (revision === sessionRevision) patchState(store, { languageUpdating: false })
                })
              )
          })
        },
        login(params: LoginParams) {
          return defer(() => {
            const revision = ++sessionRevision
            clearTimeout(expiryTimer)
            patchState(store, initialState)
            return loginUseCase.execute(params).pipe(
              map(result =>
                revision === sessionRevision ? result : Result.failure(new AuthError("CANCELLED"))
              ),
              tap(result => {
                if (result.success) {
                  patchState(store, { session: result.data })
                  scheduleExpiry()
                }
              })
            )
          })
        },
        logout(): void {
          clear(true)
        }
      }
    }
  )
)
