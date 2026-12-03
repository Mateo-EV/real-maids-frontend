import { describe, expect, it } from "vitest"
import { catalogComboboxMessage } from "./catalog-combobox.messages"

// T9/S1-S2: the system-owned copy of this shared picker keeps a catalog next to the component.
describe("catalog combobox system copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(catalogComboboxMessage("es", "reload")).toBe("Recargar opciones")
    expect(catalogComboboxMessage("en", "reload")).toBe("Reload options")
    expect(catalogComboboxMessage("es", "loading")).toBe("Cargando opciones…")
    expect(catalogComboboxMessage("en", "loading")).toBe("Loading options…")
    expect(catalogComboboxMessage("en", "previous")).toBe("Previous")
    expect(catalogComboboxMessage("en", "next")).toBe("Next")
  })

  it("interpolates the page placeholders and leaves an unsupplied one literal", () => {
    expect(catalogComboboxMessage("es", "pageStatus", { page: 1, total: 3 })).toBe("Página 1 de 3")
    expect(catalogComboboxMessage("en", "pageStatus", { page: 2, total: 3 })).toBe("Page 2 of 3")
    // A placeholder supplied by another call site is never rendered as `undefined`.
    expect(catalogComboboxMessage("en", "pageStatus")).toBe("Page {page} of {total}")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(catalogComboboxMessage("fr" as never, "reload")).toBe("Recargar opciones")
    expect(catalogComboboxMessage("fr" as never, "placeholder")).toBe("Selecciona una opción")
  })
})
