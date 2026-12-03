import { Component, signal } from "@angular/core"
import { ComponentFixture, TestBed } from "@angular/core/testing"
import { provideRouter, Router } from "@angular/router"
import { HlmSidebar, HlmSidebarService } from "@spartan-ng/helm/sidebar"
import { finalize, of, Subject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthError } from "@/app/features/auth/domain/errors/auth.error"
import { authGuard } from "@/app/features/auth/presentation/guards/auth.guard"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { Result } from "@/app/shared/utils/result"
import { environment } from "@/environments/environment"
import { environment as production } from "@/environments/environment.production"
import { ADMIN_ROUTES } from "../../../admin.routes"
import { AdminShell } from "./admin-shell"

const identity = { name: "Actual Identity", email: "identity@example.test" }

/**
 * A consumer of the shared sidebar that localizes nothing: `libs/ui` owns no app locale, so it is
 * the only way to observe the component's own defaults instead of the shell's translations.
 */
@Component({
  imports: [HlmSidebar],
  template: `<hlm-sidebar><p>Sidebar content</p></hlm-sidebar>`
})
class UnlocalizedSidebarHost {}

/**
 * The members `AdminShell` requires from the store. A double that omits one hides a real
 * dependency, so every shell test builds its store double here.
 */
function authDouble(session: () => unknown) {
  return {
    session,
    languageUpdating: signal(false),
    updateLanguage: vi.fn(() => of(Result.failure(new AuthError("UNEXPECTED")))),
    logout: vi.fn()
  }
}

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
          useValue: authDouble(signal(identity))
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

  // T3/S1,S3: the selector is the session preference, not a local visual switch.
  describe("session language selector", () => {
    type Write = Subject<Result<AuthSession, AuthError>>

    function languageAuth(initial: AuthSession | null) {
      const session = signal<AuthSession | null>(initial)
      const updating = signal(false)
      const writes: Write[] = []
      const updateLanguage = vi.fn(() => {
        const write = new Subject<Result<AuthSession, AuthError>>()
        writes.push(write)
        updating.set(true)
        return write.pipe(finalize(() => updating.set(false)))
      })
      TestBed.overrideProvider(AuthStore, {
        useValue: { session, languageUpdating: updating, updateLanguage, logout: vi.fn() }
      })
      return { session, updating, updateLanguage, writes }
    }

    const trigger = (element: HTMLElement) =>
      element.querySelector<HTMLButtonElement>("#admin-language")!

    /** The text the trigger claims: it must always be the applied session language. */
    const shownLanguage = (element: HTMLElement) =>
      element.querySelector("hlm-select-value")?.textContent?.trim()

    const groupLabel = (element: HTMLElement) =>
      element.querySelector('label[for="admin-language"]')?.textContent?.trim()

    async function openPanel(fixture: ComponentFixture<AdminShell>, element: HTMLElement) {
      trigger(element).click()
      fixture.detectChanges()
      await fixture.whenStable()
      return Array.from(document.querySelectorAll<HTMLElement>("hlm-select-item"))
    }

    const labels = (items: HTMLElement[]) => items.map(item => item.textContent?.trim())

    it("reads the verified session language at entry and follows a later confirmed change", async () => {
      const { session, updateLanguage } = languageAuth(
        AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "es")
      )
      const { fixture, element } = await setup()
      expect(shownLanguage(element)).toBe("Español")
      expect(groupLabel(element)).toBe("Idioma:")
      expect(element.getAttribute("lang")).toBe("es")
      expect(updateLanguage).not.toHaveBeenCalled()

      session.set(AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "en"))
      fixture.detectChanges()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(shownLanguage(element)).toBe("English")
      expect(groupLabel(element)).toBe("Language:")
      expect(element.getAttribute("lang")).toBe("en")
      expect(labels(await openPanel(fixture, element))).toEqual(["Spanish", "English"])

      session.set(AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "es"))
      fixture.detectChanges()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(shownLanguage(element)).toBe("Español")
      expect(updateLanguage).not.toHaveBeenCalled()
    })

    it("writes a different valid language once and switches only after the confirmed session", async () => {
      const spanish = AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "es")
      const english = AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "en")
      const { session, updating, updateLanguage, writes } = languageAuth(spanish)
      const { fixture, shell, element } = await setup()
      expect(shownLanguage(element)).toBe("Español")
      const items = await openPanel(fixture, element)
      expect(labels(items)).toEqual(["Español", "Inglés"])
      items[1].click()
      fixture.detectChanges()
      await fixture.whenStable()

      // One write, carrying only the documented wire value.
      expect(updateLanguage).toHaveBeenCalledTimes(1)
      expect(updateLanguage).toHaveBeenCalledWith({ language: "en" })
      // Nothing is optimistic: the control, the copy and the scope still hold the applied Spanish.
      expect(updating()).toBe(true)
      expect(shell.language()).toBe("es")
      expect(shownLanguage(element)).toBe("Español")
      expect(element.getAttribute("lang")).toBe("es")
      expect(element.textContent).toContain("Sistema seguro y activo")
      expect(element.textContent).not.toContain("System secure and active")
      // The pending gate refuses a duplicate submit instead of dispatching a second write.
      expect(trigger(element).disabled).toBe(true)
      shell.selectLanguage("en")
      expect(updateLanguage).toHaveBeenCalledTimes(1)

      // Only the confirmed session switches this shell and its navigation.
      session.set(english)
      writes[0].next(Result.success(english))
      writes[0].complete()
      fixture.detectChanges()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(updating()).toBe(false)
      expect(shell.language()).toBe("en")
      expect(shownLanguage(element)).toBe("English")
      expect(groupLabel(element)).toBe("Language:")
      expect(element.getAttribute("lang")).toBe("en")
      expect(element.textContent).toContain("System secure and active")
      expect(element.querySelector('[role="alert"]')).toBeNull()
      expect(trigger(element).disabled).toBe(false)
      expect(labels(await openPanel(fixture, element))).toEqual(["Spanish", "English"])
    })

    it.each([
      ["INVALID_RESPONSE" as const, "No se pudo actualizar el idioma"],
      ["CANCELLED" as const, "La sesión cambió"]
    ])(
      "keeps the applied language on %s and states it in the rendered locale",
      async (code, copy) => {
        const spanish = AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "es")
        const { updateLanguage, writes } = languageAuth(spanish)
        const { fixture, shell, element } = await setup()
        const items = await openPanel(fixture, element)
        items[1].click()
        fixture.detectChanges()
        await fixture.whenStable()
        writes[0].next(Result.failure(new AuthError(code)))
        writes[0].complete()
        fixture.detectChanges()
        await fixture.whenStable()
        fixture.detectChanges()

        // A refusal changes no language: the applied one stays and the shell keeps rendering it.
        expect(shell.language()).toBe("es")
        expect(shownLanguage(element)).toBe("Español")
        expect(element.getAttribute("lang")).toBe("es")
        expect(element.textContent).not.toContain("System secure and active")
        const alert = element.querySelector('[role="alert"]')
        expect(alert, "Missing the actionable failure message").not.toBeNull()
        expect(alert!.textContent).toContain(copy)
        // Project-owned copy only: no error code, no server data, no raw transport detail.
        expect(alert!.textContent).not.toContain(code)
        // No automatic retry: the message waits for an explicit new choice.
        expect(updateLanguage).toHaveBeenCalledTimes(1)
        expect(trigger(element).disabled).toBe(false)
      }
    )

    it("ignores the language already applied and any undocumented value", async () => {
      const english = AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "en")
      const { session, updateLanguage } = languageAuth(english)
      const { shell, element } = await setup()
      expect(shownLanguage(element)).toBe("English")
      shell.selectLanguage("en")
      shell.selectLanguage("fr")
      shell.selectLanguage(null)
      shell.selectLanguage(undefined)
      expect(updateLanguage).not.toHaveBeenCalled()
      expect(session()?.language).toBe("en")
      expect(shownLanguage(element)).toBe("English")
    })

    it("states a failure in the locale still applied and clears it on the next choice", async () => {
      const english = AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "en")
      const { updateLanguage, writes } = languageAuth(english)
      const { fixture, shell, element } = await setup()
      expect(element.querySelector('[role="alert"]')).toBeNull()
      const items = await openPanel(fixture, element)
      items[0].click()
      fixture.detectChanges()
      await fixture.whenStable()
      writes[0].next(Result.failure(new AuthError("UNEXPECTED")))
      writes[0].complete()
      fixture.detectChanges()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(shell.language()).toBe("en")
      expect(shownLanguage(element)).toBe("English")
      const alert = element.querySelector('[role="alert"]')!
      expect(alert.textContent).toContain("The language could not be updated")
      expect(alert.textContent).not.toContain("No se pudo actualizar")

      // A new explicit choice clears the previous message before it is answered.
      const again = await openPanel(fixture, element)
      again[0].click()
      fixture.detectChanges()
      await fixture.whenStable()
      expect(element.querySelector('[role="alert"]')).toBeNull()
      expect(updateLanguage).toHaveBeenCalledTimes(2)
      expect(updateLanguage).toHaveBeenLastCalledWith({ language: "es" })
    })

    it("stops observing the write when the shell is destroyed", async () => {
      const { session, writes } = languageAuth(
        AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "es")
      )
      const { fixture, shell, element } = await setup()
      const items = await openPanel(fixture, element)
      items[1].click()
      fixture.detectChanges()
      await fixture.whenStable()
      fixture.destroy()
      // The subscription died with the shell: a late refusal neither throws nor is published.
      expect(() => {
        writes[0].next(Result.failure(new AuthError("INVALID_RESPONSE")))
        writes[0].complete()
      }).not.toThrow()
      expect(shell.languageError()).toBeNull()
      expect(session()?.language).toBe("es")
    })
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
      useValue: authDouble(signal({ name: null, email: "fake@example.test" }))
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

  it("translates the mobile overlay chrome with the rest of the session", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => mediaQuery(true))
    )
    const session = signal<AuthSession | null>(
      AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "en")
    )
    TestBed.overrideProvider(AuthStore, { useValue: authDouble(session) })
    const { fixture, element } = await setup()
    element.querySelector<HTMLButtonElement>("button[hlmSidebarTrigger]")!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    // The accessible name and description of the open overlay are chrome: neither stays Spanish.
    const title = () => document.querySelector("[hlmSheetTitle]")?.textContent?.trim()
    const description = () => document.querySelector("[hlmSheetDescription]")?.textContent?.trim()
    expect(title()).toBe("Admin navigation")
    expect(description()).toBe("Select a module.")
    // The source locale keeps the text every existing consumer already rendered.
    session.set(AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "es"))
    fixture.detectChanges()
    await fixture.whenStable()
    expect(title()).toBe("Navegación administrativa")
    expect(description()).toBe("Selecciona un módulo.")
  })

  // T9/S1: the description follows the same contract as the title, so a consumer outside `/admin`
  // (there is no app locale inside `libs/ui`) keeps rendering exactly what it rendered before.
  it("keeps the previous mobile overlay text for a consumer that localizes nothing", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => mediaQuery(true))
    )
    TestBed.resetTestingModule()
    TestBed.configureTestingModule({
      imports: [UnlocalizedSidebarHost],
      providers: [HlmSidebarService]
    })
    const fixture = TestBed.createComponent(UnlocalizedSidebarHost)
    fixture.detectChanges()
    await fixture.whenStable()
    TestBed.inject(HlmSidebarService).setOpenMobile(true)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(document.querySelector("[hlmSheetTitle]")?.textContent?.trim()).toBe(
      "Navegación administrativa"
    )
    expect(document.querySelector("[hlmSheetDescription]")?.textContent?.trim()).toBe(
      "Selecciona un módulo."
    )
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
    TestBed.overrideProvider(AuthStore, { useValue: authDouble(session) })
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

  it("keeps an unverified session on Spanish and publishes no language write", async () => {
    const { element } = await setup()
    // A session without `idioma` is not an English session and must not be read as one.
    expect(element.getAttribute("lang")).toBe("es")
    expect(element.querySelector("hlm-select-value")?.textContent?.trim()).toBe("Español")
    expect(element.textContent).toContain("Sistema seguro y activo")
    expect(element.textContent).not.toContain("System secure and active")
    expect(TestBed.inject(AuthStore).session()).toBe(identity)
    expect(TestBed.inject(AuthStore).logout).not.toHaveBeenCalled()
  })

  it("scopes the locale on the shell, leaving the route group and the guard untouched", async () => {
    const session = signal<AuthSession | null>(
      AuthSession.create("Ana", "ana@example.test", null, null, 1, null, "en")
    )
    TestBed.overrideProvider(AuthStore, { useValue: authDouble(session) })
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
