import { HttpClient, HttpErrorResponse, HttpHeaders } from "@angular/common/http"
import { DestroyRef, inject, Injectable } from "@angular/core"
import {
  catchError,
  defaultIfEmpty,
  defer,
  finalize,
  firstValueFrom,
  map,
  Observable,
  of,
  shareReplay,
  Subject,
  switchMap,
  takeUntil,
  timeout
} from "rxjs"
import { Result } from "@/app/shared/utils/result"
import { AuthError } from "../../domain/errors/auth.error"
import { AuthSession } from "../../domain/entities/auth-session.entity"
import { LoginParams } from "../../domain/params/login.params"
import { AuthPersistentSession, AuthCredentials } from "../session/auth-persistent-session"
import { authContext } from "../http/auth-http-policy"
import { loginResponse, profile } from "../http/auth-response"
import { ChangePasswordParams } from "../../domain/params/change-password.params"
import {
  isLanguagePreference,
  UpdateLanguageParams
} from "../../domain/params/update-language.params"

/**
 * The verified own profile together with the single credential snapshot it is bound to. `raw` and
 * `credentials` always come from the same read, so a bearer and the authorization it carries can
 * never be derived from two different generations.
 */
interface OwnSnapshot {
  readonly id: number
  readonly raw: string
  readonly credentials: AuthCredentials
}

@Injectable({ providedIn: "root" })
export class AuthHttpSource {
  private readonly http = inject(HttpClient)
  private readonly storage = inject(AuthPersistentSession)
  private readonly invalidated = new Subject<void>()
  private readonly changes = new Subject<AuthSession | null>()
  private loaded: AuthSession | null = null
  private loadedRaw: string | null = null
  private revision = 0
  // Last locale the backend confirmed for this session. A profile read that started before the
  // confirmation can still carry the previous value, so it may never overwrite it.
  private languageRevision = 0
  private confirmedLanguage: "es" | "en" | null = null
  private refreshFlight: Observable<string> | null = null
  private readonly destroyed = new Subject<void>()

  constructor() {
    const subscription = this.storage.changes.subscribe(() => {
      if (this.loaded && this.loadedRaw === this.storage.raw() && this.storage.read()) return
      this.invalidateLocal()
      // Shared credentials are never a trusted profile. Revalidate external renewal/login.
      if (this.storage.read()) this.me().pipe(takeUntil(this.destroyed)).subscribe()
    })
    inject(DestroyRef).onDestroy(() => {
      subscription.unsubscribe()
      this.invalidateLocal()
      this.destroyed.next()
      this.destroyed.complete()
      this.invalidated.complete()
      this.changes.complete()
    })
  }

  sessionChanges(): Observable<AuthSession | null> {
    return this.changes.asObservable()
  }

  private invalidateLocal(): void {
    this.revision++
    // The confirmed locale belongs to the session that is being replaced.
    this.languageRevision++
    this.confirmedLanguage = null
    this.loaded = null
    this.loadedRaw = null
    this.invalidated.next()
    this.changes.next(null)
  }

  /**
   * Keeps the confirmed own locale when a profile read that started before the confirmation settles
   * afterwards. Every other field of that profile stays authoritative.
   */
  private withConfirmedLanguage(session: AuthSession, readAt: number): AuthSession {
    const language = this.confirmedLanguage
    if (readAt === this.languageRevision || language === null || session.language === language)
      return session
    return AuthSession.create(
      session.name,
      session.email,
      session.role,
      session.expiresAt,
      session.id,
      session.roleId,
      language,
      session.permissions,
      session.mustChangePassword
    )
  }

  /**
   * The verified own profile and the one credential snapshot it currently owns. `raw` and
   * `credentials` come from a single read, so they always describe the same generation; the raw that
   * answered must be the one this source published, which is the only proof of ownership. `null`
   * means the stored credentials have no owner verified here, and an own write must then fail closed.
   */
  private ownSnapshot(): OwnSnapshot | null {
    const session = this.loaded
    if (!session || session.id === null) return null
    const snapshot = this.storage.snapshot()
    if (!snapshot?.credentials || snapshot.raw !== this.loadedRaw) return null
    return { id: session.id, raw: snapshot.raw, credentials: snapshot.credentials }
  }

  /**
   * Publishes a confirmed own-preference answer against the snapshot it was verified with. The tuple
   * is passed in, so publication never re-reads storage and cannot bind the profile to credentials
   * from another read; the rebound snapshot keeps later reads serving the published profile without
   * another request, including after a same-session renewal this source performed.
   */
  private publishConfirmed(session: AuthSession, snapshot: OwnSnapshot): void {
    this.loaded = session
    this.loadedRaw = snapshot.raw
    this.changes.next(session)
  }

  private publish(session: AuthSession, token: string): void {
    const raw = this.storage.raw()
    const snapshot = raw ? (JSON.parse(raw) as { credentials?: { token?: unknown } }) : null
    if (snapshot?.credentials?.token !== token) throw new AuthError("CANCELLED")
    this.loaded = session
    this.loadedRaw = raw
    this.changes.next(session)
  }

  invalidate(token?: string): void {
    if (token !== undefined && this.storage.read()?.token !== token) return
    this.storage.clear()
  }

  private failure(error: unknown): AuthError {
    if (error instanceof AuthError) return error
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) return new AuthError("INVALID_CREDENTIALS")
      if (error.status === 403) return new AuthError("FORBIDDEN")
      if (error.status === 0) return new AuthError("NETWORK")
      // The only documented 400 on this boundary is the rejected own password change. Raw backend
      // text never leaves the adapter.
      if (error.status === 400) return new AuthError("INVALID_PASSWORD_CHANGE")
    }
    return new AuthError("UNEXPECTED")
  }

  /**
   * Preference-write failures. The documented body cannot be rejected by this client, so a `400`
   * means the backend refused the value and is never reported as a password-change rejection; raw
   * backend text never leaves the adapter.
   */
  private languageFailure(error: unknown): AuthError {
    if (error instanceof AuthError) return error
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) return new AuthError("INVALID_CREDENTIALS")
      if (error.status === 403) return new AuthError("FORBIDDEN")
      if (error.status === 0) return new AuthError("NETWORK")
      if (error.status === 400) return new AuthError("INVALID_LANGUAGE")
    }
    return new AuthError("UNEXPECTED")
  }

  login(params: LoginParams): Observable<Result<void, AuthError>> {
    const body = { correo: params.email, password: params.password }
    return defer(() => {
      // Starting/replacing login is local invalidation, not remote logout.
      this.invalidateLocal()
      if (!this.storage.browser || !this.storage.origin)
        return of(Result.failure(new AuthError("UNCONFIGURED")))
      this.storage.clear()
      const expected = this.storage.raw()
      const revision = this.revision
      let established = false
      return this.http
        .post<unknown>(`${this.storage.origin}/api/auth/login`, body, {
          context: authContext(),
          transferCache: false
        })
        .pipe(
          timeout(10000),
          map(response => {
            const parsed = loginResponse(response)
            if (revision !== this.revision || this.storage.raw() !== expected)
              throw new AuthError("CANCELLED")
            if (!this.storage.write(parsed.credentials, expected)) throw new AuthError("STORAGE")
            this.publish(parsed.session, parsed.credentials.token)
            established = true
            return Result.success<void>(undefined)
          }),
          catchError(error => of(Result.failure(this.failure(error)))),
          takeUntil(this.invalidated),
          defaultIfEmpty(Result.failure(new AuthError("CANCELLED"))),
          finalize(() => {
            if (!established && revision === this.revision) this.invalidateLocal()
          })
        )
    })
  }

  me(force = false): Observable<Result<AuthSession, AuthError>> {
    return defer(() => {
      const credentials = this.storage.read()
      if (!credentials) {
        if (this.loaded) this.invalidateLocal()
        return of(Result.failure(new AuthError("INVALID_CREDENTIALS")))
      }
      if (
        !force &&
        this.loaded &&
        this.loadedRaw === this.storage.raw() &&
        credentials.accessExpiresAt > Date.now()
      )
        return of(Result.success(this.loaded))
      const revision = this.revision
      return this.accessToken().pipe(
        switchMap(token => {
          const expected = this.storage.raw()
          const languageRevision = this.languageRevision
          return this.http
            .get<unknown>(`${this.storage.origin}/api/auth/me`, {
              context: authContext(),
              headers: new HttpHeaders({ Authorization: `Bearer ${token}` }),
              transferCache: false
            })
            .pipe(
              timeout(10000),
              map(response => {
                if (revision !== this.revision || expected !== this.storage.raw())
                  throw new AuthError("CANCELLED")
                const current = this.storage.read()
                if (!current) throw new AuthError("INVALID_CREDENTIALS")
                const session = this.withConfirmedLanguage(
                  profile(response, current.sessionExpiresAt),
                  languageRevision
                )
                this.publish(session, token)
                return Result.success(session)
              })
            )
        }),
        takeUntil(this.invalidated),
        defaultIfEmpty(Result.failure(new AuthError("CANCELLED"))),
        catchError(error => {
          if (revision === this.revision) this.storage.clear()
          return of(Result.failure(this.failure(error)))
        })
      )
    })
  }

  accessToken(): Observable<string> {
    return defer(() => {
      const credentials = this.storage.read()
      if (!credentials) throw new AuthError("INVALID_CREDENTIALS")
      if (credentials.accessExpiresAt > Date.now()) return of(credentials.token)
      if (!this.refreshFlight) {
        const flight = this.refresh().pipe(
          finalize(() => {
            if (this.refreshFlight === flight) this.refreshFlight = null
          }),
          shareReplay({ bufferSize: 1, refCount: true })
        )
        this.refreshFlight = flight
      }
      return this.refreshFlight
    })
  }

  private refresh(): Observable<string> {
    return new Observable<string>(subscriber => {
      const locks = this.storage.locks
      if (!locks) {
        this.invalidate()
        subscriber.error(new AuthError("COORDINATION"))
        return
      }
      const revision = this.revision
      const abort = new AbortController()
      const cancel = new Subject<void>()
      let sent = false
      let committed = false
      let expected: string | null = null
      const invalidation = this.invalidated.subscribe(() => {
        abort.abort()
        cancel.next()
      })
      locks
        .request(
          `real-maids.auth.refresh:${this.storage.origin}`,
          { signal: abort.signal },
          async () => {
            if (subscriber.closed || revision !== this.revision) throw new AuthError("CANCELLED")
            // Another tab may have rotated while we waited for the exclusive lock.
            const credentials = this.storage.read()
            if (!credentials) throw new AuthError("INVALID_CREDENTIALS")
            if (credentials.accessExpiresAt > Date.now()) return credentials.token
            expected = this.storage.raw()
            sent = true
            // Captured before the request: a locale confirmed while it is in flight wins.
            const languageRevision = this.languageRevision
            try {
              const response = await firstValueFrom(
                this.http
                  .post<unknown>(
                    `${this.storage.origin}/api/auth/refresh`,
                    { refreshToken: credentials.refreshToken },
                    { context: authContext(), transferCache: false }
                  )
                  .pipe(timeout(10000), takeUntil(cancel))
              )
              if (
                subscriber.closed ||
                revision !== this.revision ||
                this.storage.raw() !== expected
              )
                throw new AuthError("CANCELLED")
              const parsed = loginResponse(response, credentials.sessionExpiresAt)
              if (parsed.credentials.refreshToken === credentials.refreshToken)
                throw new AuthError("INVALID_REFRESH")
              if (!this.storage.write(parsed.credentials, expected)) throw new AuthError("STORAGE")
              committed = true
              this.publish(
                this.withConfirmedLanguage(parsed.session, languageRevision),
                parsed.credentials.token
              )
              return parsed.credentials.token
            } catch (error) {
              // Ambiguous transport/cancellation must never reuse the one-time token.
              if (this.storage.raw() === expected) this.storage.clear(expected)
              throw this.failure(error)
            }
          }
        )
        .then(
          token => {
            subscriber.next(token)
            subscriber.complete()
          },
          error => subscriber.error(this.failure(error))
        )
      return () => {
        invalidation.unsubscribe()
        abort.abort()
        cancel.next()
        cancel.complete()
        if (sent && !committed && this.storage.raw() === expected) this.storage.clear(expected)
      }
    })
  }

  /**
   * Own language preference (`PATCH /api/auth/me`). Same boundary as `me()`: manual bearer, no
   * interceptor renewal or replay, and the answer must be the validated own profile echoing the
   * requested value. Nothing is published before that confirmation, nothing is retried and the
   * stored credentials are left untouched. A rejection keeps the session, like the password change:
   * a failed preference write is not a reason to drop a verified session.
   */
  updateLanguage(params: UpdateLanguageParams): Observable<Result<AuthSession, AuthError>> {
    return defer(() => {
      if (!this.storage.browser || !this.storage.origin)
        return of(Result.failure(new AuthError("UNCONFIGURED")))
      if (!isLanguagePreference(params?.language))
        return of(Result.failure(new AuthError("INVALID_LANGUAGE")))
      // The write is authorized by the verified profile, not by whatever storage holds now, and the
      // authorization and the bearer come from this one tuple: two reads of a store another tab can
      // replace are allowed to disagree, so no value is ever taken from a second read.
      const verified = this.ownSnapshot()
      if (!verified) return of(Result.failure(new AuthError("INVALID_CREDENTIALS")))
      const revision = this.revision
      return this.accessToken().pipe(
        switchMap(() => {
          // The token resolved above only proves a usable credential exists; a renewal this source
          // performed rebinds the snapshot, so the bearer is re-derived from one fresh tuple that
          // must still belong to the same verified profile.
          const current = this.ownSnapshot()
          if (revision !== this.revision || !current || current.id !== verified.id)
            throw new AuthError("INVALID_CREDENTIALS")
          return this.http
            .patch<unknown>(
              `${this.storage.origin}/api/auth/me`,
              { idioma: params.language },
              {
                context: authContext(),
                headers: new HttpHeaders({
                  Authorization: `Bearer ${current.credentials.token}`
                }),
                transferCache: false
              }
            )
            .pipe(
              timeout(10000),
              map(response => {
                // A replaced session, or credentials whose owner is not verified here, invalidates
                // this answer; the confirmed preference is never published for another account.
                if (revision !== this.revision) throw new AuthError("CANCELLED")
                // Publication is derived from exactly one verified tuple: its fixed deadline and the
                // snapshot it is bound to both come from that read, never from another one.
                const published = this.ownSnapshot()
                if (!published || published.id !== verified.id) throw new AuthError("CANCELLED")
                const session = profile(response, published.credentials.sessionExpiresAt)
                // Another account, or an answer that does not echo the requested locale, is not
                // this write's confirmation: nothing is applied and the previous locale stays.
                if (session.id !== verified.id || session.language !== params.language)
                  throw new AuthError("INVALID_PROFILE")
                this.languageRevision++
                this.confirmedLanguage = params.language
                this.publishConfirmed(session, published)
                return Result.success(session)
              })
            )
        }),
        takeUntil(this.invalidated),
        defaultIfEmpty(Result.failure(new AuthError("CANCELLED"))),
        catchError(error => of(Result.failure(this.languageFailure(error))))
      )
    })
  }

  /**
   * Own password change. The interceptor is bypassed like `me()`, so the bearer is attached here and
   * a 401 cannot replay or renew credentials. A rejected change keeps the stored session: the flag
   * stays set and the person can retry or sign out.
   */
  changePassword(params: ChangePasswordParams): Observable<Result<void, AuthError>> {
    return defer(() => {
      if (!this.storage.browser || !this.storage.origin)
        return of(Result.failure(new AuthError("UNCONFIGURED")))
      if (!this.storage.read()) return of(Result.failure(new AuthError("INVALID_CREDENTIALS")))
      const revision = this.revision
      const expected = this.storage.raw()
      return this.accessToken().pipe(
        switchMap(token =>
          this.http
            .put<unknown>(
              `${this.storage.origin}/api/auth/me/password`,
              {
                passwordActual: params.currentPassword,
                passwordNueva: params.newPassword
              },
              {
                context: authContext(),
                headers: new HttpHeaders({ Authorization: `Bearer ${token}` }),
                transferCache: false
              }
            )
            .pipe(
              timeout(10000),
              map(() => {
                if (revision !== this.revision || expected !== this.storage.raw())
                  throw new AuthError("CANCELLED")
                return Result.success<void>(undefined)
              })
            )
        ),
        takeUntil(this.invalidated),
        defaultIfEmpty(Result.failure(new AuthError("CANCELLED"))),
        catchError(error => of(Result.failure(this.failure(error))))
      )
    })
  }

  logout(): void {
    const credentials = this.storage.read()
    this.invalidateLocal()
    this.storage.clear()
    if (!credentials || !this.storage.browser || !this.storage.origin) return
    // Snapshot only; no interceptor refresh, recursion, retry, or claimed remote success.
    this.http
      .post(
        `${this.storage.origin}/api/auth/logout`,
        { refreshToken: credentials.refreshToken },
        {
          headers: new HttpHeaders({ Authorization: `Bearer ${credentials.token}` }),
          context: authContext(),
          transferCache: false,
          responseType: "text"
        }
      )
      .pipe(
        timeout(10000),
        takeUntil(this.destroyed),
        catchError(() => of(null))
      )
      .subscribe()
  }
}
