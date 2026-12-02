import { describe, expect, it } from "vitest"
import { IamRbacMessageKey, iamRbacMessage } from "./iam-rbac.messages"

// T6c/S1: the RBAC matrix and the two role-permission confirmations keep their copy in this
// flow-owned catalog, not in the shared `core/i18n` one. Spanish is the source; English must be
// complete for every key.
describe("IAM RBAC copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(iamRbacMessage("es", "matrix.title")).toBe("Roles y Permisos (RBAC)")
    expect(iamRbacMessage("en", "matrix.title")).toBe("Roles and permissions (RBAC)")
    expect(iamRbacMessage("es", "common.savePermissions")).toBe("Guardar permisos")
    expect(iamRbacMessage("en", "common.savePermissions")).toBe("Save permissions")
    expect(iamRbacMessage("es", "matrix.loading")).toBe("Cargando permisos…")
    expect(iamRbacMessage("en", "matrix.loading")).toBe("Loading permissions…")
  })

  it("resolves the placeholders the components interpolate", () => {
    expect(iamRbacMessage("en", "matrix.roleHeading", { name: "Supervisión", id: 19 })).toBe(
      "Permissions for Supervisión · #19"
    )
    expect(iamRbacMessage("es", "matrix.roleHeading", { name: "Supervisión", id: 19 })).toBe(
      "Permisos de Supervisión · #19"
    )
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    expect(iamRbacMessage("en", "matrix.roleHeading")).toBe("Permissions for {name} · #{id}")
    expect(iamRbacMessage("en", "matrix.roleHeading", { name: "Rol" })).toBe(
      "Permissions for Rol · #{id}"
    )
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(iamRbacMessage("fr" as never, "common.cancel")).toBe("Cancelar")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    const keys: IamRbacMessageKey[] = [
      "matrix.title",
      "matrix.description",
      "matrix.roleLabel",
      "matrix.roleInactive",
      "matrix.replaceHelp",
      "matrix.loading",
      "matrix.loadErrorTitle",
      "matrix.loadError",
      "matrix.noRolesTitle",
      "matrix.noRolesDescription",
      "matrix.roleHeading",
      "matrix.roleUnavailable",
      "matrix.unsaved",
      "matrix.noAssigned",
      "matrix.emptyTitle",
      "matrix.emptyDescription",
      "matrix.absent",
      "matrix.savedToast",
      "save.description",
      "save.noPermissions",
      "save.forbidden",
      "save.failedDraft",
      "save.failed",
      "confirm.description",
      "confirm.empty",
      "confirm.roleNotFound",
      "confirm.failed",
      "common.savePermissions",
      "common.grant",
      "common.revoke",
      "common.cancel",
      "common.retry",
      "common.saveErrorTitle",
      "common.savingPermissions",
      "common.saving",
      "common.retrySave",
      "common.confirmSave"
    ]
    for (const key of keys) {
      expect(iamRbacMessage("en", key).length).toBeGreaterThan(0)
      expect(iamRbacMessage("en", key)).not.toBe(iamRbacMessage("es", key))
    }
    expect(iamRbacMessage("en", "matrix.emptyTitle")).toBe("No permissions available")
    expect(iamRbacMessage("en", "save.failed")).toBe(
      "We could not confirm the permissions. The draft is kept."
    )
  })
})
