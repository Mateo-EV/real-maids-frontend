import { Component } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { By } from "@angular/platform-browser"
import { NgIcon } from "@ng-icons/core"
import { provideRouter, Router } from "@angular/router"
import { HlmSidebarService } from "@spartan-ng/helm/sidebar"
import { afterEach, describe, expect, it, vi } from "vitest"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { AdminSidebar } from "./admin-sidebar"

@Component({ template: "" })
class Destination {}

afterEach(() => vi.unstubAllGlobals())

// WP7 T4 / S1,S3: RRHH navigation with the historical CRM contract preserved below.
describe("AdminSidebar RRHH navigation", () => {
  it("links RRHH in its existing General position and keeps it active for staff descendants without changing IAM, CRM or unavailable modules", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    )
    TestBed.configureTestingModule({
      imports: [AdminSidebar],
      providers: [
        HlmSidebarService,
        provideRouter([
          { path: "admin/staff", component: Destination },
          { path: "admin/staff/me", component: Destination },
          { path: "admin/staff/:id", component: Destination },
          { path: "admin/customers", component: Destination },
          { path: "admin/users", component: Destination }
        ])
      ]
    })
    const fixture = TestBed.createComponent(AdminSidebar)
    fixture.detectChanges()
    await fixture.whenStable()
    const element = fixture.nativeElement as HTMLElement
    const general = element.querySelector('[role="group"][aria-label="General"]')!
    const administration = element.querySelector('[role="group"][aria-label="Administración"]')!
    const rrhh = general.querySelector<HTMLAnchorElement>('a[href="/admin/staff"]')
    // The intended first failure is the absent public link, not a null dereference.
    expect(rrhh, "Missing RRHH anchor to /admin/staff").not.toBeNull()
    expect(rrhh!.textContent?.trim()).toBe("RRHH")
    expect(rrhh!.classList.contains("module-button")).toBe(true)
    expect(Array.from(general.querySelectorAll("li"), item => item.textContent?.trim())).toEqual([
      "Inicio",
      "Landing",
      "CRM",
      "RRHH",
      "Operaciones",
      "Soporte",
      "Reportes",
      "QuickBooks"
    ])
    const icon = fixture.debugElement
      .queryAll(By.directive(NgIcon))
      .find(node => rrhh!.contains(node.nativeElement))!
    expect((icon.componentInstance as NgIcon).name()).toBe("lucideUsersRound")
    expect(icon.nativeElement.getAttribute("aria-hidden")).toBe("true")
    const crm = general.querySelector<HTMLAnchorElement>('a[href="/admin/customers"]')!
    const iam = administration.querySelector<HTMLAnchorElement>('a[href="/admin/users"]')!
    expect(crm.textContent?.trim()).toBe("CRM")
    expect(iam.textContent?.trim()).toBe("IAM")
    expect(element.querySelectorAll("nav a")).toHaveLength(8)
    const router = TestBed.inject(Router)
    rrhh!.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(router.url).toBe("/admin/staff")
    for (const url of ["/admin/staff", "/admin/staff/me", "/admin/staff/7"]) {
      await router.navigateByUrl(url)
      await fixture.whenStable()
      fixture.detectChanges()
      expect(rrhh!.getAttribute("aria-current")).toBe("page")
      expect(rrhh!.querySelector('.active-dot[aria-hidden="true"]')).not.toBeNull()
      expect(crm.hasAttribute("aria-current")).toBe(false)
      expect(iam.hasAttribute("aria-current")).toBe(false)
    }
    for (const [url, active] of [
      ["/admin/users", iam],
      ["/admin/customers", crm]
    ] as const) {
      await router.navigateByUrl(url)
      await fixture.whenStable()
      fixture.detectChanges()
      expect(active.getAttribute("aria-current")).toBe("page")
      expect(rrhh!.hasAttribute("aria-current")).toBe(false)
    }
    expect(general.querySelectorAll("button[disabled]")).toHaveLength(1)
    for (const label of ["Landing"]) {
      const button = Array.from(general.querySelectorAll<HTMLButtonElement>("button")).find(
        item => item.textContent?.trim() === label
      )
      expect(button, label).toBeDefined()
      expect(button!.disabled).toBe(true)
      expect(button!.hasAttribute("routerLink")).toBe(false)
      expect(button!.hasAttribute("href")).toBe(false)
      expect(
        Array.from(general.querySelectorAll("a")).some(link => link.textContent?.trim() === label)
      ).toBe(false)
      button!.click()
      await fixture.whenStable()
      expect(router.url).toBe("/admin/customers")
    }
  })
})

// T3/S1,S3: the navigation is part of the same chrome, so it cannot stay Spanish in an English shell.
describe("AdminSidebar session locale", () => {
  it("renders its app-owned copy in the scope locale and keeps every destination", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    )
    TestBed.configureTestingModule({
      imports: [AdminSidebar],
      providers: [
        HlmSidebarService,
        // The shell installs the scope; here it is installed directly with a verified English one.
        ...provideLocaleScope(() => () => "en"),
        provideRouter([
          { path: "admin", component: Destination },
          { path: "admin/customers", component: Destination },
          { path: "admin/users", component: Destination }
        ])
      ]
    })
    const fixture = TestBed.createComponent(AdminSidebar)
    fixture.detectChanges()
    await fixture.whenStable()
    const element = fixture.nativeElement as HTMLElement
    expect(element.querySelector('nav[aria-label="Admin navigation"]')).not.toBeNull()
    const general = element.querySelector('[role="group"][aria-label="General"]')!
    const administration = element.querySelector('[role="group"][aria-label="Administration"]')!
    expect(general.querySelector("[hlmSidebarGroupLabel]")?.textContent?.trim()).toBe("General")
    expect(administration.querySelector("[hlmSidebarGroupLabel]")?.textContent?.trim()).toBe(
      "Administration"
    )
    expect(Array.from(general.querySelectorAll("li"), item => item.textContent?.trim())).toEqual([
      "Home",
      "Landing",
      "CRM",
      "HR",
      "Operations",
      "Support",
      "Reports",
      "QuickBooks"
    ])
    expect(element.querySelector(".brand-subtitle")?.textContent?.trim()).toBe("Administration")

    // Destinations are untouched: the translated labels still open their own routes.
    const home = general.querySelector<HTMLAnchorElement>('a[href="/admin"]')!
    expect(home.textContent?.trim()).toBe("Home")
    const router = TestBed.inject(Router)
    home.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(router.url).toBe("/admin")
    expect(home.getAttribute("aria-current")).toBe("page")
    await router.navigateByUrl("/admin/users")
    fixture.detectChanges()
    expect(home.hasAttribute("aria-current")).toBe(false)
    expect(administration.querySelector('a[href="/admin/users"]')?.textContent?.trim()).toBe("IAM")
    // Landing stays the single disabled placeholder, now without a Spanish label above it.
    const buttons = Array.from(general.querySelectorAll<HTMLButtonElement>("button"))
    expect(buttons).toHaveLength(1)
    expect(buttons[0].textContent?.trim()).toBe("Landing")
    expect(buttons[0].disabled).toBe(true)
    expect(general.querySelectorAll("a")).toHaveLength(7)
  })
})

describe("AdminSidebar CRM navigation", () => {
  it("retains the exact CRM label, placement and icon, and preserves IAM", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
    TestBed.configureTestingModule({
      imports: [AdminSidebar],
      providers: [
        HlmSidebarService,
        provideRouter([
          { path: "admin/customers", component: Destination },
          { path: "admin/users", component: Destination }
        ])
      ]
    })
    const fixture = TestBed.createComponent(AdminSidebar)
    fixture.detectChanges()
    await fixture.whenStable()
    const element = fixture.nativeElement as HTMLElement
    const general = element.querySelector('[role="group"][aria-label="General"]')!
    expect(Array.from(general.querySelectorAll("li"), item => item.textContent?.trim())).toEqual([
      "Inicio",
      "Landing",
      "CRM",
      "RRHH",
      "Operaciones",
      "Soporte",
      "Reportes",
      "QuickBooks"
    ])
    const crm = general.querySelector<HTMLAnchorElement>('a[href="/admin/customers"]')!
    expect(crm?.textContent?.trim()).toBe("CRM")
    const icon = fixture.debugElement
      .queryAll(By.directive(NgIcon))
      .find(node => crm.contains(node.nativeElement))!
    expect((icon.componentInstance as NgIcon).name()).toBe("lucideContactRound")
    await TestBed.inject(Router).navigateByUrl("/admin/customers")
    fixture.detectChanges()
    expect(crm.getAttribute("aria-current")).toBe("page")
    const iam = element.querySelector<HTMLAnchorElement>('a[href="/admin/users"]')!
    expect(iam.textContent?.trim()).toBe("IAM")
    await TestBed.inject(Router).navigateByUrl("/admin/users")
    fixture.detectChanges()
    expect(iam.getAttribute("aria-current")).toBe("page")
    expect(crm.hasAttribute("aria-current")).toBe(false)
    expect(general.querySelectorAll("button[disabled]")).toHaveLength(1)
  })
})

describe("AdminSidebar approved Operations navigation", () => {
  it("adds Operaciones without repurposing existing module labels and marks its request descendants active", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    )
    TestBed.configureTestingModule({
      imports: [AdminSidebar],
      providers: [
        HlmSidebarService,
        provideRouter([
          { path: "admin/operations", pathMatch: "full", redirectTo: "/admin/operations/requests" },
          { path: "admin/operations/requests", component: Destination },
          { path: "admin/operations/requests/:id", component: Destination },
          { path: "admin/users", component: Destination },
          { path: "admin/customers", component: Destination },
          { path: "admin/staff", component: Destination }
        ])
      ]
    })
    const fixture = TestBed.createComponent(AdminSidebar)
    fixture.detectChanges()
    await fixture.whenStable()
    const element = fixture.nativeElement as HTMLElement
    const link = element.querySelector<HTMLAnchorElement>('a[href="/admin/operations"]')
    expect(link, "Missing approved Operaciones link").not.toBeNull()
    expect(link!.textContent?.trim()).toBe("Operaciones")
    expect(link!.querySelector('ng-icon[aria-hidden="true"]')).not.toBeNull()
    const router = TestBed.inject(Router)
    link!.click()
    await fixture.whenStable()
    expect(router.url).toBe("/admin/operations/requests")
    for (const url of ["/admin/operations/requests", "/admin/operations/requests/17"]) {
      await router.navigateByUrl(url)
      await fixture.whenStable()
      fixture.detectChanges()
      expect(link!.getAttribute("aria-current")).toBe("page")
      for (const old of ["/admin/users", "/admin/customers", "/admin/staff"])
        expect(element.querySelector(`a[href="${old}"]`)!.hasAttribute("aria-current")).toBe(false)
    }
    for (const label of ["Landing"]) {
      const button = Array.from(element.querySelectorAll<HTMLButtonElement>("button")).find(
        button => button.textContent?.trim() === label
      )!
      expect(button.disabled).toBe(true)
      button.click()
      await fixture.whenStable()
      expect(router.url).toBe("/admin/operations/requests/17")
    }
  })
})

// P02 dashboard entry: the user decision is a NEW General entry, never repurposing Landing.
describe("AdminSidebar dashboard navigation", () => {
  it("adds Inicio as the first General entry, active only on the bare /admin dashboard", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    )
    TestBed.configureTestingModule({
      imports: [AdminSidebar],
      providers: [
        HlmSidebarService,
        provideRouter([
          { path: "admin", component: Destination },
          { path: "admin/users", component: Destination },
          { path: "admin/customers", component: Destination },
          { path: "admin/staff", component: Destination }
        ])
      ]
    })
    const fixture = TestBed.createComponent(AdminSidebar)
    fixture.detectChanges()
    await fixture.whenStable()
    const element = fixture.nativeElement as HTMLElement
    const general = element.querySelector('[role="group"][aria-label="General"]')!
    const inicio = general.querySelector<HTMLAnchorElement>('a[href="/admin"]')
    // The intended first failure is the absent public link, not a null dereference.
    expect(inicio, "Missing Inicio anchor to /admin").not.toBeNull()
    expect(inicio!.textContent?.trim()).toBe("Inicio")
    expect(inicio!.classList.contains("module-button")).toBe(true)
    expect(Array.from(general.querySelectorAll("li"), item => item.textContent?.trim())).toEqual([
      "Inicio",
      "Landing",
      "CRM",
      "RRHH",
      "Operaciones",
      "Soporte",
      "Reportes",
      "QuickBooks"
    ])
    const icon = fixture.debugElement
      .queryAll(By.directive(NgIcon))
      .find(node => inicio!.contains(node.nativeElement))!
    expect((icon.componentInstance as NgIcon).name()).toBe("lucideLayoutDashboard")
    expect(icon.nativeElement.getAttribute("aria-hidden")).toBe("true")
    const router = TestBed.inject(Router)
    inicio!.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(router.url).toBe("/admin")
    expect(inicio!.getAttribute("aria-current")).toBe("page")
    expect(inicio!.querySelector('.active-dot[aria-hidden="true"]')).not.toBeNull()
    // Exact match: the dashboard entry must not claim every /admin descendant.
    for (const url of ["/admin/users", "/admin/customers", "/admin/staff"]) {
      await router.navigateByUrl(url)
      await fixture.whenStable()
      fixture.detectChanges()
      expect(inicio!.hasAttribute("aria-current")).toBe(false)
      expect(element.querySelector(`a[href="${url}"]`)!.getAttribute("aria-current")).toBe("page")
    }
    // Landing stays the single disabled placeholder, untouched by this decision.
    expect(general.querySelectorAll("button[disabled]")).toHaveLength(1)
    const landing = Array.from(general.querySelectorAll<HTMLButtonElement>("button")).find(
      item => item.textContent?.trim() === "Landing"
    )!
    expect(landing.disabled).toBe(true)
    expect(landing.hasAttribute("href")).toBe(false)
  })
})

// QuickBooks T2 / S1–S3: one more real General destination next to the implemented modules.
describe("AdminSidebar QuickBooks navigation", () => {
  it("adds QuickBooks as an enabled General link that is active for its own route only", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    )
    TestBed.configureTestingModule({
      imports: [AdminSidebar],
      providers: [
        HlmSidebarService,
        provideRouter([
          { path: "admin/quickbooks", component: Destination },
          { path: "admin/users", component: Destination },
          { path: "admin/customers", component: Destination }
        ])
      ]
    })
    const fixture = TestBed.createComponent(AdminSidebar)
    fixture.detectChanges()
    await fixture.whenStable()
    const element = fixture.nativeElement as HTMLElement
    const general = element.querySelector('[role="group"][aria-label="General"]')!
    const link = general.querySelector<HTMLAnchorElement>('a[href="/admin/quickbooks"]')
    // The intended first failure is the absent public link, not a null dereference.
    expect(link, "Missing QuickBooks anchor to /admin/quickbooks").not.toBeNull()
    expect(link!.textContent?.trim()).toBe("QuickBooks")
    expect(link!.classList.contains("module-button")).toBe(true)
    const icon = fixture.debugElement
      .queryAll(By.directive(NgIcon))
      .find(node => link!.contains(node.nativeElement))!
    expect((icon.componentInstance as NgIcon).name()).toBe("lucideCalculator")
    expect(icon.nativeElement.getAttribute("aria-hidden")).toBe("true")
    const router = TestBed.inject(Router)
    link!.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(router.url).toBe("/admin/quickbooks")
    expect(link!.getAttribute("aria-current")).toBe("page")
    expect(link!.querySelector('.active-dot[aria-hidden="true"]')).not.toBeNull()
    for (const url of ["/admin/users", "/admin/customers"]) {
      await router.navigateByUrl(url)
      await fixture.whenStable()
      fixture.detectChanges()
      expect(link!.hasAttribute("aria-current")).toBe(false)
      expect(element.querySelector(`a[href="${url}"]`)!.getAttribute("aria-current")).toBe("page")
    }
    // Landing remains the single disabled placeholder.
    expect(general.querySelectorAll("button[disabled]")).toHaveLength(1)
  })
})
