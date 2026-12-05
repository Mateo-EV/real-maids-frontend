import { provideRouter, Router, Routes } from "@angular/router"
import { RenderMode } from "@angular/ssr"
import { TestBed } from "@angular/core/testing"
import { RouterTestingHarness } from "@angular/router/testing"
import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it } from "vitest"
import { routes } from "./app.routes"
import { serverRoutes } from "./app.routes.server"
import {
  isPublicSitePath,
  PUBLIC_QUOTE_THANKS_PATH,
  PUBLIC_SITE_PATHS
} from "./features/landing/presentation/routing/public-site"
import { AUTH_ROUTES } from "./features/auth/auth.routes"
import { ADMIN_ROUTES } from "./experiences/admin/admin.routes"
import { PORTAL_ROUTES } from "./experiences/portal/portal.routes"
import { STAFF_ROUTES } from "./experiences/staff/staff.routes"
import { authGuard, guestGuard } from "./features/auth/presentation/guards/auth.guard"
import { LoginPage } from "./features/auth/presentation/pages/login-page/login-page"
import { AdminShell } from "./experiences/admin/presentation/components/admin-shell/admin-shell"
import { LandingPage } from "./features/landing/presentation/pages/landing-page/landing-page"
import { LandingQuotePage } from "./features/landing/presentation/pages/landing-quote-page/landing-quote-page"
import { LandingQuoteThanksPage } from "./features/landing/presentation/pages/landing-quote-thanks-page/landing-quote-thanks-page"
import { LandingWorkPage } from "./features/landing/presentation/pages/landing-work-page/landing-work-page"
import { LandingFaqPage } from "./features/landing/presentation/pages/landing-faq-page/landing-faq-page"
import { LandingReviewsPage } from "./features/landing/presentation/pages/landing-reviews-page/landing-reviews-page"

const loadRouteSets = async (): Promise<Routes[]> =>
  Promise.all(
    routes
      .filter(route => route.loadChildren)
      .map(route => route.loadChildren!() as Promise<Routes>)
  )

describe("Application route composition", () => {
  it("serves the public landing at the site root and keeps the wildcard login redirect", async () => {
    const root = routes[0]

    expect(root.path).toBe("")
    expect(root.pathMatch).toBe("full")
    expect(root.redirectTo).toBeUndefined()
    expect(root.title).toBe("The Real Maids | House cleaning in Tampa Bay")
    expect(await root.loadComponent!()).toBe(LandingPage)
    // The root is public marketing, so it carries no audience guard.
    expect(root.canActivate).toBeUndefined()
    expect(routes.at(-1)).toEqual({ path: "**", redirectTo: "login" })
  })

  it("keeps the remaining public landing pages at root paths without a guard", async () => {
    const publicPage = (path: string) => routes.find(route => route.path === path)!

    expect(await publicPage("quote").loadComponent!()).toBe(LandingQuotePage)
    // T5/S3: the confirmation page is its own public leaf, not a child of the quote form.
    expect(await publicPage(PUBLIC_QUOTE_THANKS_PATH).loadComponent!()).toBe(LandingQuoteThanksPage)
    expect(await publicPage("work-with-us").loadComponent!()).toBe(LandingWorkPage)
    expect(await publicPage("faq").loadComponent!()).toBe(LandingFaqPage)
    expect(await publicPage("reviews").loadComponent!()).toBe(LandingReviewsPage)

    for (const path of ["", "quote", PUBLIC_QUOTE_THANKS_PATH, "work-with-us", "faq", "reviews"]) {
      expect(publicPage(path).canActivate).toBeUndefined()
      expect(publicPage(path).canMatch).toBeUndefined()
    }
  })

  it("redirects the former /landing URLs to the root paths", () => {
    const legacyRedirects = routes.filter(route => route.path?.startsWith("landing"))

    // Absolute targets: a relative one resolves against the route's own `landing/` prefix and sends
    // `/landing/quote` back to itself.
    expect(legacyRedirects.map(route => [route.path, route.redirectTo])).toEqual([
      ["landing", "/"],
      ["landing/quote", "/quote"],
      ["landing/work-with-us", "/work-with-us"],
      ["landing/faq", "/faq"],
      ["landing/reviews", "/reviews"]
    ])
  })

  it("keeps login as the only auth-owned route", () => {
    expect(AUTH_ROUTES.map(route => route.path)).toEqual(["login"])
  })

  it("composes separate lazy auth, admin, portal and staff route sets without local providers", async () => {
    const lazyRoutes = routes.filter(route => route.loadChildren)
    const routeSets = await loadRouteSets()

    expect(lazyRoutes.map(route => route.path)).toEqual(["", "", "", ""])
    expect(lazyRoutes.every(route => route.providers === undefined)).toBe(true)
    expect(routeSets[0]).toBe(AUTH_ROUTES)
    expect(routeSets[1]).toBe(ADMIN_ROUTES)
    expect(routeSets[2]).toBe(PORTAL_ROUTES)
    // WP11 T2/S3: the field staff experience is a fourth, independently loaded family.
    expect(routeSets[3]).toBe(STAFF_ROUTES)
    expect(routeSets.map(set => set.map(route => route.path))).toEqual([
      ["login"],
      ["admin"],
      ["portal"],
      ["staff"]
    ])
  })

  it("preserves page lazy loading, titles and guards", async () => {
    const composed = (await loadRouteSets()).flat()
    const login = composed.find(route => route.path === "login")!
    const admin = composed.find(route => route.path === "admin")!

    expect(login.title).toBe("Iniciar sesión | The Real Maids")
    expect(login.canActivate).toEqual([guestGuard])
    expect(await login.loadComponent!()).toBe(LoginPage)
    // P02/W4: the empty admin path is the dashboard entry, no longer a users redirect.
    expect(admin.children?.[0].path).toBe("")
    expect(admin.children?.[0].pathMatch).toBe("full")
    expect(admin.children?.[0].redirectTo).toBeUndefined()
    expect(admin.children?.[0].loadChildren).toBeTypeOf("function")
    expect(admin.children?.[1].path).toBe("users")
    expect(admin.canActivate).toEqual([authGuard])
    expect(await admin.loadComponent!()).toBe(AdminShell)
    expect(composed.every(route => route.providers === undefined)).toBe(true)
  })

  // WP11 T2/S3: the third protected experience is guarded by the same shared decision.
  it("protects the staff experience with the shared audience guard", async () => {
    const staff = (await loadRouteSets()).flat().find(route => route.path === "staff")!
    expect(staff.canActivate).toEqual([authGuard])
    expect(staff.loadComponent).toBeTypeOf("function")

    // T3/S3: the empty child is the experience home and resolves to the weekly agenda, which is what
    // makes «en primera vista» true. The assertion is about the declared destination, not an index.
    const home = staff.children?.find(route => route.path === "")
    expect(home).toMatchObject({ pathMatch: "full", redirectTo: "agenda" })
    expect(staff.children?.map(route => route.path)).toContain(home!.redirectTo)
    for (const child of staff.children ?? []) {
      if (child.redirectTo)
        expect(staff.children?.map(route => route.path)).toContain(child.redirectTo)
    }

    // The two implemented sections keep their own coverage, found by path instead of position.
    const services = staff.children?.find(route => route.path === "services")
    expect(services?.title).toBe("Mis servicios | The Real Maids")
    expect(services?.loadComponent).toBeTypeOf("function")
    expect(services?.canActivate).toBeUndefined()
    expect(services?.providers).toBeUndefined()
    expect(staff.children?.find(route => route.path === "services/:id")?.title).toBe(
      "Detalle del servicio | The Real Maids"
    )
    const agenda = staff.children?.find(route => route.path === "agenda")
    expect(agenda?.title).toBe("Mi agenda | The Real Maids")
    expect(agenda?.loadComponent).toBeTypeOf("function")
    expect(agenda?.canActivate).toBeUndefined()
    expect(agenda?.providers).toBeUndefined()
  })

  // T3/S3: the customer portal's own home moved to the agenda for the same reason.
  it("opens the customer portal on its weekly agenda", async () => {
    const portal = (await loadRouteSets()).flat().find(route => route.path === "portal")!
    expect(portal.canActivate).toEqual([authGuard])
    const home = portal.children?.find(route => route.path === "")
    expect(home).toMatchObject({ pathMatch: "full", redirectTo: "agenda" })
    expect(portal.children?.map(route => route.path)).toContain(home!.redirectTo)
    // Every other destination survives the redirect change.
    for (const path of ["requests", "requests/:id", "services", "services/:id", "profile"]) {
      expect(
        portal.children?.map(route => route.path),
        path
      ).toContain(path)
    }
  })
})

describe("Static rendering of the public site", () => {
  it("prerenders every public page plus login, and leaves the rest client-rendered", () => {
    const prerenderedPaths = serverRoutes
      .filter(route => route.renderMode === RenderMode.Prerender)
      .map(route => route.path)

    // S1: the build emits real HTML for the marketing pages, which is only true because the root
    // component renders the outlet for them (see `isPublicSitePath`).
    expect(prerenderedPaths).toEqual([...PUBLIC_SITE_PATHS, "login"])
    expect(serverRoutes.at(-1)).toEqual({ path: "**", renderMode: RenderMode.Client })
  })

  it.each(PUBLIC_SITE_PATHS.map(path => [path === "" ? "/" : `/${path}`, path]))(
    "pairs the prerendered %s with its unguarded public route",
    (url, path) => {
      const route = routes.find(candidate => candidate.path === path)!

      // The prerender is only useful when the same URL also renders the page without a session.
      expect(isPublicSitePath(url)).toBe(true)
      expect(route.loadComponent).toBeTypeOf("function")
      expect(route.canActivate).toBeUndefined()
      expect(route.canMatch).toBeUndefined()
      expect(route.loadChildren).toBeUndefined()
    }
  )

  it("does not prerender a private experience or the wildcard", () => {
    for (const path of ["login", "change-password", "admin", "portal", "staff", "**"]) {
      expect(isPublicSitePath(`/${path}`)).toBe(false)
    }
    expect(serverRoutes.filter(route => route.path === "**")).toHaveLength(1)
  })

  // T5/S3: a static host has to answer the confirmation deep link with its prerendered file, and
  // the catch-all must stay last so it only receives paths without a prerendered page.
  it("serves the prerendered confirmation page from the static host", () => {
    const config = JSON.parse(readFileSync("vercel.json", "utf8")) as {
      rewrites: { source: string; destination: string }[]
    }
    const thanks = config.rewrites.findIndex(
      rewrite => rewrite.source === `/${PUBLIC_QUOTE_THANKS_PATH}`
    )
    const fallback = config.rewrites.findIndex(rewrite => rewrite.source === "/(.*)")

    expect(thanks).toBeGreaterThanOrEqual(0)
    expect(config.rewrites[thanks].destination).toBe(`/${PUBLIC_QUOTE_THANKS_PATH}/index.html`)
    expect(thanks).toBeLessThan(fallback)
    // The existing public entries and the private client-shell fallback are preserved.
    expect(config.rewrites.map(rewrite => rewrite.source)).toContain("/quote")
    expect(config.rewrites[fallback].destination).toBe("/index.csr.html")
  })
})

describe("Public landing navigation through the composed routes", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] })
  })

  it.each([
    ["/", LandingPage],
    ["/quote", LandingQuotePage],
    ["/quote/thanks", LandingQuoteThanksPage],
    ["/work-with-us", LandingWorkPage],
    ["/faq", LandingFaqPage],
    ["/reviews", LandingReviewsPage]
  ])("renders %s for a visitor without a session", async (url, component) => {
    const harness = await RouterTestingHarness.create(url as string)
    await harness.fixture.whenStable()

    expect(TestBed.inject(Router).url).toBe(url)
    expect(harness.routeDebugElement!.componentInstance).toBeInstanceOf(component)
  })

  it.each([
    ["/landing", "/"],
    ["/landing/quote", "/quote"],
    ["/landing/work-with-us", "/work-with-us"],
    ["/landing/faq", "/faq"],
    ["/landing/reviews", "/reviews"]
  ])("resolves the former %s to the new public path %s", async (from, to) => {
    await RouterTestingHarness.create(from)

    expect(TestBed.inject(Router).url).toBe(to)
  })
})
