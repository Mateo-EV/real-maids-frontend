import { Component, inject, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { By } from "@angular/platform-browser"
import { provideRouter, Router } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { firstValueFrom, of, Subject, BehaviorSubject } from "rxjs"
import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { provideFieldOperationsReads } from "@/app/features/field-operations/field-operations.providers"
import { FIELD_OPERATIONS_ROUTES } from "@/app/features/field-operations/field-operations.routes"
import { FieldStaffStore } from "@/app/features/field-operations/presentation/state/field-staff.store"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthError } from "@/app/features/auth/domain/errors/auth.error"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { UserListQuery } from "@/app/features/users/domain/models/user-list-query"
import { Result } from "@/app/shared/utils/result"
import { hlm } from "@spartan-ng/helm/utils"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { USER_REPOSITORY } from "@/app/features/users/domain/repositories/user.repository"
import { ROLE_REPOSITORY } from "@/app/features/users/domain/repositories/role.repository"
import { Role } from "@/app/features/users/domain/entities/role.entity"
import { USER_SESSION_REPOSITORY } from "@/app/features/users/domain/repositories/user-session.repository"
import { UserSessionRepositoryImpl } from "@/app/features/users/infrastructure/repositories/user-session.repository-impl"
import { AUDIT_LOG_REPOSITORY } from "@/app/features/users/domain/repositories/audit-log.repository"
import { AuditLogRepositoryImpl } from "@/app/features/users/infrastructure/repositories/audit-log.repository-impl"
import { ADMIN_ROUTES } from "./admin.routes"
import { authGuard } from "@/app/features/auth/presentation/guards/auth.guard"
import { QUICKBOOKS_ROUTES } from "@/app/features/quickbooks/presentation/quickbooks.routes"
import { QuickbooksMemorySource } from "@/app/features/quickbooks/infrastructure/source/quickbooks-memory.source"
import { QuickbooksConnectionPage } from "@/app/features/quickbooks/presentation/pages/quickbooks-connection-page/quickbooks-connection-page"
import { connectedStatus } from "@/app/features/quickbooks/infrastructure/source/quickbooks-memory.seed"
import { ListCustomersUseCase } from "@/app/features/customers/application/use-cases/list-customers.use-case"
import { UserStore } from "@/app/features/users/presentation/state/user.store"
import { ListLeadsUseCase } from "@/app/features/customers/application/use-cases/acquisition.use-cases"
import { GetCustomerByIdUseCase } from "@/app/features/customers/application/use-cases/get-customer-by-id.use-case"

@Component({ template: "Login destination" })
class LoginDestination {}

function setup(authenticated: boolean) {
  const identity = AuthSession.create("Demo Identity", "identity@example.test", null, null, 1)
  const sessionChanges = new Subject<AuthSession | null>()
  const session = signal<AuthSession | null>(authenticated ? identity : null)
  const auth = {
    session,
    restoreSession: vi.fn(() => of(session())),
    logout: vi.fn(() => {
      session.set(null)
      sessionChanges.next(null)
    }),
    languageUpdating: signal(false),
    updateLanguage: vi.fn(() => of(Result.failure(new AuthError("UNEXPECTED"))))
  }
  TestBed.configureTestingModule({
    providers: [
      provideRouter([...ADMIN_ROUTES, { path: "login", component: LoginDestination }]),
      { provide: AuthStore, useValue: auth },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => sessionChanges } },
      {
        provide: USER_REPOSITORY,
        useValue: {
          getUsersPage: (query: UserListQuery) => {
            const offset = query.offset ?? 0,
              limit = query.limit ?? 20
            return of(Result.success({ items: [], total: 0, offset, limit }))
          },
          getUserStatistics: () => of(Result.success({ total: 0, active: 0, inactive: 0 })),
          createUser: vi.fn(),
          getUserById: vi.fn(),
          deleteUserById: vi.fn(),
          updateUserById: vi.fn(),
          updateUserStatusById: vi.fn()
        }
      },
      {
        provide: ROLE_REPOSITORY,
        useValue: {
          getRoles: () => of(Result.success([Role.create(1, "Role", "", true, new Date(0))])),
          getRoleById: (id: number) =>
            of(Result.success(Role.create(id, "Role", "", true, new Date(0)))),
          createRole: vi.fn(),
          updateRoleById: vi.fn(),
          deleteRoleById: vi.fn()
        }
      },
      { provide: USER_SESSION_REPOSITORY, useExisting: UserSessionRepositoryImpl },
      { provide: AUDIT_LOG_REPOSITORY, useExisting: AuditLogRepositoryImpl }
    ]
  })
  return auth
}

// WP7 T4 / S1,S3: public staff integration alongside the preserved IAM/CRM contracts.
describe("Admin staff route integration", () => {
  const api = "http://localhost:8080/api/personal"
  const deadline = 4102444800000
  const staffDto = {
    idPersonal: 7,
    nombre: "Perfil de campo",
    documento: "DOC-7",
    telefono: null,
    correo: null,
    idioma: "es",
    fechaIngreso: null,
    activo: true,
    idUsuario: 19,
    disponibilidad: [],
    fechaCreacion: "2026-01-01T12:00:00-05:00"
  }

  function setupStaff(authenticated: boolean) {
    const currentAuth = new BehaviorSubject<AuthSession | null>(
      authenticated
        ? AuthSession.create("Caller, not staff", "caller@example.test", null, deadline, 19)
        : null
    )
    const session = signal<AuthSession | null>(currentAuth.value)
    const auth = {
      session,
      restoreSession: vi.fn(() => of(currentAuth.value)),
      logout: vi.fn(),
      languageUpdating: signal(false),
      updateLanguage: vi.fn(() => of(Result.failure(new AuthError("UNEXPECTED"))))
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([...ADMIN_ROUTES, { path: "login", component: LoginDestination }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFieldOperationsReads(),
        { provide: API_URL, useValue: "http://localhost:8080" },
        { provide: AuthStore, useValue: auth },
        { provide: ObserveAuthSessionUseCase, useValue: { execute: () => currentAuth } }
      ]
    })
    return {
      auth,
      /**
       * Ends the session outside this app's shell — no logout button is clicked — so the next
       * route activation is the only thing that can still notice it.
       */
      logoutExternally: () => {
        session.set(null)
        currentAuth.next(null)
      },
      http: TestBed.inject(HttpTestingController),
      store: TestBed.inject(FieldStaffStore)
    }
  }

  function requireStaffRoute() {
    const staff = ADMIN_ROUTES[0].children!.find(route => route.path === "staff")
    // Fail on the missing contract, never on Angular's unrelated no-match exception.
    expect(staff, "Missing lazy /admin/staff route").toBeDefined()
    expect(staff!.loadChildren).toBeTypeOf("function")
    return staff!
  }

  const absenceApi = "http://localhost:8080/api/ausencias"
  const absenceDto = (status: string) => ({
    idAusencia: 9,
    idPersonal: 7,
    nombrePersonal: "Personal de campo",
    fechaInicio: "2026-04-06",
    fechaFin: "2026-04-08",
    dias: 3,
    motivo: "Viaje familiar",
    estado: status,
    observacionResolucion: null,
    fechaRegistro: "2026-04-01T10:00:00Z",
    fechaResolucion: null
  })
  /**
   * The persistent frame reads four one-row module totals next to the routed consumer, so a
   * `pagina=0&tamanio=20` predicate never matches them and each count key is asserted once.
   */
  function flushTotals(http: HttpTestingController): void {
    const read = (
      url: string,
      filter: { active?: boolean; status?: string },
      totalElementos: number
    ) => {
      const request = http.expectOne(
        r =>
          r.url === url &&
          r.params.get("pagina") === "0" &&
          r.params.get("tamanio") === "1" &&
          r.params.get("busqueda") === null &&
          r.params.get("activo") === (filter.active === undefined ? null : String(filter.active)) &&
          r.params.get("estado") === (filter.status ?? null)
      )
      expect(request.request.method).toBe("GET")
      request.flush({
        contenido: [
          url === api
            ? staffDto
            : absenceDto(filter.status === "APROBADA" ? "APROBADA" : "PENDIENTE")
        ],
        pagina: 0,
        tamanio: 1,
        totalElementos,
        totalPaginas: totalElementos
      })
    }
    // Four independent server totals, never derived from a routed page or from each other.
    read(api, {}, 3)
    read(api, { active: true }, 2)
    read(absenceApi, { status: "PENDIENTE" }, 2)
    read(absenceApi, { status: "APROBADA" }, 1)
  }

  function expectTotals(shell: HTMLElement): void {
    const read = (selector: string) => shell.querySelector(selector)?.textContent?.trim()
    // T3/S3: the frame owns the four cards, so they render on every RRHH section.
    expect(read('[data-staff-metric="total"]')).toBe("3")
    expect(read('[data-staff-metric="active"]')).toBe("2")
    expect(read('[data-absence-metric="pending"]')).toBe("2")
    expect(read('[data-absence-metric="approved"]')).toBe("1")
    // The removed Inactivos card is gone; the directory keeps its own active filter option.
    const metrics = shell.querySelector('[aria-label="Resumen de RRHH"]')
    expect(metrics).not.toBeNull()
    expect(metrics!.querySelector('[data-staff-metric="inactive"]')).toBeNull()
    expect(metrics!.textContent).not.toContain("Inactivos")
    // Ownership: the routed directory no longer renders module totals of its own.
    expect(shell.querySelectorAll("app-staff-page [data-staff-metric]")).toHaveLength(0)
  }

  beforeEach(() =>
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    )
  )
  afterEach(() => {
    try {
      TestBed.inject(HttpTestingController, null)?.verify()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("lazily composes staff in the existing shell without replacing IAM, CRM or the temporary redirect", async () => {
    const staff = requireStaffRoute()
    expect(await staff.loadChildren!()).toBe(FIELD_OPERATIONS_ROUTES)
    expect(staff.component).toBeUndefined()
    expect(staff.providers).toBeUndefined()
    const children = ADMIN_ROUTES[0].children!
    // P02/W4: the empty admin path is the dashboard entry, no longer a users redirect.
    expect(children.find(route => route.path === "")?.redirectTo).toBeUndefined()
    expect(children.find(route => route.path === "")?.loadChildren).toBeTypeOf("function")
    expect(children.find(route => route.path === "users")?.loadChildren).toBeDefined()
    expect(children.find(route => route.path === "customers")?.loadChildren).toBeDefined()
  })

  it.each(["/admin/staff", "/admin/staff/7?offset=10&limit=5"])(
    "restores and redirects guest deep link %s without any staff reads or shell",
    async url => {
      const app = setupStaff(false)
      requireStaffRoute()
      const harness = await RouterTestingHarness.create(url)
      expect(app.auth.restoreSession).toHaveBeenCalled()
      const router = TestBed.inject(Router)
      expect(router.parseUrl(router.url).queryParams["returnUrl"]).toBe(url)
      expect(router.url.split("?")[0]).toBe("/login")
      expect(harness.routeNativeElement?.querySelector("app-admin-sidebar")).toBeNull()
      app.http.expectNone(() => true)
      expect(app.store.selectStaff().result).toBeUndefined()
      expect(app.store.selectStaffById(7).result).toBeUndefined()
      expect(app.store.selectMyStaffProfile().result).toBeUndefined()
    }
  )

  it("keeps the legacy own-profile URL authenticated: a guest reaches login through the redirect", async () => {
    const app = setupStaff(false)
    requireStaffRoute()
    await RouterTestingHarness.create("/admin/staff/me?offset=10&limit=5")
    const router = TestBed.inject(Router)
    // The redirect resolves before guards, so the requested destination is the directory it targets.
    expect(router.parseUrl(router.url).queryParams["returnUrl"]).toBe("/admin/staff")
    expect(router.url.split("?")[0]).toBe("/login")
    app.http.expectNone(() => true)
    expect(app.store.selectMyStaffProfile().result).toBeUndefined()
  })

  it.each([
    ["/admin/staff", "app-staff-page", api],
    ["/admin/staff/7", "app-staff-detail-page", `${api}/7`]
  ])(
    "opens %s in one shared shell with RRHH active and the real root store",
    async (url, selector, endpoint) => {
      const app = setupStaff(true)
      requireStaffRoute()
      const harness = await RouterTestingHarness.create(url)
      await harness.fixture.whenStable()
      const request = app.http.expectOne(
        r =>
          r.url === endpoint &&
          // The directory page is identified by its own paging, not by the shared URL.
          (url !== "/admin/staff" ||
            (r.params.get("pagina") === "0" && r.params.get("tamanio") === "20"))
      )
      expect(request.request.method).toBe("GET")
      expect(request.request.transferCache).toBe(false)
      if (url === "/admin/staff") {
        expect(request.request.params.get("pagina")).toBe("0")
        expect(request.request.params.get("tamanio")).toBe("20")
        request.flush({ contenido: [], pagina: 0, tamanio: 20, totalElementos: 0, totalPaginas: 0 })
      } else {
        request.flush(staffDto)
      }
      // The frame mounts with the route, so its four totals resolve even on a detail URL.
      flushTotals(app.http)
      await harness.fixture.whenStable()
      harness.detectChanges()
      const shell = harness.routeNativeElement!
      expect(shell.tagName.toLowerCase()).toBe("app-admin-shell")
      expect(shell.querySelectorAll("app-admin-sidebar")).toHaveLength(1)
      expect(shell.querySelectorAll(".shell-body > header")).toHaveLength(1)
      // T1/S2: every RRHH consumer renders inside the persistent section frame.
      expect(shell.querySelectorAll("app-rrhh-shell")).toHaveLength(1)
      expect(shell.querySelectorAll(selector)).toHaveLength(1)
      expect(shell.querySelectorAll(`${selector} app-catalog-frame`)).toHaveLength(1)
      expect(harness.routeDebugElement!.injector.get(FieldStaffStore)).toBe(app.store)
      const sidebar = shell.querySelector("app-admin-sidebar")!
      const rrhh = sidebar.querySelector<HTMLAnchorElement>('a[href="/admin/staff"]')
      expect(rrhh, "Missing RRHH anchor").not.toBeNull()
      expect(rrhh!.textContent?.trim()).toBe("RRHH")
      expect(rrhh!.getAttribute("aria-current")).toBe("page")
      for (const path of ["users", "customers"]) {
        expect(
          sidebar.querySelector(`a[href="/admin/${path}"]`)?.hasAttribute("aria-current")
        ).toBe(false)
      }
      expectTotals(shell)
      app.http.expectNone(r => r.url === `${api}/me`)
      expect(app.store.selectMyStaffProfile().result).toBeUndefined()
      app.http.expectNone(() => true)
      rrhh!.click()
      await harness.fixture.whenStable()
      harness.detectChanges()
      expect(TestBed.inject(Router).url).toBe("/admin/staff")
      if (url !== "/admin/staff") {
        app.http
          .expectOne(r => r.url === api && r.params.get("tamanio") === "20")
          .flush({
            contenido: [],
            pagina: 0,
            tamanio: 20,
            totalElementos: 0,
            totalPaginas: 0
          })
        await harness.fixture.whenStable()
        harness.detectChanges()
      }
      // A retained section never re-reads the frame's totals.
      app.http.expectNone(r => r.params.get("tamanio") === "1")
      expectTotals(shell)
      expect(shell.querySelectorAll("app-admin-sidebar")).toHaveLength(1)
      expect(shell.querySelector("app-staff-page")).not.toBeNull()
    }
  )

  it("redirects the legacy own-profile URL into the directory with no own-profile read", async () => {
    const app = setupStaff(true)
    requireStaffRoute()
    const harness = await RouterTestingHarness.create("/admin/staff/me")
    await harness.fixture.whenStable()
    harness.detectChanges()
    expect(TestBed.inject(Router).url).toBe("/admin/staff")
    const shell = harness.routeNativeElement!
    // The own-profile consumer is not reachable from the admin routes any more.
    expect(shell.querySelectorAll("app-staff-detail-page")).toHaveLength(0)
    expect(shell.querySelectorAll("app-rrhh-shell")).toHaveLength(1)
    expect(shell.querySelectorAll("app-staff-page")).toHaveLength(1)
    app.http.expectNone(r => r.url === `${api}/me`)
    app.http
      .expectOne(
        r => r.url === api && r.params.get("pagina") === "0" && r.params.get("tamanio") === "20"
      )
      .flush({ contenido: [], pagina: 0, tamanio: 20, totalElementos: 0, totalPaginas: 0 })
    flushTotals(app.http)
    await harness.fixture.whenStable()
    harness.detectChanges()
    // The legacy link keeps working without establishing an own-profile read or session.
    expect(app.store.selectMyStaffProfile().result).toBeUndefined()
    expect(app.store.selectMyStaffProfile().loading).toBe(false)
    app.http.expectNone(r => r.url === `${api}/me`)
  })

  it("switches between the RRHH tabs without remounting the frame or reading the own profile", async () => {
    const app = setupStaff(true)
    requireStaffRoute()
    const harness = await RouterTestingHarness.create("/admin/staff")
    await harness.fixture.whenStable()
    harness.detectChanges()
    const shell = harness.routeNativeElement!
    const frame = shell.querySelector("app-rrhh-shell")
    const nav = () =>
      shell.querySelector('app-rrhh-section-navigation nav[aria-label="Secciones de RRHH"]')!
    expect(frame).not.toBeNull()
    expect(
      [...nav().querySelectorAll<HTMLAnchorElement>("a")].map(link => link.textContent?.trim())
    ).toEqual(["Personal", "Ausencias"])
    expect(nav().querySelector('[aria-current="page"]')?.textContent?.trim()).toBe("Personal")
    app.http
      .expectOne(r => r.url === api && r.params.get("tamanio") === "20")
      .flush({ contenido: [], pagina: 0, tamanio: 20, totalElementos: 0, totalPaginas: 0 })
    flushTotals(app.http)
    await harness.fixture.whenStable()
    harness.detectChanges()
    nav().querySelector<HTMLAnchorElement>('a[href="/admin/staff/absences"]')!.click()
    await harness.fixture.whenStable()
    harness.detectChanges()
    expect(TestBed.inject(Router).url).toBe("/admin/staff/absences")
    // One shell instance: only the routed consumer below the outlet changed.
    expect(shell.querySelector("app-rrhh-shell")).toBe(frame)
    expect(shell.querySelectorAll("app-staff-absences-review-page")).toHaveLength(1)
    expect(nav().querySelectorAll('[aria-current="page"]')).toHaveLength(1)
    expect(nav().querySelector('[aria-current="page"]')?.textContent?.trim()).toBe("Ausencias")
    // The four module totals are siblings of the outlet: the transition re-reads none of them.
    expectTotals(shell)
    app.http.expectNone(r => r.url === `${api}/me`)
    app.http
      .expectOne(
        r =>
          r.url === "http://localhost:8080/api/ausencias" &&
          r.params.get("estado") === null &&
          r.params.get("pagina") === "0" &&
          r.params.get("tamanio") === "20"
      )
      .flush({ contenido: [], pagina: 0, tamanio: 20, totalElementos: 0, totalPaginas: 0 })
    await harness.fixture.whenStable()
    harness.detectChanges()
    nav().querySelector<HTMLAnchorElement>('a[href="/admin/staff"]')!.click()
    await harness.fixture.whenStable()
    harness.detectChanges()
    expect(TestBed.inject(Router).url).toBe("/admin/staff")
    expect(nav().querySelector('[aria-current="page"]')?.textContent?.trim()).toBe("Personal")
    expect(shell.querySelector("app-staff-page")).not.toBeNull()
    expectTotals(shell)
    app.http.expectNone(r => r.params.get("tamanio") === "1")
    app.http.expectNone(r => r.url === `${api}/me`)
  })

  it("re-checks the existing guard when a sibling RRHH tab is opened after an external logout", async () => {
    const app = setupStaff(true)
    requireStaffRoute()
    const harness = await RouterTestingHarness.create("/admin/staff")
    await harness.fixture.whenStable()
    harness.detectChanges()
    const shell = harness.routeNativeElement!
    app.http
      .expectOne(
        r => r.url === api && r.params.get("pagina") === "0" && r.params.get("tamanio") === "20"
      )
      .flush({ contenido: [], pagina: 0, tamanio: 20, totalElementos: 0, totalPaginas: 0 })
    flushTotals(app.http)
    await harness.fixture.whenStable()
    harness.detectChanges()
    const nav = () =>
      shell.querySelector('app-rrhh-section-navigation nav[aria-label="Secciones de RRHH"]')!
    expect(nav()).not.toBeNull()
    // The session ends elsewhere: this navigation is the only remaining check.
    app.logoutExternally()
    await harness.fixture.whenStable()
    harness.detectChanges()
    nav().querySelector<HTMLAnchorElement>('a[href="/admin/staff/absences"]')!.click()
    await harness.fixture.whenStable()
    harness.detectChanges()
    const router = TestBed.inject(Router)
    // Every RRHH destination keeps re-checking the existing guard, so a reused frame cannot
    // carry a signed-out visitor into a sibling section.
    expect(router.url.split("?")[0]).toBe("/login")
    expect(router.parseUrl(router.url).queryParams["returnUrl"]).toBe("/admin/staff/absences")
    expect(harness.routeNativeElement?.textContent).toContain("Login destination")
    // No unauthorized child consumer and no child read are reached.
    expect(harness.routeNativeElement?.querySelector("app-staff-absences-review-page")).toBeNull()
    app.http.expectNone(r => r.url === absenceApi)
  })
})

describe("Admin users navigation", () => {
  it("lazily composes customers while retaining the users entry redirect", async () => {
    const children = ADMIN_ROUTES[0].children!
    // P02/W4: the empty admin path is the dashboard entry, no longer a users redirect.
    expect(children.find(route => route.path === "")?.redirectTo).toBeUndefined()
    expect(children.find(route => route.path === "")?.loadChildren).toBeTypeOf("function")
    const customers = children.find(route => route.path === "customers")
    expect(customers?.loadChildren).toBeDefined()
    const { CUSTOMERS_ROUTES } = await import("../../features/customers/customers.routes")
    expect(await customers!.loadChildren!()).toBe(CUSTOMERS_ROUTES)
  })
  // jsdom lacks layout observation; these tests assert semantics, not rendered geometry.
  beforeEach(() =>
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    )
  )
  afterEach(() => vi.unstubAllGlobals())
  it("protects customer deep links with the existing returnUrl contract", async () => {
    const auth = setup(false)
    await RouterTestingHarness.create("/admin/customers")
    expect(auth.restoreSession).toHaveBeenCalled()
    expect(TestBed.inject(Router).url).toBe("/login?returnUrl=%2Fadmin%2Fcustomers")
  })

  it("protects the static lead inbox deep link with the existing returnUrl", async () => {
    setup(false)
    await RouterTestingHarness.create("/admin/customers/leads")
    expect(TestBed.inject(Router).url).toBe("/login?returnUrl=%2Fadmin%2Fcustomers%2Fleads")
  })

  it("protects lead detail deep links including independent lead paging context", async () => {
    setup(false)
    await RouterTestingHarness.create("/admin/customers/leads/7?offset=10&limit=5")
    expect(TestBed.inject(Router).url).toBe(
      "/login?returnUrl=%2Fadmin%2Fcustomers%2Fleads%2F7%3Foffset%3D10%26limit%3D5"
    )
  })

  it("protects read-only customer detail deep links including paging context", async () => {
    setup(false)
    await RouterTestingHarness.create("/admin/customers/7?offset=10&limit=5")
    expect(TestBed.inject(Router).url).toBe(
      "/login?returnUrl=%2Fadmin%2Fcustomers%2F7%3Foffset%3D10%26limit%3D5"
    )
  })

  it("opens the lazy customer list inside the unchanged shared shell through CRM", async () => {
    setup(true)
    const execute = vi.fn(() => of(Result.success({ items: [], total: 0, offset: 0, limit: 20 })))
    TestBed.configureTestingModule({
      providers: [{ provide: ListCustomersUseCase, useValue: { execute } }]
    })
    const harness = await RouterTestingHarness.create("/admin/customers")
    await harness.fixture.whenStable()
    harness.detectChanges()
    const element = harness.routeNativeElement!
    expect(element.tagName.toLowerCase()).toBe("app-admin-shell")
    expect(element.querySelectorAll("app-admin-sidebar")).toHaveLength(1)
    const shellHeaders = element.querySelectorAll(".shell-body > header")
    expect(shellHeaders).toHaveLength(1)
    expect(shellHeaders[0].querySelector(".brand-mark")?.textContent).toBe("RM")
    expect(shellHeaders[0].querySelector(".session-controls")?.textContent).toContain(
      "Demo Identity"
    )
    const catalogHeaders = element.querySelectorAll(
      'app-customers-page app-catalog-frame section[aria-labelledby="customers-title"] > header'
    )
    expect(catalogHeaders).toHaveLength(1)
    expect(catalogHeaders[0].querySelector("h1#customers-title")?.textContent?.trim()).toBe(
      "Catálogo de Clientes"
    )
    expect(element.querySelector("app-customers-page")?.textContent).toContain(
      "No hay clientes activos"
    )
    expect(execute).toHaveBeenCalledExactlyOnceWith({ offset: 0, limit: 20 })
    const crm = element.querySelector('a[href="/admin/customers"]')!
    expect(crm.textContent?.trim()).toBe("CRM")
    expect(crm.getAttribute("aria-current")).toBe("page")
    expect(element.querySelector('a[href="/admin/users"]')?.hasAttribute("aria-current")).toBe(
      false
    )
  })

  it("opens the static inbox before customer :id, preserving CRM and switching between real catalog consumers", async () => {
    setup(true)
    const leads = vi.fn(() => of(Result.success({ items: [], total: 0, offset: 0, limit: 20 })))
    const customers = vi.fn(() => of(Result.success({ items: [], total: 0, offset: 0, limit: 20 })))
    const detail = vi.fn()
    TestBed.configureTestingModule({
      providers: [
        { provide: ListLeadsUseCase, useValue: { execute: leads } },
        { provide: ListCustomersUseCase, useValue: { execute: customers } },
        { provide: GetCustomerByIdUseCase, useValue: { execute: detail } }
      ]
    })
    const harness = await RouterTestingHarness.create("/admin/customers/leads")
    await harness.fixture.whenStable()
    harness.detectChanges()
    const element = harness.routeNativeElement!
    expect(element.querySelector("app-crm-shell app-crm-catalog-navigation")).not.toBeNull()
    expect(element.querySelector("app-customer-detail-page")).toBeNull()
    expect(detail).not.toHaveBeenCalled()
    expect(leads).toHaveBeenCalledExactlyOnceWith({ offset: 0, limit: 20 })
    const sidebar = element.querySelector("app-admin-sidebar")!
    expect(sidebar.querySelector('a[href="/admin/customers"]')?.textContent?.trim()).toBe("CRM")
    expect(sidebar.querySelectorAll("a")).toHaveLength(8)
    expect(sidebar.querySelector('a[href="/admin/operations"]')?.textContent?.trim()).toBe(
      "Operaciones"
    )
    const nav = element.querySelector("app-crm-catalog-navigation")!
    expect(nav.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe("Prospectos")
    nav.querySelector<HTMLAnchorElement>('a[href="/admin/customers"]')!.click()
    await harness.fixture.whenStable()
    harness.detectChanges()
    expect(TestBed.inject(Router).url).toBe("/admin/customers")
    expect(element.querySelector("app-crm-shell app-crm-catalog-navigation")).not.toBeNull()
    expect(customers).toHaveBeenCalledExactlyOnceWith({ offset: 0, limit: 20 })
    expect(
      element.querySelector('app-crm-catalog-navigation [aria-current="page"]')?.textContent?.trim()
    ).toBe("Clientes")
  })

  it("protects deep links using session restoration and the original returnUrl contract", async () => {
    const auth = setup(false)
    await RouterTestingHarness.create("/admin/users")
    expect(auth.restoreSession).toHaveBeenCalled()
    expect(TestBed.inject(Router).url).toBe("/login?returnUrl=%2Fadmin%2Fusers")
  })
  it("protects the temporary entry route before rendering the shell", async () => {
    const auth = setup(false)
    const harness = await RouterTestingHarness.create("/admin")
    expect(auth.restoreSession).toHaveBeenCalled()
    // The dashboard entry is evaluated by the existing auth guard in place of the old redirect.
    expect(TestBed.inject(Router).url).toBe("/login?returnUrl=%2Fadmin")
    expect(harness.routeNativeElement?.querySelector("app-admin-sidebar")).toBeNull()
  })

  it("logs out from the shared shell and returns to login", async () => {
    const auth = setup(true)
    const harness = await RouterTestingHarness.create("/admin/users")
    await harness.fixture.whenStable()
    const users = TestBed.inject(UserStore)
    await firstValueFrom(users.readStatistics())
    const statistics = users.selectStatistics()
    expect(statistics.loaded()).toBe(true)
    const button = Array.from(
      harness.routeNativeElement!.querySelectorAll<HTMLButtonElement>("button")
    ).find(item => item.textContent?.includes("Salir"))!
    button.click()
    await harness.fixture.whenStable()
    expect(auth.logout).toHaveBeenCalledOnce()
    expect(auth.session()).toBeNull()
    expect(statistics.result()).toBeUndefined()
    expect(statistics.loaded()).toBe(false)
    expect(TestBed.inject(Router).url).toBe("/login")
  })

  it("redirects /admin to lazy users inside one shared shell", async () => {
    setup(true)
    // P02/W4: `/admin` is now the dashboard entry, so the legacy users destination is asserted
    // through the entry contract plus `/admin/users` itself; this spec has no HTTP providers.
    const entry = ADMIN_ROUTES[0].children!.find(route => route.path === "")
    expect(entry?.redirectTo).toBeUndefined()
    expect(entry?.pathMatch).toBe("full")
    expect(entry?.loadChildren).toBeTypeOf("function")
    const harness = await RouterTestingHarness.create("/admin/users")
    expect(TestBed.inject(Router).url).toBe("/admin/users")
    expect(harness.routeNativeElement?.textContent).toContain("Demo Identity")
    const link =
      harness.routeNativeElement?.querySelector<HTMLAnchorElement>('a[href="/admin/users"]')
    expect(link?.textContent).toContain("IAM")
    expect(link?.getAttribute("aria-current")).toBe("page")
    expect(link?.querySelector('ng-icon[aria-hidden="true"]')).not.toBeNull()
    await harness.navigateByUrl("/admin/users")
    await harness.fixture.whenStable()
    harness.detectChanges()
    expect(TestBed.inject(Router).url).toBe("/admin/users")
    expect(harness.routeNativeElement?.textContent).toContain("Catálogo de Usuarios del Sistema")
    expect(harness.routeNativeElement?.tagName.toLowerCase()).toBe("app-admin-shell")
    const shellHeaders = harness.routeNativeElement!.querySelectorAll(".shell-body > header")
    expect(shellHeaders).toHaveLength(1)
    expect(shellHeaders[0].querySelector(".brand-mark")?.textContent).toBe("RM")
    expect(shellHeaders[0].querySelector(".session-controls")?.textContent).toContain(
      "Demo Identity"
    )
    const catalogHeaders = harness.routeNativeElement!.querySelectorAll(
      'app-users-page app-catalog-frame section[aria-labelledby="users-title"] > header'
    )
    expect(catalogHeaders).toHaveLength(1)
    expect(catalogHeaders[0].querySelector("h1#users-title")?.textContent?.trim()).toBe(
      "Catálogo de Usuarios del Sistema"
    )
    expect(harness.routeNativeElement?.querySelectorAll("app-admin-sidebar")).toHaveLength(1)
  })

  it("keeps active CRM, RRHH and Operaciones in General and IAM in Administration", async () => {
    setup(true)
    const harness = await RouterTestingHarness.create("/admin/users")
    const sidebar = harness.routeNativeElement!.querySelector("app-admin-sidebar")!
    const nav = sidebar.querySelector('nav[aria-label="Navegación administrativa"]')!
    const general = nav.querySelector('[role="group"][aria-label="General"]')!
    const administration = nav.querySelector('[role="group"][aria-label="Administración"]')!
    expect(general).not.toBeNull()
    expect(administration).not.toBeNull()
    expect(general.querySelectorAll("a")).toHaveLength(7)
    expect(general.querySelector('a[href="/admin/operations"]')?.textContent?.trim()).toBe(
      "Operaciones"
    )
    const crm = general.querySelector('a[href="/admin/customers"]')!
    expect(crm.textContent?.trim()).toBe("CRM")
    expect(crm.querySelector('ng-icon[aria-hidden="true"]')).not.toBeNull()
    expect(administration.querySelectorAll("button")).toHaveLength(0)
    expect(nav.querySelectorAll("a")).toHaveLength(8)
    const iam = administration.querySelector("a")!
    expect(iam.textContent?.trim()).toBe("IAM")
    expect(iam.getAttribute("aria-current")).toBe("page")
    expect(iam.querySelector('.active-dot[aria-hidden="true"]')).not.toBeNull()
    expect(sidebar.querySelector('.brand-mark[aria-hidden="true"]')?.textContent).toBe("RM")
  })

  it("overrides only the desktop left separator through Helm's variant-aware container input", async () => {
    const separator = "group-data-[side=left]:border-r"
    const override = "group-data-[side=left]:border-r-0"
    // An unprefixed width does not remove the variant rule in the actual hlm merger.
    expect(hlm(separator, "border-r-0").split(" ")).toContain(separator)
    expect(hlm(separator, override)).toBe(override)
    setup(true)
    const harness = await RouterTestingHarness.create("/admin/users")
    const container = harness.routeNativeElement!.querySelector('[data-slot="sidebar-container"]')!
    expect(container.classList.contains(override)).toBe(true)
    expect(container.classList.contains(separator)).toBe(false)
    expect(container.classList.contains("group-data-[side=right]:border-l")).toBe(true)
    expect(harness.routeNativeElement!.querySelector('[data-slot="sidebar-gap"]')).not.toBeNull()
  })

  it("defaults the custom language choice to Spanish", async () => {
    setup(true)
    const harness = await RouterTestingHarness.create("/admin/users")
    expect(harness.routeNativeElement?.querySelector("hlm-select-value")?.textContent).toContain(
      "Español"
    )
  })

  it("shows the public development environment and Spanish visual language default", async () => {
    setup(true)
    const harness = await RouterTestingHarness.create("/admin/users")
    expect(harness.routeNativeElement?.textContent).toContain("Entorno: Desarrollo")
    expect(harness.routeNativeElement?.querySelector("hlm-select-value")?.textContent).toContain(
      "Español"
    )
  })

  it("renders the stable disabled Landing destination, environment and Spanish language default", async () => {
    setup(true)
    const harness = await RouterTestingHarness.create("/admin/users")
    await harness.fixture.whenStable()
    harness.detectChanges()
    const element = harness.routeNativeElement!
    const nav = element.querySelector('nav[aria-label="Navegación administrativa"]')!
    expect(nav).not.toBeNull()
    const landing = Array.from(nav.querySelectorAll<HTMLButtonElement>("button")).find(
      item => item.textContent?.trim() === "Landing"
    )!
    expect(landing).toBeDefined()
    expect(landing.querySelector('ng-icon[aria-hidden="true"]')).not.toBeNull()
    expect(landing.disabled).toBe(true)
    expect(landing.hasAttribute("routerLink")).toBe(false)
    landing.click()
    expect(TestBed.inject(Router).url).toBe("/admin/users")
    expect(element.textContent).toContain("Sistema seguro y activo")
    expect(element.textContent).toContain("Entorno: Desarrollo")
    expect(element.querySelector(".status-header select")).toBeNull()
    expect(element.querySelector('label[for="admin-language"]')?.textContent).toContain("Idioma")
    expect(element.querySelector("hlm-select-value")?.textContent).toContain("Español")
    expect(element.querySelector("button[hlmSidebarTrigger]")).not.toBeNull()
  })
})

// QuickBooks T2 / S1–S3: one feature-owned lazy screen, gated only by the existing auth policy.
describe("Admin QuickBooks route integration", () => {
  const deadline = 4102444800000

  function setupQuickbooks(authenticated: boolean) {
    const currentAuth = new BehaviorSubject<AuthSession | null>(
      authenticated
        ? AuthSession.create("QuickBooks Admin", "admin@example.test", null, deadline, 4)
        : null
    )
    const session = signal<AuthSession | null>(currentAuth.value)
    const auth = {
      session,
      restoreSession: vi.fn(() => of(currentAuth.value)),
      logout: vi.fn(),
      languageUpdating: signal(false),
      updateLanguage: vi.fn(() => of(Result.failure(new AuthError("UNEXPECTED"))))
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([...ADMIN_ROUTES, { path: "login", component: LoginDestination }]),
        { provide: AuthStore, useValue: auth },
        { provide: ObserveAuthSessionUseCase, useValue: { execute: () => currentAuth } }
      ]
    })
    return {
      auth,
      /** Ends the session outside this app's shell, so only route activation can notice it. */
      logoutExternally: () => {
        session.set(null)
        currentAuth.next(null)
      }
    }
  }

  function requireQuickbooksRoute() {
    const route = ADMIN_ROUTES[0].children!.find(item => item.path === "quickbooks")
    // Fail on the missing contract, never on Angular's unrelated no-match exception.
    expect(route, "Missing lazy /admin/quickbooks route").toBeDefined()
    expect(route!.loadChildren).toBeTypeOf("function")
    return route!
  }

  /** The feature composition is route-scoped, so it is never resolvable from the root injector. */
  const featureScope = () =>
    TestBed.runInInjectionContext(() => inject(QuickbooksMemorySource, { optional: true }))

  it("lazily composes QuickBooks next to the preserved siblings and reuses the real authGuard", async () => {
    const route = requireQuickbooksRoute()
    expect(await route.loadChildren!()).toBe(QUICKBOOKS_ROUTES)
    expect(route.component).toBeUndefined()
    expect(route.providers).toBeUndefined()
    // The guard is the application's own policy object: no role ACL, dedicated guard or env gate.
    expect(QUICKBOOKS_ROUTES).toHaveLength(1)
    expect(QUICKBOOKS_ROUTES[0].path).toBe("")
    expect(QUICKBOOKS_ROUTES[0].canActivate).toEqual([authGuard])
    const children = ADMIN_ROUTES[0].children!
    for (const path of ["users", "customers", "staff", "operations", "support", "reports"]) {
      expect(children.find(item => item.path === path)?.loadChildren).toBeTypeOf("function")
    }
  })

  it("redirects a guest deep link to login with its returnUrl and installs no feature scope", async () => {
    const app = setupQuickbooks(false)
    requireQuickbooksRoute()
    const harness = await RouterTestingHarness.create("/admin/quickbooks")
    expect(app.auth.restoreSession).toHaveBeenCalled()
    const router = TestBed.inject(Router)
    expect(router.url).toBe("/login?returnUrl=%2Fadmin%2Fquickbooks")
    expect(harness.routeNativeElement?.querySelector("app-admin-sidebar")).toBeNull()
    expect(harness.routeNativeElement?.querySelector("app-quickbooks-connection-page")).toBeNull()
    expect(featureScope()).toBeNull()
  })

  it("opens the connection screen in the shared shell with QuickBooks active in General", async () => {
    setupQuickbooks(true)
    requireQuickbooksRoute()
    const harness = await RouterTestingHarness.create("/admin/quickbooks")
    await harness.fixture.whenStable()
    harness.detectChanges()
    const shell = harness.routeNativeElement!
    expect(shell.tagName.toLowerCase()).toBe("app-admin-shell")
    expect(shell.querySelectorAll("app-admin-sidebar")).toHaveLength(1)
    const page = shell.querySelector("app-quickbooks-connection-page")
    expect(page).not.toBeNull()
    // The lazy route installs the feature's own in-memory document for its consumer only: it is
    // visible from the routed component and never from the application root.
    const pageDebug = harness.fixture.debugElement.query(By.directive(QuickbooksConnectionPage))
    expect(pageDebug).not.toBeNull()
    expect(pageDebug!.injector.get(QuickbooksMemorySource, null)).not.toBeNull()
    expect(featureScope()).toBeNull()
    expect(page!.querySelector('[data-quickbooks-state="connected"]')).not.toBeNull()
    expect(page!.querySelector("[data-quickbooks-company]")?.textContent?.trim()).toBe(
      connectedStatus().companyName
    )
    const sidebar = shell.querySelector("app-admin-sidebar")!
    const link = sidebar.querySelector<HTMLAnchorElement>('a[href="/admin/quickbooks"]')
    expect(link, "Missing QuickBooks sidebar destination").not.toBeNull()
    expect(link!.textContent?.trim()).toBe("QuickBooks")
    expect(link!.getAttribute("aria-current")).toBe("page")
    for (const path of ["users", "customers", "staff", "operations", "support", "reports"]) {
      expect(sidebar.querySelector(`a[href="/admin/${path}"]`)?.hasAttribute("aria-current")).toBe(
        false
      )
    }
  })

  it("re-checks the existing guard when a sibling destination is opened after an external logout", async () => {
    const app = setupQuickbooks(true)
    requireQuickbooksRoute()
    const harness = await RouterTestingHarness.create("/admin/quickbooks")
    await harness.fixture.whenStable()
    harness.detectChanges()
    const shell = harness.routeNativeElement!
    const crm = shell.querySelector<HTMLAnchorElement>('a[href="/admin/customers"]')!
    expect(crm).not.toBeNull()
    app.logoutExternally()
    await harness.fixture.whenStable()
    harness.detectChanges()
    crm.click()
    await harness.fixture.whenStable()
    harness.detectChanges()
    const router = TestBed.inject(Router)
    expect(router.url.split("?")[0]).toBe("/login")
    expect(router.parseUrl(router.url).queryParams["returnUrl"]).toBe("/admin/customers")
    expect(harness.routeNativeElement?.querySelector("app-quickbooks-connection-page")).toBeNull()
    expect(harness.routeNativeElement?.textContent).toContain("Login destination")
  })
})
