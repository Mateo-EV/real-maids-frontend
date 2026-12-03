import { signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { describe, expect, it } from "vitest"
import { provideLocaleScope, SessionLanguage } from "@/app/core/i18n/locale-scope"
import { CatalogCombobox } from "./catalog-combobox"

/**
 * T9/S1-S2: this shared picker owns its reload/loading/paging copy and the defaults of the copy its
 * consumers may override. Inside a private shell it resolves that copy from the shell's
 * `LocaleScope`; outside one it keeps exactly the Spanish the application was authored in.
 */
async function setup(
  inputs: Record<string, unknown> = {},
  read?: () => SessionLanguage
): Promise<{
  fixture: ReturnType<typeof TestBed.createComponent<CatalogCombobox>>
  trigger: HTMLButtonElement
  open: () => Promise<HTMLElement>
  settle: () => Promise<void>
}> {
  TestBed.resetTestingModule()
  TestBed.configureTestingModule({
    providers: read ? [...provideLocaleScope(() => read)] : []
  })
  const fixture = TestBed.createComponent(CatalogCombobox)
  for (const [key, value] of Object.entries({
    id: "customer-choice",
    label: "Cliente",
    options: [
      { value: "007", label: "Ana" },
      { value: "42", label: "Bea" }
    ],
    ...inputs
  }))
    fixture.componentRef.setInput(key, value)
  fixture.detectChanges()
  const trigger = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>("button")!
  async function settle() {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  async function open() {
    trigger.click()
    await settle()
    return document.querySelector<HTMLElement>("hlm-combobox-content")!
  }
  return { fixture, trigger, open, settle }
}

const english = () => "en" as const

describe("CatalogCombobox system copy", () => {
  it("renders reload, loading, empty and paging copy in the active session locale", async () => {
    const { fixture, trigger, open, settle } = await setup({}, english)
    expect(trigger.textContent).toContain("Select an option")
    const panel = await open()
    const search = panel.querySelector<HTMLInputElement>('input[type="search"]')!
    expect(search.placeholder).toBe("Search…")
    const reload = [...panel.querySelectorAll("button")].find(
      button => button.getAttribute("aria-label") === "Reload options"
    )!
    expect(reload).toBeDefined()

    fixture.componentRef.setInput("options", [])
    fixture.componentRef.setInput("loading", true)
    fixture.componentRef.setInput("pageCount", 3)
    fixture.componentRef.setInput("page", 2)
    await settle()
    expect(panel.querySelector('[role="status"]')?.textContent).toContain("Loading options…")
    expect(panel.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe("Option pages")
    expect(panel.textContent).toContain("Page 2 of 3")
    const button = (text: string) =>
      Array.from(panel.querySelectorAll("button")).find(item => item.textContent?.trim() === text)!
    expect(button("Previous")).toBeDefined()
    expect(button("Next")).toBeDefined()

    fixture.componentRef.setInput("loading", false)
    await settle()
    expect(panel.textContent).toContain("No options on this page.")
  })

  it("keeps consumer-supplied copy exactly as passed in an English session", async () => {
    const { fixture, trigger, open, settle } = await setup(
      {
        placeholder: "Elige un cliente",
        emptyLabel: "Sin clientes en esta página",
        searchPlaceholder: "Buscar nombre…"
      },
      english
    )
    expect(trigger.textContent).toContain("Elige un cliente")
    const panel = await open()
    expect(panel.querySelector<HTMLInputElement>('input[type="search"]')!.placeholder).toBe(
      "Buscar nombre…"
    )
    fixture.componentRef.setInput("options", [])
    await settle()
    expect(panel.textContent).toContain("Sin clientes en esta página")
    expect(panel.textContent).not.toContain("No options on this page.")
    fixture.componentRef.setInput("errorLabel", "No se pudieron consultar los clientes")
    await settle()
    expect(panel.querySelector('[role="alert"]')?.textContent).toContain(
      "No se pudieron consultar los clientes"
    )
  })

  it("keeps the authored Spanish outside a private shell", async () => {
    const { fixture, open, settle } = await setup()
    const panel = await open()
    expect((fixture.nativeElement as HTMLElement).querySelector("button")!.textContent).toContain(
      "Selecciona una opción"
    )
    expect(panel.querySelector<HTMLInputElement>('input[type="search"]')!.placeholder).toBe(
      "Buscar…"
    )
    expect(
      [...panel.querySelectorAll("button")].some(
        button => button.getAttribute("aria-label") === "Recargar opciones"
      )
    ).toBe(true)
    expect(panel.querySelector('[role="group"]')).toBeNull()

    fixture.componentRef.setInput("options", [])
    fixture.componentRef.setInput("loading", true)
    fixture.componentRef.setInput("pageCount", 1)
    await settle()
    expect(panel.querySelector('[role="status"]')?.textContent).toContain("Cargando opciones…")
    expect(panel.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe(
      "Páginas de opciones"
    )
    expect(panel.textContent).toContain("Página 1 de 1")
    const button = (text: string) =>
      Array.from(panel.querySelectorAll("button")).find(item => item.textContent?.trim() === text)!
    expect(button("Anterior")).toBeDefined()
    expect(button("Siguiente")).toBeDefined()
    fixture.componentRef.setInput("loading", false)
    await settle()
    expect(panel.textContent).toContain("Sin opciones en esta página.")
  })

  it("re-renders the open panel when the confirmed session locale changes", async () => {
    const locale = signal<SessionLanguage>("es")
    const { open, settle } = await setup({}, () => locale())
    const panel = await open()
    expect(
      [...panel.querySelectorAll("button")].some(
        button => button.getAttribute("aria-label") === "Recargar opciones"
      )
    ).toBe(true)
    locale.set("en")
    await settle()
    expect(
      [...panel.querySelectorAll("button")].some(
        button => button.getAttribute("aria-label") === "Reload options"
      )
    ).toBe(true)
  })

  it("renders a handed-over locale instead of the inherited scope", async () => {
    // A root-created overlay never reaches the shell scope; its consumer hands its reading over.
    const { fixture, trigger, open, settle } = await setup({ locale: "en" })
    expect(trigger.textContent).toContain("Select an option")
    const panel = await open()
    const reload = () =>
      [...panel.querySelectorAll("button")]
        .map(button => button.getAttribute("aria-label"))
        .find(label => label === "Reload options" || label === "Recargar opciones")
    expect(reload()).toBe("Reload options")
    expect(panel.querySelector<HTMLInputElement>('input[type="search"]')!.placeholder).toBe(
      "Search…"
    )
    fixture.componentRef.setInput("pageCount", 2)
    await settle()
    expect(panel.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe("Option pages")
    expect(panel.textContent).toContain("Page 1 of 2")
  })

  it("lets the handed-over locale win over the inherited one and restores it when removed", async () => {
    const { fixture, open, settle } = await setup({ locale: "es" }, english)
    const panel = await open()
    const reload = () =>
      [...panel.querySelectorAll("button")]
        .map(button => button.getAttribute("aria-label"))
        .find(label => label === "Reload options" || label === "Recargar opciones")
    expect(reload()).toBe("Recargar opciones")
    fixture.componentRef.setInput("locale", "en")
    await settle()
    expect(reload()).toBe("Reload options")
    // The override stays optional: removing it hands the copy back to the inherited scope.
    fixture.componentRef.setInput("locale", undefined)
    await settle()
    expect(reload()).toBe("Reload options")
  })
})
