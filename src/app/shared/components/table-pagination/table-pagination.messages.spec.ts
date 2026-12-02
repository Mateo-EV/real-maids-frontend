import { describe, expect, it } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { TABLE_PAGINATION_MESSAGE_KEYS, tablePaginationMessage } from "./table-pagination.messages"

/**
 * Owner boundary of the pagination chrome catalog: the copy the shared control renders, in both
 * locales, and its fallback. The control's own spec asserts the observers (labels, reactivity,
 * caller label, controls); this spec owns the message contract behind them.
 */
describe("table pagination catalog", () => {
  it("keeps the authored Spanish chrome and its English translation", () => {
    expect(tablePaginationMessage("es", "nav.previous")).toBe("Anterior")
    expect(tablePaginationMessage("en", "nav.previous")).toBe("Previous")
    expect(tablePaginationMessage("es", "nav.next")).toBe("Siguiente")
    expect(tablePaginationMessage("en", "nav.next")).toBe("Next")
    expect(tablePaginationMessage("es", "nav.page", { page: 7 })).toBe("Página 7")
    expect(tablePaginationMessage("en", "nav.page", { page: 7 })).toBe("Page 7")
    expect(tablePaginationMessage("es", "nav.ellipsis")).toBe("Más páginas")
    expect(tablePaginationMessage("en", "nav.ellipsis")).toBe("More pages")
    expect(tablePaginationMessage("es", "nav.label")).toBe("Paginación de tabla")
    expect(tablePaginationMessage("en", "nav.label")).toBe("Table pagination")
  })

  it("leaves the placeholder untouched when no page is supplied", () => {
    expect(tablePaginationMessage("en", "nav.page")).toBe("Page {page}")
    expect(tablePaginationMessage("es", "nav.page", {})).toBe("Página {page}")
    expect(tablePaginationMessage("en", "nav.page", { other: 1 })).toBe("Page {page}")
  })

  it("falls back to the Spanish source for an unsupported locale", () => {
    expect(tablePaginationMessage("pt" as AppLocale, "nav.next")).toBe("Siguiente")
  })

  it("never ships a half-translated chrome", () => {
    for (const key of TABLE_PAGINATION_MESSAGE_KEYS) {
      for (const locale of ["es", "en"] as AppLocale[]) {
        const message = tablePaginationMessage(locale, key, { page: 2 })
        expect(message.trim().length, `${locale}:${key}`).toBeGreaterThan(0)
        expect(message, `${locale}:${key}`).not.toBe(key)
      }
    }
  })
})
