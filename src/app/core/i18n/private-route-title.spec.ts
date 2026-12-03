import { Component, signal } from "@angular/core"
import { ComponentFixture, TestBed } from "@angular/core/testing"
import {
  provideRouter,
  Route,
  Router,
  Routes,
  withDisabledInitialNavigation
} from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { of } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { App, ENTRY_PATH } from "@/app/app"
import { routes as APP_ROUTES } from "@/app/app.routes"
import { ADMIN_ROUTES } from "@/app/experiences/admin/admin.routes"
import { AdminShell } from "@/app/experiences/admin/presentation/components/admin-shell/admin-shell"
import { PORTAL_ROUTES } from "@/app/experiences/portal/portal.routes"
import { PortalShell } from "@/app/experiences/portal/presentation/components/portal-shell/portal-shell"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { privateRouteTitle, PRIVATE_ROUTE_TITLES } from "./private-route-titles.messages"

/**
 * T9/S1–S2 — document titles of the two private experiences.
 *
 * These cases run the REAL router, the REAL `DefaultTitleStrategy` and the REAL shells: Angular
 * applies a route title during its own navigation, so the only honest way to prove the
 * localization is to complete a navigation and read the title the document is left with. Nothing
 * here stubs the title strategy, the router state or the effect scheduling.
 */
@Component({ selector: "app-title-probe-page", template: "<p>probe</p>" })
class TitleProbePage {}

/** A routed probe: the shell under test plus titled children shaped like the real private trees. */
function privateRoutes(shell: "admin" | "portal", children: Route[]): Routes {
  return [{ path: shell, component: shell === "admin" ? AdminShell : PortalShell, children }]
}

/**
 * Experiences the localization does not reach (login, `/staff`, the public landing), with the
 * titles the application really declares. `/staff` shares two of its strings with the portal,
 * because the localization is scoped by which shell attaches it and never by the string itself.
 */
const OUT_OF_SCOPE_ROUTES: Routes = [
  { path: "login", title: "Iniciar sesión | The Real Maids", component: TitleProbePage },
  { path: "staff", title: "Mis servicios | The Real Maids", component: TitleProbePage },
  {
    path: "",
    pathMatch: "full",
    title: "The Real Maids | House cleaning in Tampa Bay",
    component: TitleProbePage
  }
]

const identity = (language: "es" | "en", role = "ADMINISTRADOR") =>
  AuthSession.create("Shell Identity", "shell@example.test", role, null, 1, 1, language)

/** The members `AdminShell` requires; a partial double would hide a real dependency. */
function adminAuth(language: "es" | "en") {
  return {
    session: signal(identity(language)),
    languageUpdating: signal(false),
    updateLanguage: vi.fn(() => of(undefined)),
    logout: vi.fn()
  }
}

function portalAuth(language: "es" | "en") {
  return { session: signal(identity(language, "CLIENTE")), logout: vi.fn() }
}

async function open(routes: Routes, auth: unknown, url: string): Promise<RouterTestingHarness> {
  TestBed.configureTestingModule({
    providers: [provideRouter(routes), { provide: AuthStore, useValue: auth }]
  })
  const harness = await RouterTestingHarness.create(url)
  await harness.fixture.whenStable()
  return harness
}

/**
 * T9/S1–S2 — the shape of a document entry (`/admin` typed in the address bar, or a reload of it).
 *
 * The REAL root component owns the outlet, so it keeps the private loading boundary until the
 * router has completed the initial navigation AND the first browser render happened; the shell is
 * therefore constructed after that navigation's `NavigationEnd` and after the framework wrote the
 * route title. Nothing here stubs the outlet, the navigation timing or the title strategy.
 */
async function openDocumentEntry(
  routes: Routes,
  auth: unknown,
  url: string,
  shell = "app-admin-shell"
): Promise<ComponentFixture<App>> {
  TestBed.configureTestingModule({
    imports: [App],
    providers: [
      provideRouter(routes),
      { provide: AuthStore, useValue: auth },
      { provide: ENTRY_PATH, useValue: url }
    ]
  })
  const fixture = TestBed.createComponent(App)
  // The initial navigation finishes while the root still renders its neutral view.
  await TestBed.inject(Router).navigateByUrl(url)
  fixture.detectChanges()
  await fixture.whenStable()
  fixture.detectChanges()
  expect(fixture.nativeElement.querySelector(shell)).not.toBeNull()
  return fixture
}

/** The title of the document as the browser would announce it. */
const documentTitle = (): string => document.title

const USERS = { path: "", title: "Usuarios | The Real Maids", component: TitleProbePage }

/**
 * Every static `title` of a route set, resolving `loadChildren` exactly like the router does. It is
 * the drift guard of the catalog: the mapping is keyed by the Spanish title string, so a route
 * renamed or added without updating the catalog must fail this contract.
 */
async function collectTitles(routes: readonly Route[], titles: string[] = []): Promise<string[]> {
  for (const route of routes) {
    if (route.title !== undefined) {
      // A function title cannot be a lookup key, so the contract only accepts static strings.
      if (typeof route.title !== "string") throw new Error("Non-static route title in the tree")
      titles.push(route.title)
    }
    if (route.children) await collectTitles(route.children, titles)
    if (typeof route.loadChildren === "function") {
      const loaded = await (route.loadChildren as () => Promise<Route[]>)()
      await collectTitles(loaded, titles)
    }
  }
  return titles
}

const unique = (values: readonly string[]): string[] => [...new Set(values)]

describe("private route titles", () => {
  beforeEach(() => {
    document.title = "documento anterior"
  })
  afterEach(() => {
    TestBed.resetTestingModule()
    vi.restoreAllMocks()
  })

  it("applies the English title of the deepest completed private route", async () => {
    await open(
      privateRoutes("admin", [
        {
          path: "",
          title: "Operaciones | The Real Maids",
          component: TitleProbePage,
          children: [
            { path: "users", title: "Usuarios | The Real Maids", component: TitleProbePage }
          ]
        }
      ]),
      adminAuth("en"),
      "/admin/users"
    )
    // Deepest active child wins, exactly as the framework strategy resolves it.
    expect(documentTitle()).toBe("Users | The Real Maids")
  })

  it("keeps the exact Spanish route title for the source locale", async () => {
    await open(privateRoutes("admin", [USERS]), adminAuth("es"), "/admin")
    expect(documentTitle()).toBe("Usuarios | The Real Maids")
  })

  it("leaves an unmapped title exactly as its route declares it", async () => {
    await open(
      privateRoutes("admin", [
        { path: "", title: "Título no registrado | The Real Maids", component: TitleProbePage }
      ]),
      adminAuth("en"),
      "/admin"
    )
    expect(documentTitle()).toBe("Título no registrado | The Real Maids")
  })

  it("localizes the portal experience through its own shell", async () => {
    await open(
      privateRoutes("portal", [
        { path: "", title: "Mi perfil | The Real Maids", component: TitleProbePage }
      ]),
      portalAuth("en"),
      "/portal"
    )
    expect(documentTitle()).toBe("My profile | The Real Maids")
  })

  it("re-applies the title of the same navigation when the confirmed locale changes", async () => {
    const auth = adminAuth("en")
    const harness = await open(privateRoutes("admin", [USERS]), auth, "/admin")
    expect(documentTitle()).toBe("Users | The Real Maids")

    // A confirmed session language change, with no navigation at all.
    auth.session.set(identity("es"))
    harness.detectChanges()
    await harness.fixture.whenStable()
    expect(documentTitle()).toBe("Usuarios | The Real Maids")

    auth.session.set(identity("en"))
    harness.detectChanges()
    await harness.fixture.whenStable()
    expect(documentTitle()).toBe("Users | The Real Maids")
  })

  it("keeps localizing a private URL that carries a query string", async () => {
    await open(
      privateRoutes("admin", [
        { path: "users", title: "Usuarios | The Real Maids", component: TitleProbePage }
      ]),
      adminAuth("en"),
      "/admin/users?offset=20&limit=10"
    )
    // Filtering/paging state lives in a few private URLs, so the scope fence reads the path only.
    expect(documentTitle()).toBe("Users | The Real Maids")
  })

  it("localizes a document entry whose navigation completed before the shell attached", async () => {
    await openDocumentEntry(
      [...privateRoutes("admin", [USERS]), ...OUT_OF_SCOPE_ROUTES],
      adminAuth("en"),
      "/admin"
    )
    // The shell never saw a NavigationEnd: the private outlet is mounted by the root after the
    // initial navigation finished. The title of that completed navigation is still localized.
    expect(documentTitle()).toBe("Users | The Real Maids")
  })

  it("localizes a document entry when the confirmed locale changes after the shell attached", async () => {
    const auth = adminAuth("es")
    const fixture = await openDocumentEntry(
      [...privateRoutes("admin", [USERS]), ...OUT_OF_SCOPE_ROUTES],
      auth,
      "/admin"
    )
    expect(documentTitle()).toBe("Usuarios | The Real Maids")

    // The reported case: the chrome switches to English while the document title stays Spanish.
    auth.session.set(identity("en"))
    fixture.detectChanges()
    await fixture.whenStable()
    expect(documentTitle()).toBe("Users | The Real Maids")
  })

  it("localizes a deferred entry of the portal through its own shell", async () => {
    await openDocumentEntry(
      [
        ...privateRoutes("portal", [
          { path: "", title: "Mi perfil | The Real Maids", component: TitleProbePage }
        ]),
        ...OUT_OF_SCOPE_ROUTES
      ],
      portalAuth("en"),
      "/portal",
      "app-portal-shell"
    )
    expect(documentTitle()).toBe("My profile | The Real Maids")
  })

  it("writes nothing before the router completes a navigation", async () => {
    TestBed.configureTestingModule({
      providers: [
        // A router that has not navigated at all: no completed navigation to translate yet.
        provideRouter(privateRoutes("admin", [USERS]), withDisabledInitialNavigation()),
        { provide: AuthStore, useValue: adminAuth("en") }
      ]
    })
    const fixture = TestBed.createComponent(AdminShell)
    fixture.detectChanges()
    await fixture.whenStable()
    // The authored document title survives; the helper waits instead of guessing the target route.
    expect(documentTitle()).toBe("documento anterior")

    await TestBed.inject(Router).navigateByUrl("/admin")
    fixture.detectChanges()
    await fixture.whenStable()
    expect(documentTitle()).toBe("Users | The Real Maids")
  })

  it("follows a later navigation inside the same experience", async () => {
    const harness = await open(
      privateRoutes("admin", [
        USERS,
        { path: "customers", title: "Clientes | The Real Maids", component: TitleProbePage }
      ]),
      adminAuth("en"),
      "/admin"
    )
    expect(documentTitle()).toBe("Users | The Real Maids")

    await harness.navigateByUrl("/admin/customers")
    await harness.fixture.whenStable()
    expect(documentTitle()).toBe("Clients | The Real Maids")
  })

  it.each([
    ["/login", "Iniciar sesión | The Real Maids"],
    ["/staff", "Mis servicios | The Real Maids"],
    ["/", "The Real Maids | House cleaning in Tampa Bay"]
  ])("writes nothing after leaving to %s", async (destination, expected) => {
    const harness = await open(
      [...privateRoutes("admin", [USERS]), ...OUT_OF_SCOPE_ROUTES],
      adminAuth("en"),
      "/admin"
    )
    expect(documentTitle()).toBe("Users | The Real Maids")

    await harness.navigateByUrl(destination)
    await harness.fixture.whenStable()
    // The router announced the destination truthfully; the destroyed shell added nothing.
    expect(documentTitle()).toBe(expected)
  })

  it("does not claim another experience's title while its own shell is still mounted", async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(OUT_OF_SCOPE_ROUTES),
        { provide: AuthStore, useValue: adminAuth("en") }
      ]
    })
    const fixture = TestBed.createComponent(AdminShell)
    fixture.detectChanges()
    await fixture.whenStable()

    await TestBed.inject(Router).navigateByUrl("/staff")
    fixture.detectChanges()
    await fixture.whenStable()
    // `/staff` shares "Mis servicios | The Real Maids" with the portal, so this is exactly a string
    // the catalog would translate: the scope fence is what keeps the staff document Spanish.
    expect(documentTitle()).toBe("Mis servicios | The Real Maids")
  })

  it("maps every current private static route title, and only those", async () => {
    const privateTitles = unique(await collectTitles([...ADMIN_ROUTES, ...PORTAL_ROUTES]))
    expect(privateTitles.length).toBeGreaterThan(0)

    // Drift, both directions: a renamed or added private title must be registered, and a registered
    // title must still belong to a real private route.
    expect(privateTitles.filter(value => PRIVATE_ROUTE_TITLES[value] === undefined)).toEqual([])
    expect(
      Object.keys(PRIVATE_ROUTE_TITLES).filter(value => !privateTitles.includes(value))
    ).toEqual([])

    for (const value of privateTitles) {
      // The exact Spanish fallback is preserved and the brand suffix survives the translation.
      expect(privateRouteTitle("es", value)).toBe(value)
      expect(privateRouteTitle("en", value).endsWith(" | The Real Maids")).toBe(true)
    }
    // A brand-only title is registered too, so the mapping stays exhaustive instead of partial.
    expect(privateRouteTitle("en", "QuickBooks | The Real Maids")).toBe(
      "QuickBooks | The Real Maids"
    )
  })

  it("never registers a title of an experience the localization does not reach", async () => {
    const privateTitles = unique(await collectTitles([...ADMIN_ROUTES, ...PORTAL_ROUTES]))
    const applicationTitles = unique(await collectTitles(APP_ROUTES))
    const outside = applicationTitles.filter(value => !privateTitles.includes(value))

    // Sanity: the walk really saw the titles of the unlocalized experiences.
    expect(outside).toContain("Iniciar sesión | The Real Maids")
    expect(outside).toContain("The Real Maids | House cleaning in Tampa Bay")
    expect(outside).toContain("Mis ausencias | The Real Maids")
    // Login, `/staff` and the public pages can never be renamed by this catalog.
    expect(Object.keys(PRIVATE_ROUTE_TITLES).filter(value => outside.includes(value))).toEqual([])
  })
})
