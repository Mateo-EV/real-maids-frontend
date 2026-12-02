import { Component, DestroyRef, Signal, getDebugNode, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { of, Subject } from "rxjs"
import { Result } from "@/app/shared/utils/result"
import { AppLocale } from "@/app/core/i18n/locale"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { RbacStore } from "../../state/rbac.store"
import { PermissionAssignment } from "../../../domain/entities/permission.entity"
import { RbacError } from "../../../domain/errors/rbac.error"
import { RbacSaveConfirmation, RbacSaveContext } from "./rbac-save-confirmation"

/**
 * T6c/S1: this confirmation is a root overlay, so it cannot reach the `/admin` locale scope. The
 * matrix hands its reactive language over through the existing `RbacSaveContext`; a consumer that
 * hands nothing keeps the authored Spanish. Role identity, permission codes and modules stay
 * literal.
 */
@Component({ template: "" })
class TestHost {}

describe("T6c RBAC save confirmation copy", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
  })

  async function setup(locale?: Signal<AppLocale>) {
    const save = vi.fn()
    TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [{ provide: RbacStore, useValue: { savePermissionIds: save } }]
    })
    const fixture = TestBed.createComponent(TestHost)
    fixture.detectChanges()
    const saved = vi.fn()
    const ref = TestBed.inject(HlmDialogService).open<void, RbacSaveContext>(RbacSaveConfirmation, {
      context: {
        owner: fixture.componentRef.injector.get(DestroyRef),
        role: { id: 19, name: "Rol real" },
        ids: [],
        changes: [
          { code: "CUSTOM", module: "Backend", granted: false },
          { code: "OTHER", module: "Backend", granted: true }
        ],
        onSaved: saved,
        ...(locale ? { locale } : {})
      },
      disableClose: true,
      showCloseButton: false
    })
    await vi.runAllTimersAsync()
    TestBed.tick()
    const element = document.querySelector<HTMLElement>("app-rbac-save-confirmation")!
    const dialog = getDebugNode(element)!.injector.get(RbacSaveConfirmation)
    return { fixture, ref, save, saved, element, dialog }
  }

  it("renders the handed-over locale and keeps role/permission data literal", async () => {
    const { element } = await setup(signal<AppLocale>("en"))
    const text = element.textContent ?? ""
    expect(text).toContain("Save permissions")
    expect(text).toContain("Replaces the role's complete permission set.")
    expect(text).toContain("Rol real · #19")
    expect(text).toContain("Revoke · Backend · CUSTOM")
    expect(text).toContain("Grant · Backend · OTHER")
    expect(text).toContain("The role will be left without permissions.")
    expect(text).toContain("Cancel")
    expect(text).toContain("Confirm save")
    expect(text).not.toContain("Cancelar")
  })

  it("resolves a stored failure in the applied locale and re-renders on a locale change", async () => {
    const locale = signal<AppLocale>("en")
    const { dialog, save, element } = await setup(locale)
    const response = new Subject<Result<PermissionAssignment, RbacError>>()
    save.mockReturnValueOnce(response)
    const pending = dialog.confirm()
    TestBed.tick()
    expect(element.querySelector("hlm-spinner")?.getAttribute("aria-label")).toBe(
      "Saving permissions"
    )
    response.next(Result.failure(new RbacError("FORBIDDEN")))
    response.complete()
    await pending
    TestBed.tick()
    let text = element.textContent ?? ""
    expect(text).toContain("Permissions were not saved")
    expect(text).toContain(
      "The backend does not allow this change. The draft is kept. Review the restrictions of the ADMINISTRADOR role, of your own role and of the permissions you can grant."
    )
    expect(dialog.error()).toContain("The draft is kept")
    locale.set("es")
    TestBed.tick()
    text = element.textContent ?? ""
    expect(text).toContain("No se guardaron los permisos")
    expect(text).toContain("El borrador se conserva")
  })

  it("keeps the authored Spanish when no locale is handed over", async () => {
    const { element } = await setup()
    const text = element.textContent ?? ""
    expect(text).toContain("Guardar permisos")
    expect(text).toContain("Reemplaza el conjunto completo de permisos del rol.")
    expect(text).toContain("Retirar · Backend · CUSTOM")
    expect(text).toContain("El rol quedará sin permisos.")
    expect(text).toContain("Cancelar")
    expect(text).toContain("Confirmar guardar")
  })

  it("reports the generic and thrown failures in the handed-over locale", async () => {
    const { dialog, save } = await setup(signal<AppLocale>("en"))
    save.mockReturnValue(of(Result.success({ roleId: 23, permissions: [] })))
    await dialog.confirm()
    TestBed.tick()
    expect(dialog.error()).toBe(
      "We could not confirm the permissions. The draft is kept; retry or close and reload."
    )
    save.mockReturnValueOnce(new Subject<Result<PermissionAssignment, RbacError>>())
    const pending = dialog.confirm()
    ;(save.mock.results[1].value as Subject<Result<PermissionAssignment, RbacError>>).error(
      new Error("offline")
    )
    await vi.runAllTimersAsync()
    await pending
    TestBed.tick()
    expect(dialog.error()).toBe("We could not confirm the permissions. The draft is kept.")
  })
})
