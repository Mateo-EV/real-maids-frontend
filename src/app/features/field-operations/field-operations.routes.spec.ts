import { createEnvironmentInjector, EnvironmentInjector } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { ViewService } from "@ngneat/overview"
import { HotToastService } from "@ngxpert/hot-toast"
import { describe, expect, it } from "vitest"
import { authGuard } from "@/app/features/auth/presentation/guards/auth.guard"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { provideCatalogToast } from "@/app/shared/notifications/catalog-toast"
import { appConfig } from "@/app/core/config/app.config"
import { FIELD_OPERATIONS_ROUTES } from "./field-operations.routes"
import { StaffPage } from "./presentation/pages/staff-page/staff-page"
import { StaffDetailPage } from "./presentation/pages/staff-detail-page/staff-detail-page"
import { StaffAbsencesReviewPage } from "./presentation/pages/staff-absences-review-page/staff-absences-review-page"
import { RrhhShell } from "./presentation/pages/rrhh-shell/rrhh-shell"
import { FieldStaffStore } from "./presentation/state/field-staff.store"

// WP7 T4 / S1,S3 and the RRHH shell T1/S1–S2: public route metadata and real injector boundaries.
describe("FIELD_OPERATIONS_ROUTES", () => {
  const shell = FIELD_OPERATIONS_ROUTES[1]
  const children = shell.children ?? []

  it("redirects the legacy own profile into the directory before the numeric staff detail", () => {
    // T1/S1: `Mi ficha` is gone, so `/admin/staff/me` only survives as a redirect.
    expect(FIELD_OPERATIONS_ROUTES.map(route => route.path)).toEqual(["me", ""])
    const legacy = FIELD_OPERATIONS_ROUTES[0]
    expect(legacy.redirectTo).toBe("/admin/staff")
    expect(legacy.pathMatch).toBe("full")
    expect(legacy.loadComponent).toBeUndefined()
    expect(legacy.children).toBeUndefined()
    // A redirect cannot carry guards: the frame it targets owns the authentication gating.
    expect(legacy.canActivate).toBeUndefined()
    expect(shell.canActivate).toEqual([authGuard])
    // The two static children precede `:id`, so neither ever resolves as a staff record.
    expect(children.map(route => route.path)).toEqual(["", "absences", ":id"])
  })

  it("renders no own-profile consumer behind the one guarded frame", async () => {
    for (const route of children) expect(route.data?.["ownStaffProfile"]).toBeUndefined()
    expect(shell.component).toBeUndefined()
    expect(shell.loadComponent).toBeTypeOf("function")
    expect(await shell.loadComponent!()).toBe(RrhhShell)
  })

  it("re-checks the same existing guard on every destination, not only on the frame", () => {
    // A parent `canActivate` does not run again when the router reuses it for a sibling child, so
    // each destination keeps its own check — the gating every RRHH route had before the frame.
    expect(shell.canActivate).toEqual([authGuard])
    for (const route of children) expect(route.canActivate, route.path).toEqual([authGuard])
    // Restored gating only: no second guard, role ACL or policy is introduced.
    const guards = [shell, ...children].flatMap(route => route.canActivate ?? [])
    expect(new Set(guards)).toEqual(new Set([authGuard]))
  })

  it.each([
    ["", StaffPage],
    ["absences", StaffAbsencesReviewPage],
    [":id", StaffDetailPage]
  ] as const)("lazy loads the actual %s consumer", async (path, page) => {
    const route = children.find(candidate => candidate.path === path)
    expect(route, `Missing staff feature route: ${path}`).toBeDefined()
    expect(route!.component).toBeUndefined()
    expect(route!.loadComponent).toBeTypeOf("function")
    expect(await route!.loadComponent!()).toBe(page)
  })

  it("owns complete shared toast scopes per routed consumer while inheriting the root stores", () => {
    expect(FIELD_OPERATIONS_ROUTES).toHaveLength(2)
    expect(children).toHaveLength(3)
    // The frame itself owns no toast scope: each child keeps its complete route-local one.
    expect(shell.providers).toBeUndefined()
    TestBed.configureTestingModule({ providers: appConfig.providers })
    const root = TestBed.inject(EnvironmentInjector)
    const reference = createEnvironmentInjector(provideCatalogToast(), root)
    const scopes = children.map(route => createEnvironmentInjector(route.providers ?? [], root))
    try {
      const rootStaff = root.get(FieldStaffStore)
      const rootAuth = root.get(AuthStore)
      const toasts = scopes.map(scope => scope.get(HotToastService, null, { self: true }))
      const views = scopes.map(scope => scope.get(ViewService, null, { self: true }))
      scopes.forEach((scope, index) => {
        expect(toasts[index]).not.toBeNull()
        expect(views[index]).not.toBeNull()
        expect(toasts[index]!.defaultConfig).toEqual(reference.get(HotToastService).defaultConfig)
        expect(scope.get(FieldStaffStore, null, { self: true })).toBeNull()
        expect(scope.get(AuthStore, null, { self: true })).toBeNull()
        expect(scope.get(FieldStaffStore)).toBe(rootStaff)
        expect(scope.get(AuthStore)).toBe(rootAuth)
      })
      expect(new Set(toasts).size).toBe(3)
      expect(new Set(views).size).toBe(3)
    } finally {
      scopes.forEach(scope => scope.destroy())
      reference.destroy()
    }
  })
})
