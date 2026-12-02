import { Component, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter, Router } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { describe, expect, it } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { isStaffDetailPath, RrhhSectionNavigation } from "./rrhh-section-navigation"

@Component({ imports: [RrhhSectionNavigation], template: "<app-rrhh-section-navigation />" })
class RrhhDestination {}

/** T1/S2: the RRHH tabs follow the CRM/Operaciones treatment — real links, one active page. */
describe("RrhhSectionNavigation", () => {
  function configure(locale?: { readonly value: () => AppLocale }) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: "admin/staff",
            component: RrhhDestination,
            providers: locale ? provideLocaleScope(() => () => locale.value()) : []
          },
          { path: "admin/staff/absences", component: RrhhDestination },
          { path: "admin/staff/:id", component: RrhhDestination }
        ])
      ]
    })
  }
  const nav = (harness: RouterTestingHarness) =>
    harness.routeNativeElement!.querySelector('nav[aria-label="Secciones de RRHH"]')!

  it("exposes two real keyboard-focusable route tabs with one active page", async () => {
    configure()
    const harness = await RouterTestingHarness.create("/admin/staff?page=2&size=20")
    const links = [...nav(harness).querySelectorAll<HTMLAnchorElement>("a")]
    expect(links.map(link => link.textContent?.trim())).toEqual(["Personal", "Ausencias"])
    expect(links.map(link => link.getAttribute("href"))).toEqual([
      "/admin/staff",
      "/admin/staff/absences"
    ])
    expect(links.every(link => link.tabIndex === 0)).toBe(true)
    expect(nav(harness).querySelector("button, [role=tab]")).toBeNull()
    expect(nav(harness).querySelectorAll('[aria-current="page"]')).toHaveLength(1)
    expect(nav(harness).querySelector('[aria-current="page"]')?.textContent?.trim()).toBe(
      "Personal"
    )
  })

  it("navigates between both sections without leaving a second active page", async () => {
    configure()
    const harness = await RouterTestingHarness.create("/admin/staff")
    const link = (href: string) =>
      nav(harness).querySelector<HTMLAnchorElement>(`a[href="${href}"]`)!
    const assertActive = (label: string) => {
      expect(nav(harness).querySelectorAll('[aria-current="page"]')).toHaveLength(1)
      expect(nav(harness).querySelector('[aria-current="page"]')?.textContent?.trim()).toBe(label)
    }
    link("/admin/staff/absences").click()
    await harness.fixture.whenStable()
    harness.detectChanges()
    expect(TestBed.inject(Router).url).toBe("/admin/staff/absences")
    assertActive("Ausencias")
    link("/admin/staff").click()
    await harness.fixture.whenStable()
    harness.detectChanges()
    expect(TestBed.inject(Router).url).toBe("/admin/staff")
    assertActive("Personal")
  })

  it("keeps Personal visually selected on a numeric staff detail without claiming aria-current", async () => {
    configure()
    const harness = await RouterTestingHarness.create("/admin/staff/7?page=2&size=5")
    const personal = nav(harness).querySelector<HTMLAnchorElement>('a[href="/admin/staff"]')!
    const absences = nav(harness).querySelector<HTMLAnchorElement>(
      'a[href="/admin/staff/absences"]'
    )!
    // The detail belongs to the Personal section, but the document is not that tab itself.
    expect(personal.classList.contains("active-catalog-detail")).toBe(true)
    expect(personal.hasAttribute("aria-current")).toBe(false)
    expect(nav(harness).querySelectorAll('[aria-current="page"]')).toHaveLength(0)
    expect(absences.classList.contains("active-catalog-detail")).toBe(false)
  })

  it("renders both tabs and their accessible label in the verified English session", async () => {
    const locale = signal<AppLocale>("en")
    configure({ value: () => locale() })
    const harness = await RouterTestingHarness.create("/admin/staff")
    const english = () =>
      harness.routeNativeElement!.querySelector('nav[aria-label="HR sections"]')!
    expect(english()).not.toBeNull()
    expect(
      [...english().querySelectorAll<HTMLAnchorElement>("a")].map(link => link.textContent?.trim())
    ).toEqual(["Staff", "Absences"])
    expect(english().querySelectorAll('[aria-current="page"]')).toHaveLength(1)
    // A confirmed language change re-renders the same tabs without navigation or a new scope.
    locale.set("es")
    harness.detectChanges()
    expect(nav(harness)).not.toBeNull()
    expect(TestBed.inject(Router).url).toBe("/admin/staff")
    locale.set("en")
    harness.detectChanges()
    expect(english().querySelectorAll('[aria-current="page"]')).toHaveLength(1)
  })

  it("tells a numeric staff detail apart from the two section paths", () => {
    for (const url of ["/admin/staff/7", "/admin/staff/7?page=0&size=5", "/admin/staff/7/"])
      expect(isStaffDetailPath(url), url).toBe(true)
    for (const url of ["/admin/staff", "/admin/staff/", "/admin/staff/absences", "/admin/staff/me"])
      expect(isStaffDetailPath(url), url).toBe(false)
  })
})
