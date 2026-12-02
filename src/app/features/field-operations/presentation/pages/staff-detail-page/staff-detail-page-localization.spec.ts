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
import { StaffDetailPage } from "./staff-detail-page"

@Component({ selector: "app-staff-localization-probe", template: "" })
class StaffDirectoryProbe {}

const api = "http://localhost:8080/api/personal"
const deadline = 4102444800000
const profile = (overrides: Record<string, unknown> = {}) => ({
  idPersonal: 7,
  nombre: "Perfil literal",
  documento: "DOC-7",
  telefono: "999 888 777",
  correo: "ficha@example.test",
  idioma: "es",
  fechaIngreso: "2024-02-29",
  activo: false,
  idUsuario: 19,
  correoUsuario: "colaboradora@example.test",
  disponibilidad: [
    { dia: "VIERNES", horaInicio: "08:15:30.123456789", horaFin: "17:45" },
    { dia: "LUNES", horaInicio: "09:00", horaFin: "12:00" }
  ],
  fechaCreacion: "2026-01-01T12:00:00-05:00",
  ...overrides
})

interface DialogStub {
  open: (
    component: unknown,
    options?: { context?: { onSaved?: () => void; locale?: () => AppLocale } }
  ) => { open: boolean; close: () => void }
}

async function setup(
  options: {
    url?: string
    dto?: Record<string, unknown>
    dialog?: DialogStub
    locale?: () => AppLocale
  } = {}
) {
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Caller", "caller@example.test", null, deadline, 19)
  )
  const success = vi.fn((message: string) => message)
  const scope = options.locale ? provideLocaleScope(() => () => options.locale!()) : []
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: "admin/staff", component: StaffDirectoryProbe },
        { path: "admin/staff/:id", component: StaffDetailPage, providers: scope }
      ]),
      provideFieldOperationsReads(),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: API_URL, useValue: "http://localhost:8080" },
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session.asObservable() } },
      { provide: HotToastService, useValue: { success } }
    ]
  })
  if (options.dialog) TestBed.overrideProvider(HlmDialogService, { useValue: options.dialog })
  const http = TestBed.inject(HttpTestingController)
  const harness = await RouterTestingHarness.create()
  await TestBed.inject(Router).navigateByUrl(options.url ?? "/admin/staff/7")
  const settle = async () => {
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }
  await settle()
  const element = () => harness.routeNativeElement!
  const respond = async () => {
    const request = http.expectOne(`${api}/7`)
    expect(request.request.method).toBe("GET")
    request.flush(options.dto ?? profile())
    await settle()
  }
  return { http, harness, settle, element, respond, success }
}

afterEach(() => {
  try {
    TestBed.inject(HttpTestingController).verify()
  } finally {
    vi.restoreAllMocks()
  }
})

// T8/S1: the profile resolves its own copy from the session locale; supplied values stay literal.
describe("StaffDetailPage localized profile copy", () => {
  it("renders the frame, the record labels and the section copy in the session locale", async () => {
    const app = await setup({ locale: () => "en" })
    expect(app.element().textContent).toContain("Loading profile…")
    await app.respond()
    const text = app.element().textContent ?? ""
    expect(app.element().querySelector('a[href^="/admin/staff"]')?.textContent).toContain(
      "Back to staff"
    )
    expect(text).toContain("Registered profile and weekly restrictions.")
    expect(text).toContain("Edit")
    expect(text).toContain("Refresh profile")
    expect(text).toContain("Inactive")
    const labels = [...app.element().querySelectorAll("dt")].map(item => item.textContent?.trim())
    for (const label of [
      "Staff ID",
      "Document",
      "Phone",
      "Email",
      "Language",
      "Hire date",
      "Created (UTC)",
      "Start",
      "End"
    ])
      expect(labels).toContain(label)
    for (const supplied of [
      "Perfil literal",
      "DOC-7",
      "999 888 777",
      "ficha@example.test",
      "2024-02-29",
      "08:15:30.123456789",
      "17:45"
    ])
      expect(text).toContain(supplied)
    expect(text).toContain("Access account")
    expect(text).toContain("Active access account")
    expect(text).toContain("colaboradora@example.test")
    expect(text).toContain("Weekly availability")
    expect(text).toContain("Registered weekly hours")
    expect(text).not.toContain("Perfil de personal")
    expect(text).not.toContain("Disponibilidad semanal")
    app.http.expectNone(() => true)
  })

  it("localizes the access absence and the empty weekly restriction", async () => {
    const app = await setup({
      locale: () => "en",
      dto: profile({
        idUsuario: null,
        correoUsuario: null,
        disponibilidad: [],
        fechaIngreso: null,
        telefono: null,
        correo: null
      })
    })
    await app.respond()
    const text = app.element().textContent ?? ""
    expect(text).toContain("No access account")
    expect(text).toContain("This record has no active access")
    expect(text).toContain("No weekly restriction registered")
    expect(text).toContain("Assignment and schedule conflicts are validated on the server.")
    expect(text).toContain("Not registered")
    expect(text).not.toContain("Sin cuenta de acceso")
    app.http.expectNone(() => true)
  })

  it("localizes the definitive absence without offering a retry", async () => {
    const missing = await setup({ locale: () => "en" })
    missing.http
      .expectOne(`${api}/7`)
      .flush({ mensaje: "private backend detail" }, { status: 404, statusText: "Not Found" })
    await missing.settle()
    const text = missing.element().textContent ?? ""
    expect(text).toContain("The staff profile was not found.")
    expect(text).toContain("The profile is not available to this session or no longer exists.")
    expect(text).not.toContain("private backend detail")
    expect(text).not.toContain("Retry")
  })

  it("localizes the retryable failure without printing server text", async () => {
    const denied = await setup({ locale: () => "en" })
    denied.http
      .expectOne(`${api}/7`)
      .flush({ mensaje: "private denial" }, { status: 403, statusText: "Forbidden" })
    await denied.settle()
    expect(denied.element().querySelector('[role="alert"]')?.textContent).toContain(
      "You do not have permission to view this profile."
    )
    expect(denied.element().textContent).toContain("Retry")
    expect(denied.element().textContent).not.toContain("private denial")
  })

  it("emits the confirmed update message in the session locale and hands the locale over", async () => {
    let confirmed: (() => void) | undefined
    let handed: (() => AppLocale) | undefined
    const app = await setup({
      locale: () => "en",
      dialog: {
        open: (_component, options) => {
          confirmed = options?.context?.onSaved
          handed = options?.context?.locale
          return { open: true, close: () => undefined }
        }
      }
    })
    await app.respond()
    const edit = [...app.element().querySelectorAll<HTMLButtonElement>("button")].find(
      button => button.textContent?.trim() === "Edit"
    )!
    edit.click()
    await app.settle()
    expect(handed!()).toBe("en")
    confirmed!()
    await app.settle()
    app.http.expectOne(`${api}/7`).flush(profile())
    await app.settle()
    expect(app.success).toHaveBeenCalledExactlyOnceWith("Employee updated")
    app.http.expectNone(() => true)
  })
})
