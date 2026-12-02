import { signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { of, Subject } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import { Result } from "@/app/shared/utils/result"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { RolesStore } from "../../state/roles.store"
import { RBAC_REPOSITORY } from "../../../domain/repositories/rbac.repository"
import { Permission, PermissionAssignment } from "../../../domain/entities/permission.entity"
import { RbacError } from "../../../domain/errors/rbac.error"
import { HotToastService } from "@ngxpert/hot-toast"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { RbacMatrix } from "./rbac-matrix"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"

/**
 * T6c/S1: the RBAC matrix speaks the locale `/admin` installs. Role names, permission IDs, module
 * names, codes and descriptions come from the backend and stay literal in both locales; only this
 * flow's own copy is authored in the catalog.
 */
const permission = {
  id: 73,
  code: "BACKEND_CUSTOM",
  module: "Inventario",
  description: "Acción documentada"
}

function setup(
  assigned = [permission],
  locale = signal<AppLocale>("en"),
  initial?: {
    catalog: Subject<Result<Permission[], RbacError>>
    assignment: Subject<Result<PermissionAssignment, RbacError>>
  }
) {
  const auth = {
    session: signal<AuthSession | null>(AuthSession.create("Tester", "tester@example.test"))
  }
  const changes = new Subject<AuthSession | null>()
  const query = vi
    .fn()
    .mockImplementation((roleId: number) => of(Result.success({ roleId, permissions: assigned })))
  const catalog = vi
    .fn()
    .mockReturnValue(of(Result.success([permission, { ...permission, id: 0, code: "OTHER" }])))
  const dialogs = { open: vi.fn().mockReturnValue({ closed$: new Subject(), close: vi.fn() }) }
  const toast = { success: vi.fn() }
  TestBed.configureTestingModule({
    imports: [RbacMatrix],
    providers: [
      { provide: AuthStore, useValue: auth },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => changes } },
      {
        provide: RolesStore,
        useValue: {
          roles: signal([
            { id: 19, name: "Rol real", isActive: true },
            { id: 23, name: "Otro", isActive: false }
          ])
        }
      },
      {
        provide: RBAC_REPOSITORY,
        useValue: {
          getPermissions: catalog,
          getRolePermissions: query,
          saveRolePermissions: vi.fn()
        }
      },
      { provide: HlmDialogService, useValue: dialogs },
      { provide: HotToastService, useValue: toast },
      provideLocaleScope(() => () => locale())
    ]
  })
  if (initial) {
    catalog.mockReturnValueOnce(initial.catalog)
    query.mockReturnValueOnce(initial.assignment)
  }
  const fixture = TestBed.createComponent(RbacMatrix)
  fixture.componentRef.setInput("active", true)
  fixture.detectChanges()
  return {
    fixture,
    component: fixture.componentInstance,
    catalog,
    query,
    dialogs,
    toast,
    locale,
    element: fixture.nativeElement as HTMLElement
  }
}

describe("T6c RBAC matrix copy", () => {
  it("renders its own copy in English and the supplied role/permission data literally", () => {
    const { element } = setup()
    const text = element.textContent ?? ""
    expect(text).toContain("Roles and permissions (RBAC)")
    expect(text).toContain(
      "Permissions from the real catalog. The backend authorizes every change."
    )
    expect(text).toContain("Edit permissions for")
    expect(text).toContain("Save permissions")
    expect(text).toContain(
      "Saving replaces every permission; an empty selection leaves the role without permissions. It applies from the next request. Changing role discards the draft only when the load finishes."
    )
    expect(text).toContain("Permissions for Rol real · #19")
    // Supplied values never travel through the catalog.
    expect(text).toContain("Inventario")
    expect(text).toContain("BACKEND_CUSTOM")
    expect(text).toContain("Acción documentada")
    expect(text).toContain("Otro (inactive)")
    expect(text).not.toContain("Roles y Permisos (RBAC)")
    expect(text).not.toContain("Cambios sin guardar")
  })

  it("keeps loading, read failure, retry and empty states in English", () => {
    const initial = {
      catalog: new Subject<Result<Permission[], RbacError>>(),
      assignment: new Subject<Result<PermissionAssignment, RbacError>>()
    }
    const { element, fixture, component } = setup([permission], signal<AppLocale>("en"), initial)
    expect(element.textContent).toContain("Loading permissions…")
    initial.catalog.next(Result.failure(new RbacError("NETWORK")))
    initial.catalog.complete()
    initial.assignment.next(Result.success({ roleId: 19, permissions: [permission] }))
    initial.assignment.complete()
    fixture.detectChanges()
    const text = element.textContent ?? ""
    expect(text).toContain("Permissions were not loaded")
    expect(text).toContain(
      "We could not load the permissions. The visible changes are kept; retry to continue."
    )
    expect(text).toContain("Retry")
    expect(component.error()).not.toBe("")
  })

  it("marks unsaved changes, keeps a catalog-absent assignment visible and toasts after success", () => {
    const extra = { ...permission, id: 99, code: "LEGACY_BACKEND", module: "Otro módulo" }
    const { element, fixture, component, dialogs, toast, locale } = setup([extra])
    expect(element.textContent).toContain(
      "Assigned but absent from the current catalog; it is kept until you remove it."
    )
    expect(element.textContent).not.toContain("Unsaved changes")
    component.toggle(99, false)
    fixture.detectChanges()
    expect(element.textContent).toContain("Permissions for Rol real · #19 · Unsaved changes")
    component.confirmSave()
    const context = dialogs.open.mock.calls[0][1].context
    // The matrix hands its own reactive locale over; the dialog resolves copy from it.
    expect(context.locale()).toBe("en")
    locale.set("es")
    expect(context.locale()).toBe("es")
    // Back to English for the confirmed write that follows.
    locale.set("en")
    expect(context.ids).toEqual([])
    context.onSaved({ roleId: 19, permissions: [extra] })
    expect(toast.success).toHaveBeenCalledExactlyOnceWith("Permissions saved")
  })

  it("re-renders the same instance when the applied locale changes", () => {
    const { element, fixture, locale } = setup()
    expect(element.textContent).toContain("Roles and permissions (RBAC)")
    locale.set("es")
    fixture.detectChanges()
    const text = element.textContent ?? ""
    expect(text).toContain("Roles y Permisos (RBAC)")
    expect(text).toContain("Editar permisos para")
    expect(text).toContain("Guardar permisos")
    expect(text).toContain("Otro (inactivo)")
  })
})
