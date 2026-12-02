import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { Component } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter, Router } from "@angular/router"
import { RouterTestingHarness } from "@angular/router/testing"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { HotToastService } from "@ngxpert/hot-toast"
import { BehaviorSubject } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { provideFieldOperationsReads } from "../../../field-operations.providers"
import { StaffPage } from "./staff-page"

const api = "http://localhost:8080/api/personal"
const deadline = 4102444800000
const dto = (id = 7, name = "Nombre real", active = false) => ({
  idPersonal: id,
  nombre: name,
  documento: `DOC-${id}`,
  telefono: null,
  correo: null,
  idioma: "es",
  fechaIngreso: null,
  activo: active,
  idUsuario: null,
  disponibilidad: [],
  fechaCreacion: "2026-01-01T12:00:00-05:00"
})
const page = (records = [dto()], pagina = 0, tamanio = 20, totalElementos = 45) => {
  const count = Math.min(tamanio, Math.max(0, totalElementos - pagina * tamanio))
  const contenido = [...records]
  for (let i = records.length; i < count; i++)
    contenido.push(dto(100 + i, `Personal ${100 + i}`, true))
  return {
    contenido,
    pagina,
    tamanio,
    totalElementos,
    totalPaginas: Math.ceil(totalElementos / tamanio)
  }
}

@Component({ template: "" })
class NavigationTarget {}

interface DialogStub {
  open: (
    component: unknown,
    options?: { context?: { onSaved?: () => void; locale?: () => AppLocale } }
  ) => { open: boolean; close: () => void }
}

async function setup(
  options: { url?: string; dialog?: DialogStub; locale?: () => AppLocale } = {}
) {
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Caller", "caller@example.test", null, deadline, 19)
  )
  const success = vi.fn((message: string) => message)
  const scope = options.locale ? provideLocaleScope(() => () => options.locale!()) : []
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideFieldOperationsReads(),
      provideRouter([
        { path: "admin/staff", component: StaffPage, providers: scope },
        { path: "admin/staff/:id", component: NavigationTarget }
      ]),
      { provide: API_URL, useValue: "http://localhost:8080" },
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session.asObservable() } },
      { provide: HotToastService, useValue: { success } }
    ]
  })
  if (options.dialog) TestBed.overrideProvider(HlmDialogService, { useValue: options.dialog })
  const harness = await RouterTestingHarness.create()
  await TestBed.inject(Router).navigateByUrl(options.url ?? "/admin/staff")
  const settle = async () => {
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }
  await settle()
  const element = harness.routeNativeElement!
  const http = TestBed.inject(HttpTestingController)
  const request = (pagina = 0, tamanio = 20) =>
    http.expectOne(
      r =>
        r.url === api &&
        r.params.get("pagina") === String(pagina) &&
        r.params.get("tamanio") === String(tamanio)
    )
  const click = async (label: string) => {
    const button = [...element.querySelectorAll<HTMLButtonElement>("button")].find(
      item => item.getAttribute("aria-label") === label || item.textContent?.trim() === label
    )
    expect(button, label).toBeDefined()
    button!.click()
    await settle()
  }
  return { harness, element, http, request, settle, click, success }
}

afterEach(() => {
  try {
    TestBed.inject(HttpTestingController).verify()
  } finally {
    vi.restoreAllMocks()
  }
})

// T8/S1: the directory resolves its own copy from the session locale; supplied records stay literal.
describe("StaffPage localized directory copy", () => {
  it("renders the frame, controls and footer in the session locale", async () => {
    const s = await setup({ locale: () => "en", url: "/admin/staff" })
    expect(s.element.textContent).toContain("Loading staff…")
    expect(s.element.textContent).toContain("Unverified results")
    const frame = s.element.querySelector("app-catalog-frame")!
    const input = s.element.querySelector<HTMLInputElement>('input[type="search"]')!
    expect([...(input.labels ?? [])].map(item => item.textContent).join(" ")).toContain(
      "Search by name or document"
    )
    expect(input.getAttribute("placeholder")).toBe("Search by name or document…")
    const select = s.element.querySelector<HTMLSelectElement>("select")!
    expect([...select.options].map(option => option.textContent?.trim())).toEqual([
      "All",
      "Active",
      "Inactive"
    ])
    expect(
      [...(select.labels ?? [])]
        .map(item => item.textContent)
        .join(" ")
        .trim()
    ).toBe("Status")
    expect(
      s.element.querySelector("app-catalog-filters button.catalog-action-with-plus")?.textContent
    ).toContain("Create employee")
    s.request().flush(page())
    await s.settle()
    expect(frame.querySelector("h1")?.textContent).toContain("Field staff")
    expect(frame.textContent).toContain("Registered staff and their profiles")
    const headers = [...s.element.querySelectorAll("[catalogDesktop] th")].map(cell =>
      cell.textContent?.trim()
    )
    expect(headers).toEqual(["Name", "Document", "Email", "Phone", "Language", "Status", "Actions"])
    for (const selector of ["[catalogDesktop]", "[catalogMobile]"]) {
      const records = s.element.querySelector(selector)!
      // Supplied records stay literal in every locale.
      expect(records.textContent).toContain("Nombre real")
      expect(records.textContent).toContain("DOC-7")
      expect(records.textContent).toContain("es")
      expect(records.textContent).toContain("Not registered")
      expect(records.textContent).toContain("Inactive")
      expect(records.textContent).toContain("Active")
      const link = records.querySelector<HTMLAnchorElement>('a[href^="/admin/staff/7?"]')!
      expect(link.textContent?.trim()).toBe("View detail")
      expect(link.getAttribute("aria-label")).toBe("View detail for Nombre real")
    }
    expect(s.element.textContent).toContain("1–20 of 45 records")
    expect(s.element.textContent).not.toContain("Personal de campo")
    s.http.expectNone(() => true)
  })

  it("localizes the verified empty state", async () => {
    const empty = await setup({ locale: () => "en" })
    empty.request().flush(page([], 0, 20, 0))
    await empty.settle()
    expect(empty.element.textContent).toContain("No staff members")
    expect(empty.element.textContent).toContain("The server returned no staff for this query.")
    expect(empty.element.textContent).toContain("0–0 of 0 records")
  })

  it("localizes the out-of-range page state and its retry action", async () => {
    const s = await setup({ locale: () => "en", url: "/admin/staff?page=4&size=20" })
    s.request(4).flush(page([], 4, 5, 7))
    await s.settle()
    s.request(1, 5).flush(page([], 1, 5, 3))
    await s.settle()
    expect(s.element.textContent).toContain("This page has no records left")
    expect(s.element.textContent).toContain("The catalog changed. Choose another page or retry.")
    expect(s.element.textContent).toContain("Retry")
    expect(s.element.textContent).not.toContain("No hay personal")
  })

  it("localizes read failures and its retry without printing the server text", async () => {
    const s = await setup({ locale: () => "en" })
    s.request().flush({ mensaje: "RAW INTERNAL DETAIL" }, { status: 403, statusText: "Forbidden" })
    await s.settle()
    const alert = s.element.querySelector('[role="alert"]')!
    expect(alert.textContent).toContain("You do not have permission to view staff.")
    expect(alert.textContent).not.toContain("RAW INTERNAL DETAIL")
    expect(s.element.textContent).toContain("Unverified results")
    await s.click("Retry")
    s.request().flush(page())
    await s.settle()
    expect(s.element.textContent).toContain("Nombre real")
    s.http.expectNone(() => true)
  })

  it("emits the confirmed creation message in the session locale and hands the locale over", async () => {
    let confirmed: (() => void) | undefined
    let handed: (() => AppLocale) | undefined
    const s = await setup({
      locale: () => "en",
      dialog: {
        open: (_component, options) => {
          confirmed = options?.context?.onSaved
          handed = options?.context?.locale
          return { open: true, close: () => undefined }
        }
      }
    })
    s.request().flush(page())
    await s.settle()
    await s.click("Create employee")
    expect(confirmed).toBeTypeOf("function")
    // T8/S1: root overlays do not inherit the `/admin` scope, so the consumer hands it over.
    expect(handed).toBeTypeOf("function")
    expect(handed!()).toBe("en")
    confirmed!()
    await s.settle()
    s.request().flush(page([], 0, 20, 46))
    await s.settle()
    expect(s.success).toHaveBeenCalledExactlyOnceWith("Employee created")
    expect(s.element.textContent).toContain("1–20 of 46 records")
    s.http.expectNone(() => true)
  })
})
