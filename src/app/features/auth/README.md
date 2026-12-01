# Auth — M01/RF01/HU01/P01

Authentication and session boundary for the internal application and, from WP10, for the customer
portal accounts. The backend's business validation and authorization remain authoritative: this
feature decides **whether a person is authenticated**, never what they may do.

## Connected implementation

| Layer            | Files                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------- |
| Domain           | `domain/entities/auth-session.entity.ts`, `domain/params/`, `domain/errors/auth.error.ts` |
| Transport        | `infrastructure/source/auth-http.source.ts`, `infrastructure/http/`                       |
| Repository       | `infrastructure/repositories/auth.repository-impl.ts`                                     |
| Use cases        | `application/use-cases/` (`login`, `logout`, `get-current-user`, `change-password`, …)    |
| Root state       | `presentation/state/auth.store.ts`                                                        |
| Guards           | `presentation/guards/auth.guard.ts`                                                       |
| Routes and pages | `auth.routes.ts` (`/login`), `presentation/pages/login-page/`, `change-password-page/`    |
| Session storage  | `infrastructure/session/auth-persistent-session.ts`                                       |

Credential persistence is the approved temporary localStorage candidate for **access and refresh**
tokens only. No profile, flag or authorization decision is persisted: identity is always re-read
through `GET /api/auth/me`.

## Forced password change on first sign-in (WP10 T16 / S10)

An administrator may define the provisional password of a portal account (WP10 T14/T15). The backend
persists `debeCambiarPassword` and returns it in `POST /api/auth/login` and `GET /api/auth/me`; until
it is cleared, the account must not use the rest of the application.

- **The flag travels with the validated profile.** `infrastructure/http/auth-response.ts` reads
  `debeCambiarPassword` with the same strict style as every other profile field and stores it in
  `AuthSession.mustChangePassword`.
- **Missing flag fails closed.** A response without the key (or with `null`) is treated as **`true`**:
  it cannot prove the provisional password was already replaced, so the change step is forced.
  Only an explicit `false` lets the session through. A non-boolean value is an `INVALID_PROFILE`
  response. Consequence to keep in mind: if a deployed backend ever stopped sending the flag, every
  authenticated session would be forced into the change screen instead of silently skipping it.
- **Routing matrix.** `/change-password` is the only screen a provisional session may render:

  | Situation                                          | Result                                       |
  | -------------------------------------------------- | -------------------------------------------- |
  | `authGuard` with `mustChangePassword: true`        | `/change-password?returnUrl=<requested URL>` |
  | `authGuard` with `mustChangePassword: false`       | the route                                    |
  | `guestGuard` (`/login`) with a provisional session | `/change-password?returnUrl=/admin`          |
  | `guestGuard` with a settled session                | `/admin`                                     |
  | `passwordChangeGuard` with a provisional session   | stays on the screen                          |
  | `passwordChangeGuard` with a settled session       | the captured destination                     |
  | `passwordChangeGuard` without a session            | `/login?returnUrl=<captured destination>`    |

  `safeDestination()` accepts only internal, non-login, non-change-screen URLs, so a captured URL can
  never loop or leave the application. The login page applies the same decision after
  `authenticated`, keeping the original `returnUrl` as the destination of the change screen.

- **The change itself** (`PUT /api/auth/me/password`) sends `{ passwordActual, passwordNueva }` with
  the bytes exactly as typed, through `authContext()` (no interceptor renewal/replay) and a manual
  bearer. `400` maps to `INVALID_PASSWORD_CHANGE`; raw backend text never reaches the UI. A rejected
  change keeps the session, the flag and the draft.
- **Confirmation is a read, not an assumption.** `ChangePasswordUseCase` chains one forced
  `GET /api/auth/me` (`me(true)`, bypassing the published profile snapshot) and returns the refreshed
  session. The screen navigates to the destination only when that profile already reports
  `mustChangePassword: false`. If the write was accepted but the read failed, the outcome is
  **unconfirmed**: the screen says so and offers a GET-only retry (`refreshSession()`), never a
  replay of the password write — the new password now matches the stored hash, so a repeated `PUT`
  would be rejected by the backend.
- **No new way out, and no trap.** The screen always exposes `Cerrar sesión` (local clear + best
  effort revocation + `/login`), and there is no "skip" that keeps the session. `refreshSession()`
  keeps a verified session when the read fails, so a transient failure cannot log the person out or
  silently mark the step as done.
- **Unchanged:** login, refresh rotation, logout, the interceptor, both existing guards' session
  semantics, credential storage and its keys. SSR still reads no storage and dispatches no auth
  request; `/change-password` uses the default client render mode.

### Evidence and pending acceptance

Deterministic Vitest coverage exists for the flag validation (present/absent/null/non-boolean), the
redirect matrix, the SSR path, the transport (`PUT` body, bearer, 204, `400`/`401`/`403`/`5xx`,
network, unconfigured origin, server platform, cancellation), the use case, the store, the form
(policy, confirmation, unchanged password, duplicate submit, rejection, unconfirmed retry,
destruction) and the page (destination, fallbacks, sign-out).

Not verified here: a live backend/CORS run, the real `debeCambiarPassword` round trip, the actual
policy messages from the server, the "other sessions closed" side effect, browser
keyboard/responsive checks in Chrome/Edge/Firefox and independent/native review.

## Own language preference (session localization T2 / S1, S3)

`PATCH /api/auth/me` with exactly `{ idioma: "es" | "en" }` persists the authenticated account's own
interface language and answers the **same validated `PerfilResponse`** `GET /api/auth/me` returns.
There is no target id, no permission and no separate preference store: the answer is the own profile
of the session that made the request.

- **Domain and application.** `domain/params/update-language.params.ts` holds the two documented wire
  values plus the runtime guard; `AuthRepository.updateLanguage()` and the stateless
  `UpdateLanguageUseCase.execute()` carry the action. The transport owns decoding.
- **Transport.** `AuthHttpSource.updateLanguage()` mirrors `me()`/`changePassword()`: manual bearer,
  `authContext()` (no interceptor renewal or replay), `transferCache: false`, a 10 s timeout and
  `takeUntil(this.invalidated)`. It dispatches only for a browser session with a configured origin
  and a verified own identity, and it refuses before dispatch without credentials. Nothing is
  retried, nothing is written to storage and no local preference is kept.
- **The write is authorized by the verified profile, not by whatever storage holds.** Every publish
  binds `loadedRaw` to the raw snapshot it answered for, so `loadedRaw === storage.raw()` proves the
  stored credentials still belong to the published own profile. `updateLanguage()` captures that
  verified snapshot and requires it again before dispatch and before publishing: a cross-tab login
  generation, or a logout, whose `storage` event has not reached this source yet breaks the binding
  and the write fails closed as `INVALID_CREDENTIALS` — no request is sent with a bearer that belongs
  to another account, and the response id check is only a second line of defence, never the fix.
- **One snapshot per decision, never two reads.** The credential store is mutable, so two reads of it
  are two generations in principle. `AuthPersistentSession.snapshot()` returns the raw bytes and the
  credentials validated from _that same read_ (`read()` is now that parser plus its credentials), and
  `AuthHttpSource` works with that tuple only: the authorization and the dispatched `Bearer` come
  from one tuple, and the confirmation is published against one tuple, whose `sessionExpiresAt` it
  also takes. The token from `accessToken()` is never used as the bearer value — it only proves a
  usable credential exists — so a renewal is recognised by re-deriving one fresh tuple and checking
  it still belongs to the same profile. `publishConfirmed()` receives the tuple and does not read
  storage again, so a profile can never be bound to credentials another read supplied.
- **Renewal continuity is proven, not assumed.** A same-session access rotation performed by this
  source itself rebinds the snapshot on publish, so a confirmed write that lands afterwards is
  accepted and published against the renewed credentials (the stored tokens and the fixed deadline
  are untouched by the preference). A credential change nobody here verified — another tab's
  rotation or clear before its event arrives — fails closed on the stale completion as `CANCELLED`.
  Neither case trusts the deadline alone, infers identity from a token, adds storage fields or
  accepts an unrecognized raw/credential pair.
- **The confirmation is the response.** The body is decoded with the existing `profile()` validator
  and must (a) belong to the same `idUsuario` the published snapshot carries and (b) echo the
  requested `idioma`; otherwise the answer is `INVALID_PROFILE` and the published locale stays as it
  was. Only a confirmed session is published, so `me()` afterwards returns the new language without
  another read. Failures map to `INVALID_LANGUAGE` (`400`), `INVALID_CREDENTIALS` (`401`),
  `FORBIDDEN` (`403`), `NETWORK` (`0`) and `UNEXPECTED`, and — like the password change — a rejected
  preference keeps the verified session and the stored credentials.
- **Stale snapshots cannot downgrade it.** A profile read (`me()`) or a refresh rotation captures the
  locale revision before it dispatches; if an own-preference write is confirmed while it is in
  flight, the later profile still updates every other field but keeps the confirmed locale.
  `invalidateLocal()` (login, logout, expiry, replacement) drops the confirmation with the session.
  The password-change `publish()` token check, `me()`'s forced-read semantics and the login/refresh
  rotation guards are unchanged.
- **Store surface for the shell (T3).** `AuthStore.updateLanguage(params)` returns the actionable
  `Result<AuthSession, AuthError>`, publishes only the confirmed profile, and exposes `language`
  (published locale or `null` without a session) plus `languageUpdating` for the control's pending
  state. A second submission while one is in flight is refused as `CONFLICT`, an unknown value as
  `INVALID_LANGUAGE`, and a completion from a logged-out or replaced session as `CANCELLED`. A
  same-session renewal does not cancel it.
- **Unchanged.** Login, refresh rotation, logout, the password flow, both guards, the interceptor,
  the origin allowlist and the credential storage fields. `me()` keeps its own `publish()` token
  check, and the storage rules are the same ones `read()` applied before — only the seam that returns
  raw _and_ parsed credentials from one read is new. The confirmed profile has the same account, the
  same fixed deadline and the same permissions, so `createSessionReadScope` keeps every open read,
  draft and filter (the session identity is `id`/`email`/`expiresAt`). SSR reads no storage and
  dispatches no request.
- **Evidence.** Deterministic Vitest coverage exists for the body/bearer/transfer-cache, the
  validated echo, the identity mismatch, malformed profiles, `400`/`401`/`403`/`5xx`, network, no
  session, unconfigured origin, server platform, cancellation, the stale-read race, the stale-refresh
  race, the own-renewal continuity, the cross-tab generation refusal with no request dispatched, the
  split-read disagreement (a storage double that answers two generations: the bearer never comes from
  the unauthorized one, and publication never takes another snapshot's deadline), the external clear
  during the write, the use case, the store (confirmation, pending, duplicate, invalid value, refusal,
  fail-closed refusal, renewal, logout, replacement) and the read-scope preservation. Not verified
  here: live backend/CORS, the real persistence round trip, browser keyboard/responsive acceptance
  and independent/native review.
