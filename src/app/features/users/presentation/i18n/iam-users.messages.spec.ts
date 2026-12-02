import { describe, expect, it } from "vitest"
import { IamUsersMessageKey, iamUsersMessage } from "./iam-users.messages"

// T6a/S1 — the IAM users page keeps its copy in this owned catalog: the shared `core/i18n`
// catalog does not grow per feature, and the audit slice owns its own file next to this one.
describe("IAM users copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(iamUsersMessage("es", "shell.nav")).toBe("Secciones de administración")
    expect(iamUsersMessage("en", "shell.nav")).toBe("Administration sections")
    expect(iamUsersMessage("es", "list.title")).toBe("Catálogo de Usuarios del Sistema")
    expect(iamUsersMessage("en", "list.title")).toBe("System user catalog")
    expect(iamUsersMessage("es", "list.columnEmail")).toBe("Correo electrónico")
    expect(iamUsersMessage("en", "list.columnEmail")).toBe("Email")
  })

  it("resolves the authored placeholders of the copy it interpolates", () => {
    expect(iamUsersMessage("es", "shell.sessionCount", { count: 26 })).toBe("26 vigentes")
    expect(iamUsersMessage("en", "shell.sessionCount", { count: 26 })).toBe("26 current")
    expect(iamUsersMessage("en", "metrics.usersDetail", { active: 900, inactive: 300 })).toBe(
      "900 active · 300 inactive"
    )
    expect(iamUsersMessage("es", "list.range", { start: 1, end: 10, total: 48 })).toBe(
      "Mostrando 1 a 10 de 48 usuarios del filtro"
    )
    expect(iamUsersMessage("en", "actions.deactivate", { name: "Ana" })).toBe("Deactivate user Ana")
    // A placeholder that was not supplied stays literal instead of printing `undefined`.
    expect(iamUsersMessage("en", "toast.deleted")).toBe("User {name} deleted")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(iamUsersMessage("fr" as never, "list.create")).toBe("Nuevo usuario")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    // Both locales are typed as complete; this pins that the runtime lookup cannot meet a hole.
    const keys: IamUsersMessageKey[] = [
      "list.loading",
      "list.errorTitle",
      "list.emptyTitle",
      "list.mobileLabel",
      "list.pagination",
      "metrics.statisticsRetry",
      "metrics.sessionsRetry",
      "metrics.auditRetry",
      "error.forbidden",
      "error.generic"
    ]
    for (const key of keys) {
      expect(iamUsersMessage("en", key)).not.toBe(iamUsersMessage("es", key))
    }
  })
})
