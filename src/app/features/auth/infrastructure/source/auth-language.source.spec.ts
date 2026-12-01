import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { PLATFORM_ID } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { firstValueFrom } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { AuthRepositoryImpl } from "../repositories/auth.repository-impl"
import { AuthPersistentSession } from "../session/auth-persistent-session"
import { AuthHttpSource } from "./auth-http.source"

const origin = "http://localhost:8080"
const meEndpoint = `${origin}/api/auth/me`
const profile = {
  idUsuario: 12,
  nombre: "Cliente Portal",
  correo: "cliente@example.test",
  idRol: 4,
  rol: "Cliente",
  idioma: "es",
  permisos: ["CLIENTE_LEER"],
  debeCambiarPassword: false
}
const loginResponse = {
  token: "fake-access",
  tipo: "Bearer",
  expiraEnSegundos: 60,
  refreshToken: "fake-refresh",
  refreshExpiraEnSegundos: 600,
  usuario: profile
}

/**
 * Synthetic raw snapshot of another account's generation. It is a valid envelope whenever it is read,
 * so a storage view that changes between two reads parses cleanly and only the tuple it came from
 * tells the two generations apart.
 */
const foreignSnapshot = (sessionExpiresAt: number) =>
  JSON.stringify({
    version: 1,
    origin,
    revision: crypto.randomUUID(),
    credentials: {
      token: "foreign-access",
      refreshToken: "foreign-refresh",
      accessExpiresAt: Date.now() + 60_000,
      sessionExpiresAt
    }
  })

describe("HTTP own language preference", () => {
  let repository: AuthRepositoryImpl
  let source: AuthHttpSource
  let storage: AuthPersistentSession
  let http: HttpTestingController

  // Immediate stand-in for the origin-wide exclusive Web Lock of the own refresh transition.
  const immediateLocks = (): LockManager =>
    ({
      request: async (_name: string, _options: unknown, callback: () => Promise<string>) =>
        callback()
    }) as unknown as LockManager

  beforeEach(() => {
    localStorage.clear()
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: origin }
      ]
    })
    repository = TestBed.inject(AuthRepositoryImpl)
    source = TestBed.inject(AuthHttpSource)
    storage = TestBed.inject(AuthPersistentSession)
    http = TestBed.inject(HttpTestingController)
    vi.spyOn(storage, "locks", "get").mockReturnValue(immediateLocks())
  })

  afterEach(() => {
    try {
      http.verify()
    } finally {
      TestBed.resetTestingModule()
      vi.useRealTimers()
      vi.restoreAllMocks()
      localStorage.clear()
    }
  })

  async function establish(payload: unknown = loginResponse) {
    const pending = firstValueFrom(
      repository.login({ email: profile.correo, password: "Provisional1" })
    )
    http.expectOne(`${origin}/api/auth/login`).flush(payload as object)
    expect((await pending).success).toBe(true)
    http.expectNone(meEndpoint)
  }

  const getRequest = () =>
    http.expectOne(
      request => request.method === "GET" && request.url === meEndpoint,
      "one profile read"
    )
  const patchRequest = () =>
    http.expectOne(
      request => request.method === "PATCH" && request.url === meEndpoint,
      "one preference write"
    )

  it("sends only the documented own-preference body with the session bearer", async () => {
    await establish()
    const before = storage.read()
    const pending = firstValueFrom(repository.updateLanguage({ language: "en" }))
    const request = patchRequest()

    expect(request.request.body).toEqual({ idioma: "en" })
    expect(request.request.headers.get("Authorization")).toBe(`Bearer ${loginResponse.token}`)
    expect(request.request.transferCache).toBe(false)
    expect(request.request.withCredentials).toBe(false)

    request.flush({ ...profile, idioma: "en" })
    const result = await pending

    expect(result).toMatchObject({ success: true, data: { language: "en" } })
    // Only the confirmed language changes: identity, role, permissions, the fixed deadline and the
    // provisional-password flag come from the validated own profile, and credentials are untouched.
    expect(result.success && result.data).toMatchObject({
      id: profile.idUsuario,
      email: profile.correo,
      name: profile.nombre,
      role: profile.rol,
      roleId: profile.idRol,
      permissions: profile.permisos,
      mustChangePassword: false
    })
    expect(result.success && result.data.expiresAt).toBe(before?.sessionExpiresAt)
    expect(storage.read()).toEqual(before)

    // The confirmed profile is now the published snapshot: no second read is needed.
    expect(await firstValueFrom(repository.me())).toMatchObject({
      success: true,
      data: { language: "en" }
    })
    http.expectNone(meEndpoint)
  })

  it("keeps a confirmed locale when an older profile read settles afterwards", async () => {
    await establish()
    const stale = firstValueFrom(repository.me(true))
    const read = getRequest()

    const pending = firstValueFrom(repository.updateLanguage({ language: "en" }))
    patchRequest().flush({ ...profile, idioma: "en" })
    expect(await pending).toMatchObject({ success: true, data: { language: "en" } })

    // The read started before the confirmation and still carries the previous language: it may
    // refresh the rest of the profile but never downgrade the locale the backend already confirmed.
    read.flush({ ...profile, idioma: "es", nombre: "Cliente Portal Renombrado" })
    expect(await stale).toMatchObject({
      success: true,
      data: { language: "en", name: "Cliente Portal Renombrado" }
    })
    expect(await firstValueFrom(repository.me())).toMatchObject({
      success: true,
      data: { language: "en" }
    })
  })

  it("publishes the confirmed language after a same-session credential renewal", async () => {
    await establish()
    const fixed = storage.read()!.sessionExpiresAt
    const pending = firstValueFrom(repository.updateLanguage({ language: "en" }))
    const patch = patchRequest()
    expect(patch.request.headers.get("Authorization")).toBe(`Bearer ${loginResponse.token}`)

    // The write is already in flight when this source performs its own refresh rotation.
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000)
    const renewed = firstValueFrom(source.accessToken())
    await Promise.resolve()
    http.expectOne(`${origin}/api/auth/refresh`).flush({
      ...loginResponse,
      token: "fake-rotated",
      refreshToken: "fake-rotated-refresh"
    })
    expect(await renewed).toBe("fake-rotated")

    patch.flush({ ...profile, idioma: "en" })
    const result = await pending

    // A trusted renewal of the same session is not a replacement: the backend already persisted the
    // preference, so the confirmed language is published against the renewed credentials.
    expect(result).toMatchObject({ success: true, data: { language: "en" } })
    expect(result.success && result.data.expiresAt).toBe(fixed)
    expect(storage.read()).toMatchObject({
      token: "fake-rotated",
      refreshToken: "fake-rotated-refresh",
      sessionExpiresAt: fixed
    })
    // The published profile is bound to the renewed snapshot, so no second read is needed.
    expect(await firstValueFrom(repository.me())).toMatchObject({
      success: true,
      data: { language: "en", id: profile.idUsuario }
    })
    http.expectNone(meEndpoint)
  })

  it("keeps the confirmed locale when a stale refresh settles afterwards", async () => {
    await establish()
    const pending = firstValueFrom(repository.updateLanguage({ language: "en" }))
    const patch = patchRequest()

    // A refresh of the same session starts before the confirmation and answers with the old locale.
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000)
    const renewed = firstValueFrom(source.accessToken())
    await Promise.resolve()
    const refresh = http.expectOne(`${origin}/api/auth/refresh`)

    patch.flush({ ...profile, idioma: "en" })
    expect(await pending).toMatchObject({ success: true, data: { language: "en" } })

    refresh.flush({
      ...loginResponse,
      token: "fake-rotated",
      refreshToken: "fake-rotated-refresh",
      usuario: { ...profile, idioma: "es", nombre: "Cliente Portal Renombrado" }
    })
    expect(await renewed).toBe("fake-rotated")

    expect(await firstValueFrom(repository.me())).toMatchObject({
      success: true,
      data: { language: "en", name: "Cliente Portal Renombrado" }
    })
    http.expectNone(meEndpoint)
  })

  it("refuses to write when the stored session no longer belongs to the verified profile", async () => {
    await establish()
    // Another tab signed in as a different account and its storage event has not reached this
    // source yet: the active generation changed while the verified profile is still the old one.
    const revision = crypto.randomUUID()
    localStorage.setItem(
      storage.key,
      JSON.stringify({ version: 1, origin, revision, credentials: null })
    )
    localStorage.setItem(
      `${storage.key}:credentials:${revision}`,
      JSON.stringify({
        token: "foreign-access",
        refreshToken: "foreign-refresh",
        accessExpiresAt: Date.now() + 60_000,
        sessionExpiresAt: Date.now() + 600_000
      })
    )
    expect(storage.read()).toMatchObject({ token: "foreign-access" })

    const pending = firstValueFrom(repository.updateLanguage({ language: "en" }))

    // The bearer available now belongs to the other account: nothing is dispatched for it.
    http.expectNone(meEndpoint)
    expect(await pending).toMatchObject({ success: false, error: { code: "INVALID_CREDENTIALS" } })
    expect(storage.read()).toMatchObject({ token: "foreign-access" })
  })

  it("derives the bearer and its authorization from the same credential snapshot", async () => {
    await establish()
    const own = storage.raw()!
    const foreign = foreignSnapshot(Date.now() + 900_000)
    // The two reads the source needs must not be mixed: a replacement lands between them, so the
    // next read already answers the other account while this source has not seen its event yet.
    let reads = 0
    vi.spyOn(storage, "raw").mockImplementation(() => (reads++ % 2 === 0 ? own : foreign))

    const pending = firstValueFrom(repository.updateLanguage({ language: "en" }))
    const patch = patchRequest()

    // The bearer belongs to the snapshot that authorized the write, never to the other one.
    expect(patch.request.headers.get("Authorization")).toBe(`Bearer ${loginResponse.token}`)

    patch.flush({ ...profile, idioma: "en" })
    // And a view that cannot be bound to the verified profile confirms nothing.
    expect(await pending).toMatchObject({ success: false, error: { code: "CANCELLED" } })
  })

  it("publishes the confirmation against the snapshot its own profile came from", async () => {
    await establish()
    const fixed = storage.read()!.sessionExpiresAt
    const own = storage.raw()!
    const pending = firstValueFrom(repository.updateLanguage({ language: "en" }))
    const patch = patchRequest()
    expect(patch.request.headers.get("Authorization")).toBe(`Bearer ${loginResponse.token}`)

    // One read still answers the verified snapshot and every later one answers another generation.
    let reads = 0
    vi.spyOn(storage, "raw").mockImplementation(() =>
      reads++ === 0 ? own : foreignSnapshot(Date.now() + 900_000)
    )

    patch.flush({ ...profile, idioma: "en" })
    const result = await pending

    // The published profile keeps the fixed deadline of its own session: no second snapshot may
    // supply it, and no other credentials may be bound to this profile.
    expect(result).toMatchObject({ success: true, data: { language: "en" } })
    expect(result.success && result.data.expiresAt).toBe(fixed)
  })

  it("fails closed when another tab clears the credentials while the write is in flight", async () => {
    await establish()
    const pending = firstValueFrom(repository.updateLanguage({ language: "en" }))
    const patch = patchRequest()

    // A logout in another tab, whose storage event has not reached this source: the next read of the
    // tuple has no credentials to bind the confirmed profile to.
    localStorage.setItem(
      storage.key,
      JSON.stringify({ version: 1, origin, revision: crypto.randomUUID(), credentials: null })
    )

    patch.flush({ ...profile, idioma: "en" })
    expect(await pending).toMatchObject({ success: false, error: { code: "CANCELLED" } })
    expect(storage.read()).toBeNull()
  })

  it.each([
    ["an unsupported language", { ...profile, idioma: "fr" }],
    ["a missing language", { ...profile, idioma: undefined }],
    ["a foreign account", { ...profile, idUsuario: 13, idioma: "en" }],
    ["a malformed profile", { ...profile, idioma: "en", permisos: "CLIENTE_LEER" }]
  ])("refuses %s without touching the session", async (_case, body) => {
    await establish()
    const before = storage.read()
    const pending = firstValueFrom(repository.updateLanguage({ language: "en" }))
    patchRequest().flush(body as object)

    expect(await pending).toMatchObject({ success: false, error: { code: "INVALID_PROFILE" } })
    expect(storage.read()).toEqual(before)
    expect(await firstValueFrom(repository.me())).toMatchObject({
      success: true,
      data: { language: "es" }
    })
  })

  it.each([
    [400, "INVALID_LANGUAGE"],
    [401, "INVALID_CREDENTIALS"],
    [403, "FORBIDDEN"],
    [500, "UNEXPECTED"]
  ])("maps a rejected preference HTTP %s keeping the session", async (status, code) => {
    await establish()
    const before = storage.read()
    const pending = firstValueFrom(repository.updateLanguage({ language: "en" }))
    patchRequest().flush(
      { mensaje: "raw backend copy never shown" },
      { status: Number(status), statusText: "Failure" }
    )

    const result = await pending
    expect(result).toMatchObject({ success: false, error: { code } })
    expect(JSON.stringify(result)).not.toContain("raw backend copy")
    expect(storage.read()).toEqual(before)
  })

  it("maps a network failure safely", async () => {
    await establish()
    const pending = firstValueFrom(repository.updateLanguage({ language: "en" }))
    patchRequest().error(new ProgressEvent("error"))
    expect(await pending).toMatchObject({ success: false, error: { code: "NETWORK" } })
    expect(storage.read()).toMatchObject({ token: loginResponse.token })
  })

  it("fails closed without dispatching when the session is gone", async () => {
    await establish()
    repository.invalidate()
    const pending = firstValueFrom(repository.updateLanguage({ language: "en" }))
    expect(await pending).toMatchObject({ success: false, error: { code: "INVALID_CREDENTIALS" } })
    http.expectNone(meEndpoint)
  })

  it("cancels a pending preference write when the session is replaced", async () => {
    await establish()
    const pending = firstValueFrom(repository.updateLanguage({ language: "en" }))
    patchRequest()
    repository.invalidate()
    expect(await pending).toMatchObject({ success: false, error: { code: "CANCELLED" } })
    expect(storage.read()).toBeNull()
  })

  it("does not read stored credentials or dispatch HTTP while rendering on the server", async () => {
    TestBed.resetTestingModule()
    const read = vi.spyOn(Storage.prototype, "getItem")
    const write = vi.spyOn(Storage.prototype, "setItem")
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: origin },
        { provide: PLATFORM_ID, useValue: "server" }
      ]
    })
    const server = TestBed.inject(AuthRepositoryImpl)

    expect(await firstValueFrom(server.updateLanguage({ language: "en" }))).toMatchObject({
      success: false,
      error: { code: "UNCONFIGURED" }
    })
    TestBed.inject(HttpTestingController).expectNone(() => true)
    expect(read).not.toHaveBeenCalled()
    expect(write).not.toHaveBeenCalled()
  })

  it("never dispatches when the API origin is not configured", async () => {
    TestBed.resetTestingModule()
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: "" }
      ]
    })
    const unconfigured = TestBed.inject(AuthRepositoryImpl)

    expect(await firstValueFrom(unconfigured.updateLanguage({ language: "en" }))).toMatchObject({
      success: false,
      error: { code: "UNCONFIGURED" }
    })
    TestBed.inject(HttpTestingController).expectNone(() => true)
  })
})
