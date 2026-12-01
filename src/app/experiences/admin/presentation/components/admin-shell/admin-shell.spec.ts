import { signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter, Router } from "@angular/router"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { authGuard } from "@/app/features/auth/presentation/guards/auth.guard"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { Lang } from "@/app/features/users/domain/entities/user.entity"
import { environment } from "@/environments/environment"
import { environment as production } from "@/environments/environment.production"
import { ADMIN_ROUTES } from "../../../admin.routes"
import { AdminShell } from "./admin-shell"

const identity = { name: "Actual Identity", email: "identity@example.test" }

describe("AdminShell", () => {
  const originalScrollIntoView = HTMLElement.prototype.scrollIntoView
  const mediaQuery = (matches: boolean) => ({
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  })
  beforeEach(() => {
    // jsdom cannot measure layout; ResizeObserver is a browser-only test shim.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    )
    HTMLElement.prototype.scrollIntoView = vi.fn()
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => mediaQuery(false))
    )
    TestBed.configureTestingModule({
      imports: [AdminShell],
      providers: [
        provideRouter([]),
        {
          provide: AuthStore,
          useValue: { session: signal(identity), logout: vi.fn() }
        }
      ]
    })
  })
  afterEach(() => {
    HTMLElement.prototype.scrollIntoView = originalScrollIntoView
    vi.unstubAllGlobals()
  })

  async function setup() {
    const fixture = TestBed.createComponent(AdminShell)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    return {
      fixture,
      shell: fixture.componentInstance,
      element: fixture.nativeElement as HTMLElement
    }
  }

  it("uses enum-backed Spanish default and permits only visual Spanish/English changes", async () => {
    const { fixture, shell, element } = await setup()
    expect(shell.language()).toBe(Lang.ES)
    expect(element.querySelector("hlm-select-value")?.textContent).toBe("Español")
    const trigger = element.querySelector<HTMLButtonElement>("#admin-language")!
    expect(trigger.tagName).toBe("BUTTON")
    trigger.click()
    fixture.detectChanges()
    await fixture.whenStable()
    const options = Array.from(document.querySelectorAll<HTMLElement>("hlm-select-item"))
    expect(options.map(option => option.textContent?.trim())).toEqual(["Español", "Inglés"])
    options[1].click()
    fixture.detectChanges()
    await fixture.whenStable()
    expect(shell.language()).toBe(Lang.EN)
    expect(element.querySelector("hlm-select-value")?.textContent).toBe("Inglés")
    shell.setLanguage("fr")
    expect(shell.language()).toBe(Lang.EN)
    shell.setLanguage(Lang.ES)
    expect(shell.language()).toBe(Lang.ES)
    expect(TestBed.inject(AuthStore).session()).toBe(identity)
    expect(TestBed.inject(AuthStore).logout).not.toHaveBeenCalled()
  })

  it("shows public labels and retains session identity and logout", async () => {
    const { shell, element } = await setup()
    expect(environment.label).toBe("Desarrollo")
    expect(production.label).toBe("Producción")
    expect(element.textContent).toContain(`Entorno: ${environment.label}`)
    expect(element.textContent).toContain(identity.email)
    const navigate = vi.spyOn(TestBed.inject(Router), "navigateByUrl").mockResolvedValue(true)
    const button = Array.from(element.querySelectorAll<HTMLButtonElement>("button")).find(item =>
      item.textContent?.includes("Salir")
    )!
    button.click()
    expect(TestBed.inject(AuthStore).logout).toHaveBeenCalledOnce()
    expect(navigate).toHaveBeenCalledWith("/login")
    expect(shell.sessionInitials()).toBe("AI")
  })

  it("uses email when the backend supplies no name without displaying the removed demo notice", async () => {
    TestBed.overrideProvider(AuthStore, {
      useValue: { session: signal({ name: null, email: "fake@example.test" }), logout: vi.fn() }
    })
    const { shell, element } = await setup()
    expect(shell.sessionInitials()).toBe("F")
    expect(element.querySelector(".session-controls .font-semibold")?.textContent).toBe(
      "fake@example.test"
    )
    expect(element.textContent).not.toContain(
      "Los datos y acciones de IAM siguen siendo de demostración"
    )
  })

  it("keeps the sole accessible desktop toggle in the upper status strip", async () => {
    const { fixture, shell, element } = await setup()
    const triggers = element.querySelectorAll<HTMLButtonElement>("button[hlmSidebarTrigger]")
    expect(triggers).toHaveLength(1)
    const trigger = triggers[0]
    expect(trigger.closest(".status-header")).not.toBeNull()
    expect(element.querySelector("header button[hlmSidebarTrigger]")).toBeNull()
    expect(trigger.querySelector(".sr-only")?.textContent).toBe("Alternar navegación")
    expect(trigger.getAttribute("aria-expanded")).toBe("true")
    trigger.click()
    fixture.detectChanges()
    await fixture.whenStable()
    expect(shell.sidebar.open()).toBe(false)
    expect(trigger.getAttribute("aria-expanded")).toBe("false")
    trigger.click()
    fixture.detectChanges()
    await fixture.whenStable()
    expect(shell.sidebar.open()).toBe(true)
    expect(trigger.getAttribute("aria-expanded")).toBe("true")
  })

  it("presents the static system copy as a Helm badge with a decorative dot", async () => {
    const { element } = await setup()
    const badge = element.querySelector('.status-header [hlmBadge][data-slot="badge"]')!
    expect(badge).not.toBeNull()
    expect(badge.textContent?.trim()).toBe("Sistema seguro y activo")
    expect(badge.querySelector('.status-dot[aria-hidden="true"]')).not.toBeNull()
    expect(badge.hasAttribute("role")).toBe(false)
    expect(badge.hasAttribute("aria-live")).toBe(false)
  })

  it("routes the accessible mobile toggle and IAM dismissal through the generated service", async () => {
    // Simulate the browser breakpoint response, not a rendered viewport.
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => mediaQuery(true))
    )
    const { fixture, shell, element } = await setup()
    expect(shell.sidebar.isMobile()).toBe(true)
    const trigger = element.querySelector<HTMLButtonElement>("button[hlmSidebarTrigger]")!
    expect(trigger.textContent).toContain("Alternar navegación")
    expect(trigger.closest(".status-header")).not.toBeNull()
    expect(trigger.getAttribute("aria-expanded")).toBe("false")
    trigger.click()
    fixture.detectChanges()
    await fixture.whenStable()
    expect(shell.sidebar.openMobile()).toBe(true)
    expect(trigger.getAttribute("aria-expanded")).toBe("true")
    const nav = document.querySelector('nav[aria-label="Navegación administrativa"]')!
    expect(nav).not.toBeNull()
    expect(document.querySelector("[hlmSheetTitle]")?.textContent).toContain(
      "Navegación administrativa"
    )
    const link = nav.querySelector<HTMLAnchorElement>('a[href="/admin/users"]')!
    // Keep this service test independent of route loading, covered by the route harness.
    vi.spyOn(TestBed.inject(Router), "navigateByUrl").mockResolvedValue(true)
    link.click()
    expect(shell.sidebar.openMobile()).toBe(false)
  })

  it("keeps the Spanish source chrome and annotates the shell when no language is supplied", async () => {
    const { element } = await setup()
    // The mock session has no `idioma`: an unverified language is Spanish, never English.
    expect(element.getAttribute("lang")).toBe("es")
    expect(element.textContent).toContain("Sistema seguro y activo")
    expect(element.textContent).toContain(`Entorno: ${environment.label}`)
    expect(element.textContent).toContain("Seguridad, Control de Acceso y Auditoría")
    expect(element.querySelector(".sr-only")?.textContent).toBe("Alternar navegación")
    expect(element.textContent).not.toContain("System secure and active")
  })

  it("renders the English chrome of a verified English session and follows a later change", async () => {
    const session = signal<AuthSession | null>(
      AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "en")
    )
    TestBed.overrideProvider(AuthStore, { useValue: { session, logout: vi.fn() } })
    const { fixture, element } = await setup()
    const signOut = () =>
      Array.from(element.querySelectorAll<HTMLButtonElement>("button")).find(item =>
        item.textContent?.includes("Sign out")
      )
    expect(element.getAttribute("lang")).toBe("en")
    expect(element.textContent).toContain("System secure and active")
    expect(element.textContent).toContain(`Environment: ${environment.label}`)
    expect(element.textContent).toContain("Security, Access Control and Audit")
    expect(element.querySelector(".sr-only")?.textContent).toBe("Toggle navigation")
    expect(signOut(), "Missing the English sign-out action").not.toBeUndefined()
    expect(element.textContent).not.toContain("Sistema seguro y activo")
    // The session identity is backend content: it is never translated.
    expect(element.querySelector(".session-controls")?.textContent).toContain("Ana")

    // Same component and same nodes: the copy changes with the session, not with a remount.
    const brand = element.querySelector(".brand-mark")
    session.set(AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "es"))
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(element.getAttribute("lang")).toBe("es")
    expect(element.textContent).toContain("Sistema seguro y activo")
    expect(signOut()).toBeUndefined()
    expect(element.querySelector(".brand-mark")).toBe(brand)

    // A session that disappears mid-visit returns to the Spanish source as well.
    session.set(null)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(element.getAttribute("lang")).toBe("es")
    expect(element.textContent).toContain("Alternar navegación")
  })

  it("keeps the visual language selector from changing the rendered locale", async () => {
    const { fixture, shell, element } = await setup()
    // T1 deliberately leaves the selector visual-only: T3 links it to the real session preference.
    shell.setLanguage(Lang.EN)
    fixture.detectChanges()
    expect(element.getAttribute("lang")).toBe("es")
    expect(element.textContent).toContain("Sistema seguro y activo")
    expect(element.textContent).not.toContain("System secure and active")
    shell.setLanguage(Lang.ES)
    expect(shell.language()).toBe(Lang.ES)
  })

  it("scopes the locale on the shell, leaving the route group and the guard untouched", async () => {
    const session = signal<AuthSession | null>(
      AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "en")
    )
    TestBed.overrideProvider(AuthStore, { useValue: { session, logout: vi.fn() } })
    const route = ADMIN_ROUTES[0]
    // The composed route table stays provider-free and the guard is still its only decision.
    expect(route.providers).toBeUndefined()
    expect(route.canActivate).toEqual([authGuard])
    const root = TestBed.inject(LocaleScope)
    const { fixture } = await setup()
    const scoped = fixture.debugElement.injector.get(LocaleScope)
    expect(scoped).not.toBe(root)
    expect(scoped.language()).toBe("en")
    expect(scoped.t("shell.signOut")).toBe("Sign out")
    // The root instance is the Spanish default and never follows a private session.
    expect(root.language()).toBe("es")
    session.set(null)
    expect(scoped.language()).toBe("es")
  })
})
