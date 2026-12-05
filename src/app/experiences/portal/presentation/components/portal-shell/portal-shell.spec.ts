import { Component, inject, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter, Router } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { portalGuard } from "@/app/features/auth/presentation/guards/auth.guard"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { PORTAL_ROUTES } from "../../../portal.routes"
import { PortalShell } from "./portal-shell"

/** Probe child: it proves the routed consumers inherit the shell's scope, not a second copy. */
@Component({
  selector: "app-locale-probe",
  template: `<span data-locale>{{ i18n.language() }}</span>`
})
class LocaleProbe {
  readonly i18n = inject(LocaleScope)
}

/**
 * T1/S1 — the portal shell is the second private locale boundary. Its own copy follows the verified
 * session language; the portal section labels keep the Spanish source until their slice (T4), and
 * the shell never claims an administrative affordance.
 */
describe("PortalShell", () => {
  const customer = (language: "es" | "en" | null) => {
    const session = signal<AuthSession | null>(
      AuthSession.create("Cliente Portal", "cliente@example.test", "CLIENTE", null, 9, 4, language)
    )
    return { session, logout: vi.fn(() => session.set(null)) }
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] })
  })
  afterEach(() => vi.unstubAllGlobals())

  function setup(auth: { session: ReturnType<typeof customer>["session"]; logout: () => void }) {
    TestBed.configureTestingModule({ providers: [{ provide: AuthStore, useValue: auth }] })
    const fixture = TestBed.createComponent(PortalShell)
    fixture.detectChanges()
    return { fixture, element: fixture.nativeElement as HTMLElement }
  }

  const nav = (element: HTMLElement) => element.querySelector("header nav")
  const button = (element: HTMLElement, text: string) =>
    Array.from(element.querySelectorAll<HTMLButtonElement>("header button")).find(item =>
      item.textContent?.includes(text)
    )

  it("renders the Spanish source chrome and annotates its own locale", () => {
    const { element } = setup(customer("es"))
    expect(element.getAttribute("lang")).toBe("es")
    expect(element.querySelector(".brand-accent")?.textContent?.trim()).toBe("PORTAL DEL CLIENTE")
    expect(element.textContent).toContain("Tus servicios, en un solo lugar")
    expect(button(element, "Salir")).not.toBeUndefined()
    expect(nav(element)?.getAttribute("aria-label")).toBe("Navegación del portal")
    // The existing destinations are untouched by the locale boundary.
    const links = Array.from(nav(element)!.querySelectorAll("a")).map(link =>
      link.getAttribute("href")
    )
    expect(links).toEqual([
      "/portal/agenda",
      "/portal/requests",
      "/portal/services",
      "/portal/support",
      "/portal/profile"
    ])
    expect(element.querySelectorAll('a[href^="/admin"]')).toHaveLength(0)
  })

  it("treats a session without a supplied language as Spanish", () => {
    const { element } = setup(customer(null))
    expect(element.getAttribute("lang")).toBe("es")
    expect(element.querySelector(".brand-accent")?.textContent?.trim()).toBe("PORTAL DEL CLIENTE")
    expect(button(element, "Sign out")).toBeUndefined()
  })

  it("renders English chrome for a verified English session and follows a later change", async () => {
    const auth = customer("en")
    const { fixture, element } = setup(auth)
    const brand = element.querySelector(".brand-mark")
    const navigation = nav(element)
    expect(element.getAttribute("lang")).toBe("en")
    expect(element.querySelector(".brand-accent")?.textContent?.trim()).toBe("CUSTOMER PORTAL")
    expect(element.textContent).toContain("Your services, all in one place")
    expect(button(element, "Sign out")).not.toBeUndefined()
    expect(navigation?.getAttribute("aria-label")).toBe("Portal navigation")
    expect(element.textContent).not.toContain("Tus servicios, en un solo lugar")
    // Supplied identity is backend content and is never translated.
    expect(element.querySelector(".session-controls")?.textContent).toContain("Cliente Portal")

    // Same shell, same nodes: only the copy depends on the loaded session language.
    auth.session.set(
      AuthSession.create("Cliente Portal", "cliente@example.test", "CLIENTE", null, 9, 4, "es")
    )
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(element.getAttribute("lang")).toBe("es")
    expect(element.textContent).toContain("Tus servicios, en un solo lugar")
    expect(button(element, "Salir")).not.toBeUndefined()
    expect(element.querySelector(".brand-mark")).toBe(brand)
    expect(nav(element)).toBe(navigation)
  })

  it("localizes every section label in the English session and keeps the destinations", () => {
    const { element } = setup(customer("en"))
    const links = Array.from(nav(element)!.querySelectorAll("a"))
    // T4/S1: the navigation is application-owned copy, so it follows the session language.
    expect(links.map(link => link.textContent?.trim())).toEqual([
      "My schedule",
      "My requests",
      "My services",
      "Support",
      "My profile"
    ])
    // The destinations, order and active marking are untouched by the translation.
    expect(links.map(link => link.getAttribute("href"))).toEqual([
      "/portal/agenda",
      "/portal/requests",
      "/portal/services",
      "/portal/support",
      "/portal/profile"
    ])
    expect(nav(element)?.getAttribute("aria-label")).toBe("Portal navigation")
    expect(links.every(link => link.querySelector("ng-icon") !== null)).toBe(true)
  })

  it("keeps the Spanish section labels for the source locale", () => {
    const { element } = setup(customer("es"))
    const links = Array.from(nav(element)!.querySelectorAll("a"))
    expect(links.map(link => link.textContent?.trim())).toEqual([
      "Mi agenda",
      "Mis solicitudes",
      "Mis servicios",
      "Soporte",
      "Mi perfil"
    ])
  })

  it("logs the customer out from either locale", async () => {
    const auth = customer("en")
    const { fixture, element } = setup(auth)
    const navigate = vi.spyOn(TestBed.inject(Router), "navigateByUrl").mockResolvedValue(true)
    button(element, "Sign out")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    expect(auth.logout).toHaveBeenCalledOnce()
    expect(navigate).toHaveBeenCalledWith("/login")
  })

  it("scopes the locale on the shell and hands it to the routed children", async () => {
    const auth = customer("en")
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: "portal",
            loadComponent: () => PortalShell,
            children: [{ path: "probe", component: LocaleProbe }]
          }
        ]),
        { provide: AuthStore, useValue: auth }
      ]
    })
    const harness = await RouterTestingHarness.create("/portal/probe")
    await harness.fixture.whenStable()
    harness.detectChanges()
    const element = harness.routeNativeElement!
    expect(element.tagName.toLowerCase()).toBe("app-portal-shell")
    expect(element.getAttribute("lang")).toBe("en")
    // The child below the outlet resolves the shell's instance, so a later page needs no scope of
    // its own and cannot disagree with the chrome above it.
    expect(element.querySelector("app-locale-probe [data-locale]")?.textContent).toBe("en")
    // The composition invariants are preserved: no route-level provider, the same guard.
    expect(PORTAL_ROUTES[0].providers).toBeUndefined()
    expect(PORTAL_ROUTES[0].canActivate).toEqual([portalGuard])
    // The root default stays Spanish and is a different instance from the shell's.
    expect(TestBed.inject(LocaleScope).language()).toBe("es")
  })
})
