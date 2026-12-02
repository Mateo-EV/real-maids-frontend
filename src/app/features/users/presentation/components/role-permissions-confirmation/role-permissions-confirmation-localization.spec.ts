import { Component, DestroyRef, Signal, getDebugNode, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Subject } from "rxjs"
import { Result } from "@/app/shared/utils/result"
import { AppLocale } from "@/app/core/i18n/locale"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { RbacStore } from "../../state/rbac.store"
import { RbacMatrix } from "../../../domain/models/rbac-matrix"
import { RbacError } from "../../../domain/errors/rbac.error"
import {
  RolePermissionsConfirmation,
  RolePermissionsContext
} from "./role-permissions-confirmation"

/**
 * T6c/S1: legacy illustration confirmation kept for the capability's own evidence. Its copy is
 * authored in the flow catalog; the module/action labels it prints come from the legacy
 * `RBAC_MODULES`/`RBAC_ACTIONS` domain model and stay literal, and the role identity is supplied by
 * the caller.
 */
@Component({ template: "" })
class TestHost {}

describe("T6c role permissions confirmation copy", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
  })

  async function setup(
    locale?: Signal<AppLocale>,
    changes: RolePermissionsContext["changes"] = [
      { module: "crm", action: "delete", granted: false }
    ]
  ) {
    const save = vi.fn()
    TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [{ provide: RbacStore, useValue: { savePermissions: save } }]
    })
    const fixture = TestBed.createComponent(TestHost)
    fixture.detectChanges()
    const saved = vi.fn()
    TestBed.inject(HlmDialogService).open<void, RolePermissionsContext>(
      RolePermissionsConfirmation,
      {
        context: {
          owner: fixture.componentRef.injector.get(DestroyRef),
          role: { id: 2, name: "Operaciones" },
          grants: [{ module: "crm", action: "read" }],
          changes,
          onSaved: saved,
          ...(locale ? { locale } : {})
        },
        disableClose: true,
        showCloseButton: false
      }
    )
    await vi.runAllTimersAsync()
    TestBed.tick()
    const element = document.querySelector<HTMLElement>("app-role-permissions-confirmation")!
    const dialog = getDebugNode(element)!.injector.get(RolePermissionsConfirmation)
    return { fixture, save, saved, element, dialog }
  }

  it("renders the handed-over locale and keeps the role identity literal", async () => {
    const { element } = await setup(signal<AppLocale>("en"))
    const text = (element.textContent ?? "").replace(/\s+/g, " ")
    expect(text).toContain("Save permissions")
    expect(text).toContain("Confirm the changes for the selected role.")
    expect(text).toContain("Operaciones · #2")
    expect(text).toContain("Revoke ·")
    expect(text).toContain("Cancel")
    expect(text).toContain("Confirm save")
    expect(text).not.toContain("Cancelar")
  })

  it("keeps the authored Spanish when no locale is handed over", async () => {
    const { element } = await setup()
    const text = (element.textContent ?? "").replace(/\s+/g, " ")
    expect(text).toContain("Guardar permisos")
    expect(text).toContain("Confirma los cambios para el rol seleccionado.")
    expect(text).toContain("Retirar ·")
    expect(text).toContain("Cancelar")
    expect(text).toContain("Confirmar guardar")
  })

  it("renders the empty-grant line, the pending label and the retry label in English", async () => {
    const { dialog, save, element } = await setup(signal<AppLocale>("en"))
    const response = new Subject<Result<RbacMatrix, RbacError>>()
    save.mockReturnValueOnce(response)
    const pending = dialog.confirm()
    TestBed.tick()
    expect((element.textContent ?? "").replace(/\s+/g, " ")).toContain("Saving…")
    response.next(Result.failure(new RbacError("ROLE_NOT_FOUND")))
    response.complete()
    await pending
    TestBed.tick()
    const text = (element.textContent ?? "").replace(/\s+/g, " ")
    expect(text).toContain("Permissions were not saved")
    expect(text).toContain("The role no longer exists. Close and return to the catalog.")
    expect(text).toContain("Retry save")
  })

  it("resolves the stored failure in the applied locale and re-renders on a locale change", async () => {
    const locale = signal<AppLocale>("en")
    const { dialog, save, element } = await setup(locale)
    const response = new Subject<Result<RbacMatrix, RbacError>>()
    save.mockReturnValueOnce(response)
    const pending = dialog.confirm()
    response.next(Result.failure(new RbacError("UNEXPECTED")))
    response.complete()
    await pending
    TestBed.tick()
    expect(dialog.error()).toBe("We could not save the permissions. Please try again.")
    locale.set("es")
    TestBed.tick()
    expect(dialog.error()).toBe("No pudimos guardar los permisos. Inténtalo de nuevo.")
    expect((element.textContent ?? "").replace(/\s+/g, " ")).toContain(
      "No se guardaron los permisos"
    )
  })

  it("renders the empty-grant line in the handed-over locale", async () => {
    const { element } = await setup(signal<AppLocale>("en"), [])
    const text = (element.textContent ?? "").replace(/\s+/g, " ")
    expect(text).toContain("Configure the role without granted permissions.")
    expect(text).not.toContain("Configurar el rol sin permisos concedidos.")
  })
})
