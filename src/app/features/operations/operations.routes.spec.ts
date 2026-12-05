import { Component, createEnvironmentInjector, EnvironmentInjector } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { By } from "@angular/platform-browser"
import { HttpRequest } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { Router } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { firstValueFrom } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ViewService } from "@ngneat/overview"
import { HotToastService } from "@ngxpert/hot-toast"
import { appConfig } from "@/app/core/config/app.config"
import { ADMIN_ROUTES } from "@/app/experiences/admin/admin.routes"
import { authGuard } from "@/app/features/auth/presentation/guards/auth.guard"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { provideCatalogToast } from "@/app/shared/notifications/catalog-toast"
import { OPERATIONS_ROUTES } from "./operations.routes"
import { ServiceRequestsPage } from "./presentation/pages/service-requests-page/service-requests-page"
import { ServiceRequestDetailPage } from "./presentation/pages/service-request-detail-page/service-request-detail-page"
import { ServiceRequestsStore } from "./presentation/state/service-requests.store"
import { ServiceOrdersPage } from "./presentation/pages/service-orders-page/service-orders-page"
import { ServiceOrderDetailPage } from "./presentation/pages/service-order-detail-page/service-order-detail-page"
import { ordersDtoPage } from "./presentation/pages/service-orders-page/service-orders-page.testing"
import { orderDetailDto } from "./presentation/pages/service-order-detail-page/service-order-detail-page.testing"
import { ServiceOrdersStore } from "./presentation/state/service-orders.store"
import { OPERATIONS_REPOSITORY } from "./domain/repositories/operations.repository"
import { OperationsRepositoryImpl } from "./infrastructure/repositories/operations.repository-impl"
import { AgendaPage } from "./presentation/pages/agenda-page/agenda-page"
import { ServiceOrderTeamPage } from "./presentation/pages/service-order-team-page/service-order-team-page"
import { OperationsShell } from "./presentation/pages/operations-shell/operations-shell"
import { AgendaStore } from "./presentation/state/agenda.store"
import { agendaDto } from "./presentation/state/agenda.testing"
import { agendaWeekWindow, civilToday } from "./presentation/navigation/agenda-calendar"

@Component({ template: "Login destination" })
class LoginDestination {}

const api = "http://localhost:8080/api/solicitudes"
const ordersApi = "http://localhost:8080/api/ordenes"
const dto = {
  idSolicitud: 17,
  idCliente: 5,
  cliente: "Cliente del servidor",
  idPropiedad: 7,
  propiedad: "Propiedad del servidor",
  idTipoServicio: 9,
  tipoServicio: "Limpieza",
  descripcion: null,
  fechaDeseada: null,
  estado: "registrada",
  registradoPor: "Actor del servidor",
  fechaRegistro: "2026-01-01T12:00:00Z",
  fechaActualizacion: null
}

/**
 * T5/S7: the real shell renders four KPI cards that read exact server totals through queries of
 * `tamanio=1` (`solicitudes?estado=registrada` plus three `ordenes` states). Those reads live
 * outside every list/detail read this suite pins, so they are answered with a valid empty page
 * before the assertions that count requests. The exact four queries are owned and pinned by
 * `operations-shell.spec.ts`, not here.
 */
function isShellMetric(request: HttpRequest<unknown>): boolean {
  return (request.url === api || request.url === ordersApi) && request.params.get("tamanio") === "1"
}

function flushShellMetrics(http: HttpTestingController): void {
  const pending = http.match(isShellMetric)
  expect(pending.length, "Shell KPI totals read once each").toBe(4)
  for (const request of pending)
    request.flush({ contenido: [], pagina: 0, tamanio: 1, totalElementos: 0, totalPaginas: 0 })
}

function requireAdminEntry() {
  const route = ADMIN_ROUTES[0].children!.find(route => route.path === "operations")
  expect(route, "Missing approved lazy /admin/operations entry").toBeDefined()
  expect(route!.loadChildren).toBeTypeOf("function")
  return route!
}

async function setup(authenticated: boolean) {
  TestBed.configureTestingModule({
    providers: [...appConfig.providers, provideHttpClientTesting()]
  })
  TestBed.inject(Router).resetConfig([
    ...ADMIN_ROUTES,
    { path: "login", component: LoginDestination }
  ])
  const auth = TestBed.inject(AuthStore),
    http = TestBed.inject(HttpTestingController)
  if (authenticated) {
    const pending = firstValueFrom(
      auth.login({ email: "caller@example.test", password: "FakePassword1" })
    )
    http.expectOne("http://localhost:8080/api/auth/login").flush({
      token: "fake-access",
      tipo: "Bearer",
      expiraEnSegundos: 60,
      refreshToken: "fake-refresh",
      refreshExpiraEnSegundos: 600,
      usuario: {
        idUsuario: 19,
        nombre: "Caller",
        correo: "caller@example.test",
        idRol: 9,
        rol: "Backend role",
        idioma: "es",
        debeCambiarPassword: false,
        permisos: []
      }
    })
    expect((await pending).success).toBe(true)
  }
  vi.spyOn(auth, "restoreSession")
  return { auth, http }
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
  )
})
afterEach(() => vi.unstubAllGlobals())

// Spec: odd/tasks/wp7-operations.md T5/S1-S4; no role ACL or new write consumers.
describe("Operations protected request integration", () => {
  // T6F / S1,S3,S4,S5,S6,S8: additive integration, not independent leaf acceptance.
  // S1,S2: one persistent frame owns the tab navigation; the leaves stay lazy consumers.
  const shell = () => OPERATIONS_ROUTES.find(route => route.loadComponent)

  it("keeps the requests default and groups every consumer under one guarded shell", () => {
    expect(OPERATIONS_ROUTES.map(route => route.path)).toEqual(["", ""])
    expect(OPERATIONS_ROUTES[0]).toMatchObject({ pathMatch: "full", redirectTo: "requests" })
    const frame = shell()!
    expect(frame.canActivate).toEqual([authGuard])
    expect(frame.component).toBeUndefined()
    expect(frame.children!.map(route => route.path)).toEqual([
      "requests",
      "requests/:id",
      "orders",
      // T3: a peer of the order detail, so the tabs of this frame stay mounted on it.
      "orders/:id/team",
      "orders/:id",
      "agenda"
    ])
    expect(frame.children!.every(route => route.canActivate === undefined)).toBe(true)
  })

  it("lazy loads the persistent operations frame", async () => {
    expect(await shell()!.loadComponent!()).toBe(OperationsShell)
  })

  it.each([
    ["requests", ServiceRequestsPage],
    ["requests/:id", ServiceRequestDetailPage],
    ["orders", ServiceOrdersPage],
    ["orders/:id", ServiceOrderDetailPage],
    ["orders/:id/team", ServiceOrderTeamPage],
    ["agenda", AgendaPage]
  ] as const)("lazy loads %s inside the guarded shell", async (path, component) => {
    const route = shell()!.children!.find(route => route.path === path)
    expect(route, `Missing protected request route: ${path}`).toBeDefined()
    expect(route!.component).toBeUndefined()
    expect(route!.providers).toEqual(expect.any(Array))
    expect(await route!.loadComponent!()).toBe(component)
  })

  it("adds its lazy group without replacing the protected shell, old groups or users redirect", async () => {
    const route = requireAdminEntry()
    expect(await route.loadChildren!()).toBe(OPERATIONS_ROUTES)
    expect(route.providers).toBeUndefined()
    expect(ADMIN_ROUTES[0].canActivate).toEqual([authGuard])
    const children = ADMIN_ROUTES[0].children!
    // P02/W4: the empty admin path is the dashboard entry, no longer a users redirect.
    expect(children.find(route => route.path === "")).toMatchObject({ pathMatch: "full" })
    expect(children.find(route => route.path === "")?.redirectTo).toBeUndefined()
    expect(children.find(route => route.path === "")?.loadChildren).toBeTypeOf("function")
    for (const path of ["users", "customers", "staff"])
      expect(children.find(route => route.path === path)?.loadChildren).toBeTypeOf("function")
    // T3: no parallel top-level bypass remains; the assignment page lives inside this group only.
    expect(children.some(route => (route.path ?? "").startsWith("operations/"))).toBe(false)
  })

  it("owns complete distinct route toast scopes and inherits root request/order/auth/repository lifetimes", () => {
    const routes = OPERATIONS_ROUTES[1].children!.filter(route => route.loadComponent)
    expect(routes).toHaveLength(6)
    TestBed.configureTestingModule({ providers: appConfig.providers })
    const root = TestBed.inject(EnvironmentInjector)
    const reference = createEnvironmentInjector(provideCatalogToast(), root)
    const scopes = routes.map(route => createEnvironmentInjector(route.providers ?? [], root))
    try {
      const store = root.get(ServiceRequestsStore),
        orders = root.get(ServiceOrdersStore),
        repository = root.get(OperationsRepositoryImpl),
        auth = root.get(AuthStore)
      expect(root.get(OPERATIONS_REPOSITORY)).toBe(repository)
      const toasts = scopes.map(scope => scope.get(HotToastService, null, { self: true }))
      const views = scopes.map(scope => scope.get(ViewService, null, { self: true }))
      scopes.forEach((scope, index) => {
        expect(toasts[index]).not.toBeNull()
        expect(views[index]).not.toBeNull()
        expect(toasts[index]!.defaultConfig).toEqual(reference.get(HotToastService).defaultConfig)
        expect(scope.get(ServiceRequestsStore, null, { self: true })).toBeNull()
        expect(scope.get(AuthStore, null, { self: true })).toBeNull()
        expect(scope.get(ServiceOrdersStore, null, { self: true })).toBeNull()
        expect(scope.get(OPERATIONS_REPOSITORY, null, { self: true })).toBeNull()
        expect(scope.get(OperationsRepositoryImpl, null, { self: true })).toBeNull()
        expect(scope.get(ServiceOrdersStore)).toBe(orders)
        expect(scope.get(OPERATIONS_REPOSITORY)).toBe(repository)
        expect(scope.get(ServiceRequestsStore)).toBe(store)
        expect(scope.get(AuthStore)).toBe(auth)
      })
      expect(new Set(toasts).size).toBe(6)
      expect(new Set(views).size).toBe(6)
    } finally {
      scopes.forEach(scope => scope.destroy())
      reference.destroy()
    }
  })

  it.each([
    "/admin/operations",
    "/admin/operations/requests",
    "/admin/operations/requests/17?page=2&size=5",
    "/admin/operations/orders",
    "/admin/operations/orders/17?page=2&size=5",
    "/admin/operations/orders/17/team?page=2&size=5",
    "/admin/operations/agenda"
  ])("restores guest %s and redirects to login without private UI or requests", async url => {
    const app = await setup(false)
    requireAdminEntry()
    const harness = await RouterTestingHarness.create(url)
    expect(app.auth.restoreSession).toHaveBeenCalled()
    const returnUrl = url === "/admin/operations" ? "/admin/operations/requests" : url
    expect(TestBed.inject(Router).url).toBe(`/login?returnUrl=${encodeURIComponent(returnUrl)}`)
    expect(harness.routeNativeElement?.textContent).toContain("Login destination")
    expect(harness.routeNativeElement?.querySelector("app-admin-shell")).toBeNull()
    app.http.expectNone(request => request.url.includes("/api/"))
    app.http.verify()
  })

  it.each([
    ["/admin/operations", "app-service-requests-page", api, 0, 20],
    ["/admin/operations/requests?page=2&size=5", "app-service-requests-page", api, 2, 5],
    [
      "/admin/operations/requests/17?page=2&size=5",
      "app-service-request-detail-page",
      `${api}/17`,
      2,
      5
    ]
  ] as const)(
    "opens %s in the existing shell with Operaciones active and one root-owned GET",
    async (url, selector, endpoint, page, size) => {
      const app = await setup(true)
      requireAdminEntry()
      const harness = await RouterTestingHarness.create(url)
      flushShellMetrics(app.http)
      const request = app.http.expectOne(request => request.url === endpoint)
      expect(request.request.method).toBe("GET")
      expect(request.request.headers.get("Authorization")).toBe("Bearer fake-access")
      expect(request.request.transferCache).toBe(false)
      if (endpoint === api) {
        expect(request.request.params.get("pagina")).toBe(String(page))
        expect(request.request.params.get("tamanio")).toBe(String(size))
        request.flush({
          contenido: [],
          pagina: page,
          tamanio: size,
          totalElementos: 0,
          totalPaginas: 0
        })
      } else request.flush(dto)
      await harness.fixture.whenStable()
      harness.detectChanges()
      // Only the list consumer mounts the filter row; the detail page reads no catalog.
      if (selector === "app-service-requests-page") {
        const customersRead = app.http.expectOne(
          request =>
            request.url === "http://localhost:8080/api/clientes" &&
            request.params.get("pagina") === "0" &&
            request.params.get("tamanio") === "20"
        )
        expect(customersRead.request.transferCache).toBe(false)
        customersRead.flush({ contenido: [], pagina: 0, tamanio: 20, totalElementos: 0 })
        await harness.fixture.whenStable()
        harness.detectChanges()
      }
      const shell = harness.routeNativeElement!
      expect(shell.tagName.toLowerCase()).toBe("app-admin-shell")
      expect(shell.querySelectorAll("app-admin-sidebar")).toHaveLength(1)
      expect(shell.querySelectorAll(selector)).toHaveLength(1)
      expect(shell.querySelectorAll(`${selector} app-catalog-frame`)).toHaveLength(1)
      expect(harness.routeDebugElement!.injector.get(ServiceRequestsStore)).toBe(
        TestBed.inject(ServiceRequestsStore)
      )
      const link = shell.querySelector('a[href="/admin/operations"]')!
      expect(link, "Missing Operaciones sidebar destination").not.toBeNull()
      expect(link.textContent?.trim()).toBe("Operaciones")
      expect(link.getAttribute("aria-current")).toBe("page")
      expect(shell.querySelector('a[href="/admin/customers"]')?.textContent?.trim()).toBe("CRM")
      expect(shell.querySelector('a[href="/admin/staff"]')?.textContent?.trim()).toBe("RRHH")
      expect(shell.querySelector('a[href="/admin/users"]')?.textContent?.trim()).toBe("IAM")
      expect(app.auth.restoreSession).toHaveBeenCalled()
      expect(TestBed.inject(Router).url).toBe(
        url === "/admin/operations" ? "/admin/operations/requests" : url
      )
      // S1,S2: one persistent frame renders the tab navigation exactly once.
      expect(shell.querySelectorAll("app-operations-section-navigation")).toHaveLength(1)
      const tabs = shell.querySelectorAll("app-operations-section-navigation a")
      expect(Array.from(tabs).map(tab => tab.textContent?.trim())).toEqual([
        "Solicitudes",
        "Órdenes",
        "Agenda"
      ])
      expect(
        shell.querySelectorAll("app-operations-section-navigation [aria-current=page]")
      ).toHaveLength(1)
      expect(
        shell
          .querySelector("app-operations-section-navigation [aria-current=page]")
          ?.textContent?.trim()
      ).toBe("Solicitudes")
      app.http.verify()
    }
  )

  it.each([
    ["/admin/operations/orders?page=2&size=5", "app-service-orders-page", false],
    ["/admin/operations/orders/17?page=2&size=5", "app-service-order-detail-page", true]
  ] as const)(
    "opens authenticated %s through the real root HTTP/Bearer composition",
    async (url, selector, detail) => {
      const app = await setup(true)
      const harness = await RouterTestingHarness.create(url)
      flushShellMetrics(app.http)
      const endpoint = `http://localhost:8080/api/ordenes${detail ? "/17" : ""}`
      const pending = app.http.expectOne(request => request.url === endpoint)
      expect(pending.request.method).toBe("GET")
      expect(pending.request.headers.get("Authorization")).toBe("Bearer fake-access")
      expect(pending.request.transferCache).toBe(false)
      if (detail) {
        expect(pending.request.params.keys()).toEqual([])
        pending.flush(orderDetailDto())
      } else {
        expect(pending.request.params.keys().sort()).toEqual(["pagina", "tamanio"])
        expect(pending.request.params.get("pagina")).toBe("2")
        expect(pending.request.params.get("tamanio")).toBe("5")
        pending.flush(ordersDtoPage(2, 5, 11))
      }
      await harness.fixture.whenStable()
      harness.detectChanges()
      // The order list filters read one page of customers and one page of active staff.
      if (!detail) {
        const customers = app.http.expectOne(
          request =>
            request.url === "http://localhost:8080/api/clientes" &&
            request.params.get("tamanio") === "20"
        )
        customers.flush({ contenido: [], pagina: 0, tamanio: 20, totalElementos: 0 })
        const staff = app.http.expectOne(
          request => request.url === "http://localhost:8080/api/personal"
        )
        expect(staff.request.params.get("activo")).toBe("true")
        expect(staff.request.params.get("tamanio")).toBe("20")
        staff.flush({ contenido: [], pagina: 0, tamanio: 20, totalElementos: 0 })
        await harness.fixture.whenStable()
        harness.detectChanges()
      }
      const shell = harness.routeNativeElement!
      expect(shell.tagName.toLowerCase()).toBe("app-admin-shell")
      expect(shell.querySelectorAll("app-admin-sidebar")).toHaveLength(1)
      expect(shell.querySelectorAll(selector)).toHaveLength(1)
      expect(shell.querySelectorAll(`${selector} app-catalog-frame`)).toHaveLength(1)
      expect(shell.textContent).toContain("Cliente suministrado")
      const consumer = harness.fixture.debugElement.query(
        By.directive(detail ? ServiceOrderDetailPage : ServiceOrdersPage)
      )
      expect(consumer, "Rendered order consumer debug element").not.toBeNull()
      expect(consumer.injector.get(ServiceOrdersStore)).toBe(TestBed.inject(ServiceOrdersStore))
      expect(consumer.injector.get(ServiceRequestsStore)).toBe(TestBed.inject(ServiceRequestsStore))
      expect(consumer.injector.get(OPERATIONS_REPOSITORY)).toBe(
        TestBed.inject(OperationsRepositoryImpl)
      )
      expect(consumer.injector.get(AuthStore)).toBe(app.auth)
      const operations = shell.querySelector('a[href="/admin/operations"]')!
      expect(operations.textContent?.trim()).toBe("Operaciones")
      expect(operations.getAttribute("aria-current")).toBe("page")
      for (const [path, label] of [
        ["users", "IAM"],
        ["customers", "CRM"],
        ["staff", "RRHH"]
      ])
        expect(shell.querySelector(`a[href="/admin/${path}"]`)?.textContent?.trim()).toBe(label)
      expect(shell.querySelector('app-admin-sidebar a[href="/admin/operations/orders"]')).toBeNull()
      expect(TestBed.inject(Router).url).toBe(url)
      expect(app.auth.restoreSession).toHaveBeenCalled()
      app.http.verify()
    }
  )

  it("opens the assignment page inside the persistent shell, keeping its tabs and one owner read each", async () => {
    const app = await setup(true)
    const url = "/admin/operations/orders/17/team?page=2&size=5"
    const harness = await RouterTestingHarness.create(url)
    flushShellMetrics(app.http)
    const settle = async () => {
      await harness.fixture.whenStable()
      harness.detectChanges()
    }
    const detail = app.http.expectOne(request => request.url === `${ordersApi}/17`)
    expect(detail.request.method).toBe("GET")
    expect(detail.request.headers.get("Authorization")).toBe("Bearer fake-access")
    expect(detail.request.transferCache).toBe(false)
    expect(detail.request.params.keys()).toEqual([])
    detail.flush(orderDetailDto())
    await settle()
    // One verified active-staff page for the catalog picker, then the order-scoped absence check
    // of the captured team: no alternate read path and no inferred staff id.
    const staff = app.http.expectOne(
      request => request.url === "http://localhost:8080/api/personal"
    )
    expect(staff.request.headers.get("Authorization")).toBe("Bearer fake-access")
    expect(staff.request.params.get("pagina")).toBe("0")
    expect(staff.request.params.get("tamanio")).toBe("20")
    expect(staff.request.params.get("activo")).toBe("true")
    staff.flush({ contenido: [], pagina: 0, tamanio: 20, totalElementos: 0, totalPaginas: 0 })
    await settle()
    const absence = app.http.expectOne(
      request => request.url === `${ordersApi}/17/asignaciones/disponibilidad`
    )
    expect(absence.request.method).toBe("GET")
    expect(absence.request.headers.get("Authorization")).toBe("Bearer fake-access")
    expect(absence.request.transferCache).toBe(false)
    expect(absence.request.params.getAll("idPersonal")).toEqual(["21", "22"])
    absence.flush({
      idOrden: 17,
      fecha: "2024-02-29",
      candidatos: [
        { idPersonal: 21, ausenciaAprobada: false },
        { idPersonal: 22, ausenciaAprobada: false }
      ]
    })
    await settle()
    const shell = harness.routeNativeElement!
    expect(shell.tagName.toLowerCase()).toBe("app-admin-shell")
    expect(shell.querySelectorAll("app-service-order-team-page")).toHaveLength(1)
    expect(shell.querySelectorAll("app-service-order-team-page app-catalog-frame")).toHaveLength(1)
    // S1: the peer route keeps the frame mounted, so its tab navigation is still there.
    expect(shell.querySelectorAll("app-operations-section-navigation")).toHaveLength(1)
    const tabs = shell.querySelectorAll("app-operations-section-navigation a")
    expect(Array.from(tabs).map(tab => tab.textContent?.trim())).toEqual([
      "Solicitudes",
      "Órdenes",
      "Agenda"
    ])
    expect(
      shell
        .querySelector("app-operations-section-navigation [aria-current=page]")
        ?.textContent?.trim()
    ).toBe("Órdenes")
    const back = shell.querySelector<HTMLAnchorElement>(
      "app-service-order-team-page [catalogControls] a"
    )
    expect(back, "Return link to the verified order").not.toBeNull()
    expect(back!.getAttribute("href")).toBe("/admin/operations/orders/17?page=2&size=5")
    expect(TestBed.inject(Router).url).toBe(url)
    expect(app.auth.restoreSession).toHaveBeenCalled()
    app.http.expectNone(request => request.method !== "GET")
    app.http.verify()
  })

  it("opens protected Agenda on the current week, then dispatches one explicit root-composed GET and links the actual order", async () => {
    const app = await setup(true)
    const harness = await RouterTestingHarness.create("/admin/operations/agenda")
    flushShellMetrics(app.http)
    const settle = async () => {
      await harness.fixture.whenStable()
      harness.detectChanges()
    }
    await settle()
    const consumer = harness.fixture.debugElement.query(By.directive(AgendaPage))
    expect(consumer).not.toBeNull()
    expect(consumer.injector.get(AgendaStore)).toBeDefined()
    expect(TestBed.inject(AgendaStore, null)).toBeNull()
    expect(consumer.injector.get(OPERATIONS_REPOSITORY)).toBe(
      TestBed.inject(OperationsRepositoryImpl)
    )
    expect(consumer.injector.get(AuthStore)).toBe(app.auth)
    expect(consumer.injector.get(HotToastService)).toBeDefined()
    // The approved default is the current Monday→Sunday week, so mounting dispatches exactly one
    // agenda read for that window next to the staff picker's own catalog page.
    const week = agendaWeekWindow(civilToday())!
    const mount = app.http.expectOne(r => r.url === "http://localhost:8080/api/agenda")
    expect(mount.request.method).toBe("GET")
    expect(mount.request.headers.get("Authorization")).toBe("Bearer fake-access")
    expect(mount.request.transferCache).toBe(false)
    expect(mount.request.params.keys().sort()).toEqual(["desde", "hasta"])
    expect(mount.request.params.get("desde")).toBe(week.from)
    expect(mount.request.params.get("hasta")).toBe(week.until)
    mount.flush([])
    const shell = harness.routeNativeElement!
    expect(shell.querySelector('app-admin-sidebar a[href="/admin/operations/agenda"]')).toBeNull()
    expect(shell.querySelector('a[href="/admin/operations"]')?.getAttribute("aria-current")).toBe(
      "page"
    )
    // S3/S4: the controls, including the staff picker, live in the frame header row.
    const filters = shell.querySelector(
      "app-agenda-page app-catalog-frame header app-catalog-filters"
    )!
    expect(filters, "Agenda filter row inside the frame header").not.toBeNull()
    expect(filters.querySelectorAll("app-catalog-combobox")).toHaveLength(1)
    expect(shell.querySelector('app-agenda-page button[type="submit"]')).toBeNull()
    const staff = app.http.expectOne(r => r.url === "http://localhost:8080/api/personal")
    expect(staff.request.method).toBe("GET")
    expect(staff.request.headers.get("Authorization")).toBe("Bearer fake-access")
    expect(staff.request.transferCache).toBe(false)
    expect(staff.request.params.get("pagina")).toBe("0")
    expect(staff.request.params.get("tamanio")).toBe("20")
    expect(staff.request.params.get("activo")).toBe("true")
    staff.flush({ contenido: [], pagina: 0, tamanio: 20, totalElementos: 0, totalPaginas: 0 })
    await settle()
    const date = shell.querySelector<HTMLInputElement>("#agenda-date")!
    expect(date.value).toBe(civilToday())
    // S5: the explicit date applies at once, without any submit action, and the week view keeps
    // asking for the Monday→Sunday window that contains it.
    const explicit = agendaWeekWindow("2024-02-29")!
    date.value = "2024-02-29"
    date.dispatchEvent(new Event("input", { bubbles: true }))
    await settle()
    const pending = app.http.expectOne(r => r.url === "http://localhost:8080/api/agenda")
    expect(pending.request.method).toBe("GET")
    expect(pending.request.headers.get("Authorization")).toBe("Bearer fake-access")
    expect(pending.request.transferCache).toBe(false)
    expect(pending.request.params.keys().sort()).toEqual(["desde", "hasta"])
    expect(pending.request.params.get("desde")).toBe(explicit.from)
    expect(pending.request.params.get("hasta")).toBe(explicit.until)
    pending.flush([agendaDto()])
    await settle()
    // S8: the calendar renders the shift as an event that carries the actual order id.
    const event = shell.querySelector(
      'app-agenda-page app-agenda-board [data-agenda-order-id="17"]'
    )
    expect(event, "Agenda event for the actual order").not.toBeNull()
    expect(event!.getAttribute("aria-label")).toContain("2024-02-29")
    app.http.verify()
  })

  it("navigates requests → orders → loaded detail → effective inbox → requests without duplicate reads", async () => {
    const app = await setup(true)
    const harness = await RouterTestingHarness.create("/admin/operations")
    flushShellMetrics(app.http)
    app.http
      .expectOne(request => request.url === api)
      .flush({
        contenido: [],
        pagina: 0,
        tamanio: 20,
        totalElementos: 0,
        totalPaginas: 0
      })
    const settle = async () => {
      await harness.fixture.whenStable()
      harness.detectChanges()
    }
    await settle()
    const ordersLink = harness.routeNativeElement!.querySelector<HTMLAnchorElement>(
      'app-operations-section-navigation a[href="/admin/operations/orders"]'
    )
    expect(ordersLink, "Missing working Órdenes tab link").not.toBeNull()
    ordersLink!.click()
    await settle()
    const list = app.http.expectOne(request => request.url === ordersApi)
    expect(list.request.headers.get("Authorization")).toBe("Bearer fake-access")
    list.flush(ordersDtoPage(0, 5, 1))
    await settle()
    const detailLink = harness.routeNativeElement!.querySelector<HTMLAnchorElement>(
      "app-service-orders-page [catalogDesktop] a"
    )!
    expect(detailLink.getAttribute("href")).toBe("/admin/operations/orders/17?page=0&size=5")
    detailLink.click()
    await settle()
    const detail = app.http.expectOne(`${ordersApi}/17`)
    expect(detail.request.headers.get("Authorization")).toBe("Bearer fake-access")
    detail.flush(orderDetailDto())
    await settle()
    const back = harness.routeNativeElement!.querySelector<HTMLAnchorElement>(
      "app-service-order-detail-page [catalogControls] a"
    )!
    expect(back).not.toBeNull()
    expect(back.getAttribute("href")).toBe("/admin/operations/orders?page=0&size=5")
    back.click()
    await settle()
    app.http
      .expectOne(request => request.url === ordersApi && request.params.get("tamanio") === "5")
      .flush(ordersDtoPage(0, 5, 1))
    await settle()
    const requestsLink = harness.routeNativeElement!.querySelector<HTMLAnchorElement>(
      'app-operations-section-navigation a[href="/admin/operations/requests"]'
    )!
    expect(requestsLink, "Missing Solicitudes tab link").not.toBeNull()
    requestsLink.click()
    await settle()
    expect(TestBed.inject(Router).url).toBe("/admin/operations/requests")
    expect(harness.routeNativeElement!.querySelector("app-service-requests-page")).not.toBeNull()
    // The original successful 0/20 requests list entry is still fresh in the root store. The
    // assertion stays scoped to that list query: the shell's own `tamanio=1` KPI read is
    // accounted for above and is not a list read.
    app.http.expectNone(request => request.url === api && request.params.get("tamanio") === "20")
    // The filter pickers read one page each per mounted list; they are separate from the
    // list reads this test is pinning, so they are flushed here instead of left open.
    for (const catalog of [
      "http://localhost:8080/api/clientes",
      "http://localhost:8080/api/personal"
    ])
      app.http
        .match(request => request.url === catalog)
        .filter(pending => !pending.cancelled)
        .forEach(pending =>
          pending.flush({ contenido: [], pagina: 0, tamanio: 20, totalElementos: 0 })
        )
    await settle()
    app.http.verify()
  })
})
