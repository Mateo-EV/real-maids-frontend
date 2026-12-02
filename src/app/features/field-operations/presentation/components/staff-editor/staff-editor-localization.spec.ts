import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { Component, DestroyRef, inject, Signal, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { BehaviorSubject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AppLocale } from "@/app/core/i18n/locale"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { provideFieldOperationsReads } from "../../../field-operations.providers"
import { staffDto } from "../../../infrastructure/source/field-staff-http.validation"
import { StaffEditor } from "./staff-editor"

const api = "http://localhost:8080/api/personal"
const deadline = 4102444800000
const record = (overrides: Record<string, unknown> = {}) =>
  staffDto({
    idPersonal: 7,
    nombre: "Colaboradora Verificada",
    documento: "DOC-7",
    telefono: null,
    correo: "ficha@example.test",
    idioma: "es",
    fechaIngreso: null,
    activo: true,
    idUsuario: 31,
    correoUsuario: "activa@example.test",
    disponibilidad: [],
    fechaCreacion: "2026-01-01T12:00:00Z",
    ...overrides
  })

@Component({ selector: "app-staff-editor-host", template: "" })
class EditorHost {
  private readonly dialogs = inject(HlmDialogService)
  private readonly destroyRef = inject(DestroyRef)
  readonly saved = vi.fn()

  open(locale: Signal<AppLocale> | undefined, staff = null as ReturnType<typeof record> | null) {
    this.dialogs.open(StaffEditor, {
      context: { staff, owner: this.destroyRef, onSaved: this.saved, locale },
      showCloseButton: false,
      disableClose: true
    })
  }
}

function setup() {
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Caller", "caller@example.test", null, deadline, 19)
  )
  TestBed.configureTestingModule({
    imports: [EditorHost],
    providers: [
      provideFieldOperationsReads(),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: API_URL, useValue: "http://localhost:8080" },
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session.asObservable() } }
    ]
  })
  const http = TestBed.inject(HttpTestingController)
  const fixture = TestBed.createComponent(EditorHost)
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const open = async (
    locale?: Signal<AppLocale>,
    staff: ReturnType<typeof record> | null = null
  ) => {
    fixture.componentInstance.open(locale, staff)
    await settle()
  }
  const dialog = () => document.querySelector<HTMLElement>("app-staff-editor")!
  const control = <T extends HTMLElement>(selector: string) => dialog().querySelector<T>(selector)!
  const fill = async (selector: string, value: string) => {
    const input = control<HTMLInputElement>(selector)
    input.value = value
    input.dispatchEvent(new Event("input", { bubbles: true }))
    input.dispatchEvent(new Event("blur"))
    await settle()
  }
  const submit = async () => {
    dialog()
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await settle()
  }
  const button = (label: string) =>
    [...dialog().querySelectorAll<HTMLButtonElement>("button")].find(
      item => item.textContent?.trim() === label || item.getAttribute("aria-label") === label
    )
  return { http, fixture, settle, open, dialog, control, fill, submit, button }
}

beforeEach(() => {
  document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
})
afterEach(() => {
  vi.restoreAllMocks()
  try {
    TestBed.inject(HttpTestingController).verify()
  } finally {
    document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
  }
})

// T8/S1: the employee editor is created by the root dialog service, so the consumer hands the
// reactive locale over; without it the authored Spanish is kept.
describe("StaffEditor localized dialog copy", () => {
  it("renders the create form in the language the page hands over", async () => {
    const s = setup()
    await s.open(signal<AppLocale>("en"))
    const text = s.dialog().textContent ?? ""
    expect(text).toContain("Create employee")
    expect(text).toContain(
      "Register the employee record and, when applicable, their access account."
    )
    expect(text).toContain("Employee data")
    expect(text).toContain("Name (required)")
    expect(text).toContain("Document (required)")
    expect(text).toContain("Phone (optional)")
    expect(text).toContain("Email (optional)")
    expect(text).toContain("Language (required)")
    expect(text).toContain("Hire date (optional)")
    expect(text).toContain("Up to 150 characters. Leading and trailing spaces are ignored.")
    expect(text).toContain("Cancel")
    expect(text).toContain("Access account")
    expect(text).toContain("Current account state: no access account.")
    expect(s.button("Create employee")).toBeDefined()
    expect(text).not.toContain("Crear empleado")
    expect(text).not.toContain("Fecha de ingreso")
    // Each language option names itself; it is not interface copy.
    expect(
      [...s.control<HTMLSelectElement>("#staff-language").options].map(option =>
        option.textContent?.trim()
      )
    ).toEqual(["Español", "Inglés"])
  })

  it("renders the edit form with the captured record literal in the applied language", async () => {
    const s = setup()
    await s.open(signal<AppLocale>("en"), record())
    const text = s.dialog().textContent ?? ""
    expect(text).toContain("Edit employee")
    expect(text).toContain("Colaboradora Verificada")
    expect(text).toContain("Current account state: active.")
    expect(text).toContain("Keep the access account active")
    expect(text).toContain("Save employee")
    expect(text).not.toContain("Editar empleado")
    expect(s.control<HTMLInputElement>("#staff-name").value).toBe("Colaboradora Verificada")
  })

  it("resolves validation copy in the applied language and re-renders it on a locale change", async () => {
    const s = setup()
    const locale = signal<AppLocale>("en")
    await s.open(locale)
    await s.submit()
    expect(s.dialog().textContent).toContain("Enter the name.")
    expect(s.dialog().textContent).toContain("Enter the document.")
    expect(s.dialog().textContent).not.toContain("Ingresa el nombre.")
    // A confirmed language change re-renders the open dialog; the message is not frozen.
    locale.set("es")
    await s.settle()
    expect(s.dialog().textContent).toContain("Ingresa el nombre.")
    expect(s.dialog().textContent).not.toContain("Enter the name.")
    s.http.expectNone(() => true)
  })

  it("maps a general write failure to the applied language without printing server text", async () => {
    const s = setup()
    await s.open(signal<AppLocale>("en"))
    await s.fill("#staff-name", "Colaboradora Nueva")
    await s.fill("#staff-document", "DOC-9")
    await s.submit()
    s.http
      .expectOne(api)
      .flush({ mensaje: "RAW INTERNAL DETAIL" }, { status: 403, statusText: "Forbidden" })
    await s.settle()
    const alert = s.control("div[role='alert']")
    expect(alert.textContent).toContain("The save did not complete")
    expect(alert.textContent).toContain("You do not have permission to perform this operation.")
    expect(alert.textContent).not.toContain("RAW INTERNAL DETAIL")
  })

  it("binds the reserved email marker to its input in the applied language", async () => {
    const s = setup()
    await s.open(signal<AppLocale>("en"))
    await s.fill("#staff-name", "Colaboradora Nueva")
    await s.fill("#staff-document", "DOC-9")
    await s.fill("#staff-email", "repetido@example.test")
    await s.submit()
    s.http
      .expectOne(api)
      .flush({ errores: { correo: "EMAIL_RESERVED" } }, { status: 409, statusText: "Conflict" })
    await s.settle()
    expect(s.control("#staff-email-account-error").textContent).toContain(
      "The email already belongs to another record or account, even if inactive."
    )
    expect(s.control<HTMLInputElement>("#staff-name").value).toBe("Colaboradora Nueva")
    expect(s.dialog().querySelector("div[role='alert']")).toBeNull()
  })
})
