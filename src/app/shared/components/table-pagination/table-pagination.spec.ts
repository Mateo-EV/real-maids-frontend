import { signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter } from "@angular/router"
import { describe, expect, it, vi } from "vitest"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { TablePagination } from "./table-pagination"

function setup(page = 25, count = 50) {
  TestBed.configureTestingModule({ imports: [TablePagination], providers: [provideRouter([])] })
  const fixture = TestBed.createComponent(TablePagination)
  fixture.componentRef.setInput("currentPage", page)
  fixture.componentRef.setInput("pageCount", count)
  fixture.componentRef.setInput("label", "Paginación de usuarios")
  fixture.detectChanges()
  const element = fixture.nativeElement as HTMLElement
  const emitted = vi.fn()
  fixture.componentInstance.pageSelected.subscribe(emitted)
  const button = (name: string) =>
    element.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!
  return { fixture, element, emitted, button }
}

/**
 * T9/S1 — the shared pagination chrome follows the locale scope of the private experience it is
 * rendered in, and keeps the authored Spanish copy when no verified session scope is installed
 * (`/staff`, `/login`, the public landing and any consumer without `LocaleScope`). The caller's own
 * `label` stays exactly as supplied: it is page copy, not chrome.
 */
function localized(
  locale: () => "es" | "en",
  options: { page?: number; count?: number; label?: string } = {}
) {
  TestBed.configureTestingModule({
    imports: [TablePagination],
    providers: [provideRouter([]), provideLocaleScope(() => locale)]
  })
  const fixture = TestBed.createComponent(TablePagination)
  fixture.componentRef.setInput("currentPage", options.page ?? 25)
  fixture.componentRef.setInput("pageCount", options.count ?? 50)
  if (options.label !== undefined) fixture.componentRef.setInput("label", options.label)
  fixture.detectChanges()
  const element = fixture.nativeElement as HTMLElement
  const emitted = vi.fn()
  fixture.componentInstance.pageSelected.subscribe(emitted)
  const button = (name: string) =>
    element.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)
  const navLabel = () => element.querySelector("nav")?.getAttribute("aria-label")
  const ellipses = () =>
    Array.from(element.querySelectorAll("hlm-pagination-ellipsis")).map(node =>
      node.textContent?.trim()
    )
  return { fixture, element, emitted, button, navLabel, ellipses }
}

describe("TablePagination in the session locale", () => {
  it("renders the chrome in English when the private scope is English", () => {
    const { element, button, navLabel, ellipses } = localized(() => "en")
    expect(navLabel()).toBe("Table pagination")
    expect(button("Previous page")?.textContent?.trim()).toBe("Previous")
    expect(button("Next page")?.textContent?.trim()).toBe("Next")
    expect(button("Page 25")?.getAttribute("aria-current")).toBe("page")
    expect(
      Array.from(element.querySelectorAll('button[aria-label^="Page "]')).map(node =>
        node.getAttribute("aria-label")
      )
    ).toEqual(["Page 1", "Page 24", "Page 25", "Page 26", "Page 50"])
    expect(ellipses()).toEqual(["More pages", "More pages"])
    expect(element.textContent).not.toMatch(/Anterior|Siguiente|Más páginas|Paginación/)
  })

  it("keeps the authored Spanish chrome when no private scope is installed", () => {
    TestBed.configureTestingModule({ imports: [TablePagination], providers: [provideRouter([])] })
    const fixture = TestBed.createComponent(TablePagination)
    fixture.componentRef.setInput("currentPage", 25)
    fixture.componentRef.setInput("pageCount", 50)
    fixture.detectChanges()
    const element = fixture.nativeElement as HTMLElement
    expect(element.querySelector("nav")?.getAttribute("aria-label")).toBe("Paginación de tabla")
    expect(
      element.querySelector<HTMLButtonElement>('button[aria-label="Página anterior"]')?.textContent
    ).toContain("Anterior")
    expect(
      element.querySelector<HTMLButtonElement>('button[aria-label="Página siguiente"]')?.textContent
    ).toContain("Siguiente")
    expect(
      element.querySelector<HTMLButtonElement>('button[aria-label="Página 25"]')
    ).not.toBeNull()
    for (const ellipsis of element.querySelectorAll("hlm-pagination-ellipsis")) {
      expect(ellipsis.textContent).toContain("Más páginas")
    }
  })

  it("re-renders the chrome when the confirmed session language changes", () => {
    const language = signal<"es" | "en">("es")
    const { fixture, element, button, navLabel } = localized(() => language())
    expect(navLabel()).toBe("Paginación de tabla")
    expect(button("Página siguiente")?.textContent?.trim()).toBe("Siguiente")

    language.set("en")
    fixture.detectChanges()
    expect(navLabel()).toBe("Table pagination")
    expect(button("Next page")?.textContent?.trim()).toBe("Next")
    expect(button("Page 25")?.getAttribute("aria-current")).toBe("page")

    language.set("es")
    fixture.detectChanges()
    expect(navLabel()).toBe("Paginación de tabla")
    expect(button("Página anterior")?.textContent?.trim()).toBe("Anterior")
    expect(element.querySelectorAll('[aria-current="page"]')).toHaveLength(1)
  })

  it("keeps the caller's own Spanish label in the English locale", () => {
    expect(localized(() => "en", { label: "Paginación de usuarios" }).navLabel()).toBe(
      "Paginación de usuarios"
    )
  })

  it("keeps the caller's own English label in the Spanish locale", () => {
    expect(localized(() => "es", { label: "User pagination" }).navLabel()).toBe("User pagination")
  })

  it("keeps the caller's label while only the chrome changes locale", () => {
    const language = signal<"es" | "en">("es")
    const { fixture, button, navLabel } = localized(() => language(), {
      label: "Paginación de usuarios"
    })
    expect(navLabel()).toBe("Paginación de usuarios")
    language.set("en")
    fixture.detectChanges()
    expect(navLabel()).toBe("Paginación de usuarios")
    expect(button("Next page")?.textContent?.trim()).toBe("Next")
  })

  it("keeps boundaries, controls and selection emissions unchanged in English", () => {
    const { fixture, element, button, emitted } = localized(() => "en", { page: 1, count: 1 })
    expect(button("Previous page")?.disabled).toBe(true)
    expect(button("Next page")?.disabled).toBe(true)
    button("Previous page")?.click()
    button("Next page")?.click()
    expect(emitted).not.toHaveBeenCalled()
    fixture.componentRef.setInput("currentPage", 25)
    fixture.componentRef.setInput("pageCount", 50)
    fixture.detectChanges()
    button("Next page")?.click()
    expect(emitted).toHaveBeenCalledExactlyOnceWith(26)
    fixture.componentRef.setInput("disabled", true)
    fixture.detectChanges()
    for (const control of element.querySelectorAll<HTMLButtonElement>("button")) {
      expect(control.disabled).toBe(true)
    }
  })
})

describe("TablePagination", () => {
  it("renders named native navigation, selected page and noninteractive ellipses", () => {
    const { element, button, emitted } = setup()
    expect(element.querySelector('nav[aria-label="Paginación de usuarios"]')).not.toBeNull()
    expect(
      Array.from(
        element.querySelectorAll(
          'button[aria-label^="Página "]:not([aria-label="Página anterior"]):not([aria-label="Página siguiente"])'
        )
      ).map(node => node.textContent?.trim())
    ).toEqual(["1", "24", "25", "26", "50"])
    expect(button("Página 25").getAttribute("aria-current")).toBe("page")
    expect(element.querySelectorAll('[aria-current="page"]')).toHaveLength(1)
    expect(element.querySelectorAll("a")).toHaveLength(0)
    const ellipses = element.querySelectorAll("hlm-pagination-ellipsis")
    expect(ellipses).toHaveLength(2)
    for (const ellipsis of ellipses) {
      expect(ellipsis.querySelector("button, a, [tabindex]")).toBeNull()
      expect(ellipsis.textContent).toContain("Más páginas")
    }
    button("Página 26").click()
    expect(emitted).toHaveBeenCalledExactlyOnceWith(26)
    expect(button("Página 25").getAttribute("aria-current")).toBe("page")
    expect(element.querySelector("ul")?.classList.contains("flex-wrap")).toBe(true)
  })

  it("emits previous and next selections without owning current-page state", () => {
    const { button, emitted } = setup()
    button("Página anterior").click()
    button("Página siguiente").click()
    expect(emitted.mock.calls).toEqual([[24], [26]])
  })

  it.each([
    [1, 50],
    [50, 50],
    [1, 1]
  ])("disables boundary navigation on page %s of %s", (page, count) => {
    const { button, emitted } = setup(page, count)
    expect(button("Página anterior").disabled).toBe(page === 1)
    expect(button("Página siguiente").disabled).toBe(page === count)
    if (page === 1) button("Página anterior").click()
    if (page === count) button("Página siguiente").click()
    expect(emitted).not.toHaveBeenCalled()
  })

  it("shows all short-list pages and bounds controls for huge counts", () => {
    const { fixture, element } = setup(4, 7)
    expect(element.querySelectorAll("button")).toHaveLength(9)
    expect(element.querySelectorAll("hlm-pagination-ellipsis")).toHaveLength(0)
    fixture.componentRef.setInput("pageCount", Number.MAX_SAFE_INTEGER)
    fixture.componentRef.setInput("currentPage", 1000000)
    fixture.detectChanges()
    expect(element.querySelectorAll("li").length).toBeLessThanOrEqual(9)
    expect(element.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe("1000000")
  })

  it("rejects synthetic selection events at boundaries and while disabled", () => {
    const { fixture, button, emitted } = setup(1, 1)
    button("Página anterior").dispatchEvent(new MouseEvent("click"))
    button("Página siguiente").dispatchEvent(new MouseEvent("click"))
    fixture.componentRef.setInput("disabled", true)
    fixture.detectChanges()
    button("Página 1").dispatchEvent(new MouseEvent("click"))
    expect(emitted).not.toHaveBeenCalled()
  })

  it("disables every selection while pending and updates when inputs change", () => {
    const { fixture, element, button, emitted } = setup()
    fixture.componentRef.setInput("disabled", true)
    fixture.detectChanges()
    for (const control of element.querySelectorAll<HTMLButtonElement>("button")) {
      expect(control.disabled).toBe(true)
      control.click()
    }
    expect(emitted).not.toHaveBeenCalled()
    fixture.componentRef.setInput("disabled", false)
    fixture.componentRef.setInput("currentPage", 50)
    fixture.detectChanges()
    expect(button("Página 50").getAttribute("aria-current")).toBe("page")
    expect(button("Página siguiente").disabled).toBe(true)
    button("Página 49").click()
    expect(emitted).toHaveBeenCalledExactlyOnceWith(49)
  })
})
