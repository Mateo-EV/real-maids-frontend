import { DialogRef as CdkDialogRef } from "@angular/cdk/dialog"
import { getDebugNode, PLATFORM_ID, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter } from "@angular/router"
import { BehaviorSubject, Observable, of, Subject } from "rxjs"
import { CheckLeadEmailParams, LeadEmailCheck } from "../../../domain/params/lead-email.params"
import { afterEach, describe, expect, it, vi } from "vitest"
import { HotToastService } from "@ngxpert/hot-toast"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { Result } from "@/app/shared/utils/result"
import * as Actions from "../../../application/use-cases/acquisition.use-cases"
import { Lead } from "../../../domain/entities/lead.entity"
import { LeadOrigin } from "../../../domain/entities/lead-origin.entity"
import { FunnelStage } from "../../../domain/entities/funnel-stage.entity"
import { CustomerError } from "../../../domain/errors/customer.error"
import { LeadsPage } from "../../pages/leads-page/leads-page"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"

const origin = LeadOrigin.create(11, "Origen real", null, false)
const stage = FunnelStage.create(12, "Etapa real", 9, true)
const lead = Lead.create(7, 11, 12, "Prospecto", null, null, null, null, false, new Date(0), null)
async function setup(
  server = false,
  emailRead: (
    params: CheckLeadEmailParams
  ) => Observable<Result<LeadEmailCheck, CustomerError>> = () =>
    of(Result.success({ customerExists: false, leadExists: false })),
  locale?: () => "es" | "en"
) {
  const response = new Subject<Result<Lead, CustomerError>>()
  const origins: Subject<Result<readonly LeadOrigin[], CustomerError>>[] = []
  const stages: Subject<Result<readonly FunnelStage[], CustomerError>>[] = []
  const catalog = <T>(requests: Subject<Result<readonly T[], CustomerError>>[]) =>
    vi.fn(() => {
      const request = new Subject<Result<readonly T[], CustomerError>>()
      requests.push(request)
      return request
    })
  const readOrigins = catalog(origins),
    readStages = catalog(stages)
  const create = vi.fn(() => response),
    success = vi.fn()
  const list = vi.fn(() => of(Result.success({ items: [lead], total: 45, offset: 5, limit: 5 })))
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Test", "test@example.test", null, Date.now() + 600000, 7)
  )
  TestBed.configureTestingModule({
    imports: [LeadsPage],
    providers: [
      provideRouter([]),
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      { provide: HotToastService, useValue: { success } },
      { provide: Actions.ListLeadsUseCase, useValue: { execute: list } },
      { provide: Actions.CheckLeadEmailUseCase, useValue: { execute: emailRead } },
      { provide: Actions.ListLeadOriginsUseCase, useValue: { execute: readOrigins } },
      { provide: Actions.ListFunnelStagesUseCase, useValue: { execute: readStages } },
      { provide: Actions.CreateLeadUseCase, useValue: { execute: create } },
      ...(locale ? provideLocaleScope(() => locale) : []),
      ...(server ? [{ provide: PLATFORM_ID, useValue: "server" }] : [])
    ]
  })
  const fixture = TestBed.createComponent(LeadsPage),
    root = fixture.nativeElement as HTMLElement
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const dialog = () => document.querySelector<HTMLElement>("app-lead-editor")!
  const click = async (label: string, within: ParentNode = root) => {
    const button = [...within.querySelectorAll<HTMLButtonElement>("button")].find(
      b => b.textContent?.trim() === label
    )
    expect(button, label).toBeDefined()
    button!.click()
    await settle()
  }
  const fill = async (field: string, value: string) => {
    const input = dialog().querySelector<HTMLInputElement | HTMLSelectElement>(`#lead-${field}`)!
    input.value = value
    input.dispatchEvent(
      new Event(input.tagName === "SELECT" ? "change" : "input", { bubbles: true })
    )
    input.dispatchEvent(new Event("blur"))
    await settle()
  }
  const submit = async () => {
    dialog()
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await settle()
  }
  const catalogs = async () => {
    origins.at(-1)!.next(Result.success([origin]))
    origins.at(-1)!.complete()
    stages.at(-1)!.next(Result.success([stage]))
    stages.at(-1)!.complete()
    await settle()
  }
  const valid = async () => {
    await catalogs()
    await fill("originId", "11")
    await fill("stageId", "12")
    await fill("name", " Nuevo ")
  }
  const overlay = () => getDebugNode(dialog())!.injector.get(CdkDialogRef).overlayRef
  await settle()
  return {
    fixture,
    root,
    dialog,
    click,
    fill,
    submit,
    settle,
    catalogs,
    valid,
    overlay,
    response,
    create,
    success,
    list,
    session,
    origins,
    stages,
    readOrigins,
    readStages
  }
}
afterEach(() => vi.restoreAllMocks())
describe("WP6 lead creation through inbox", () => {
  it("blocks creation with one compact inline error for customer and other-lead matches", async () => {
    const lookup = vi.fn(() => of(Result.success({ customerExists: true, leadExists: true })))
    const s = await setup(false, lookup)
    await s.click("Crear prospecto")
    await s.valid()
    await s.fill("email", " ANA@example.test ")
    expect(lookup).toHaveBeenCalledExactlyOnceWith({ email: "ANA@example.test" })
    const conflict = s.dialog().querySelector("#lead-email-conflict")!
    expect(conflict.textContent).toContain(
      "Este correo ya está registrado en un cliente y en otro prospecto."
    )
    expect(conflict.classList.contains("text-destructive")).toBe(true)
    expect(s.dialog().querySelector("[hlmAlertTitle]")).toBeNull()
    const email = s.dialog().querySelector<HTMLInputElement>("#lead-email")!
    expect(email.getAttribute("aria-invalid")).toBe("true")
    expect(s.dialog().querySelector("#lead-email-check")!.getAttribute("aria-live")).toBe("polite")
    expect(s.dialog().querySelector<HTMLButtonElement>("button[type=submit]")!.disabled).toBe(true)
    await s.submit()
    expect(s.create).not.toHaveBeenCalled()
    expect(s.success).not.toHaveBeenCalled()
  })
  it("verifies an unchecked email before dispatching so a duplicate cannot be saved", async () => {
    const lookup = vi.fn(() => of(Result.success({ customerExists: false, leadExists: true })))
    const s = await setup(false, lookup)
    await s.click("Crear prospecto")
    await s.valid()
    const input = s.dialog().querySelector<HTMLInputElement>("#lead-email")!
    input.value = "ana@example.test"
    input.dispatchEvent(new Event("input", { bubbles: true }))
    await s.settle()
    expect(lookup).not.toHaveBeenCalled()
    await s.submit()
    await s.settle()
    expect(lookup).toHaveBeenCalledExactlyOnceWith({ email: "ana@example.test" })
    expect(s.create).not.toHaveBeenCalled()
    expect(s.dialog().textContent).toContain("Otro prospecto ya usa este correo.")
  })
  it("cancels and hides previous checks as soon as the email changes and on dialog destruction", async () => {
    const old = new Subject<Result<LeadEmailCheck, CustomerError>>()
    const lookup = vi.fn(() => old)
    const s = await setup(false, lookup)
    await s.click("Crear prospecto")
    await s.fill("email", "old@example.test")
    expect(old.observed).toBe(true)
    const input = s.dialog().querySelector<HTMLInputElement>("#lead-email")!
    input.value = "new@example.test"
    input.dispatchEvent(new Event("input", { bubbles: true }))
    await s.settle()
    expect(old.observed).toBe(false)
    expect(s.dialog().textContent).not.toContain("Comprobando coincidencias")
    old.next(Result.success({ customerExists: true, leadExists: true }))
    expect(s.dialog().querySelector("#lead-email-conflict")).toBeNull()
    input.dispatchEvent(new Event("blur"))
    await s.settle()
    expect(old.observed).toBe(true)
    s.fixture.destroy()
    expect(old.observed).toBe(false)
  })
  it("keeps lookup failure advisory, supports explicit retry and skips malformed or absent emails", async () => {
    const lookup = vi.fn(() => of(Result.failure<CustomerError>(new CustomerError("NETWORK"))))
    const s = await setup(false, lookup)
    await s.click("Crear prospecto")
    await s.valid()
    await s.fill("email", "bad")
    await s.fill("email", "")
    expect(lookup).not.toHaveBeenCalled()
    await s.fill("email", "ana@example.test")
    expect(s.dialog().textContent).toContain("No se pudieron comprobar")
    await s.click("Reintentar comprobación de correo", s.dialog())
    expect(lookup).toHaveBeenCalledTimes(2)
    await s.submit()
    expect(s.create).toHaveBeenCalledTimes(1)
  })
  it("keeps actions outside the scrolling form body within a viewport-bounded editor", async () => {
    const s = await setup()
    await s.click("Crear prospecto")
    const editor = s.dialog()
    expect(editor.classList.contains("max-h-[calc(100dvh-4rem)]")).toBe(true)
    const body = editor.querySelector("[data-lead-editor-body]")!
    expect(body.classList.contains("overflow-y-auto")).toBe(true)
    expect(body.querySelector("fieldset")).not.toBeNull()
    expect(body.querySelector("hlm-dialog-footer")).toBeNull()
    expect(editor.querySelector('hlm-dialog-footer button[type="submit"]')).not.toBeNull()
  })
  it("opens one create-only editor lazily, with blank required choices and actual catalog labels/IDs", async () => {
    const s = await setup()
    expect(s.readOrigins).toHaveBeenCalledTimes(1)
    expect(s.readStages).toHaveBeenCalledTimes(1)
    await s.click("Crear prospecto")
    await s.click("Crear prospecto")
    expect(document.querySelectorAll("app-lead-editor")).toHaveLength(1)
    expect(s.readOrigins).toHaveBeenCalledTimes(1)
    expect(s.readStages).toHaveBeenCalledTimes(1)
    expect(s.dialog().textContent).toContain("Cargando orígenes")
    expect(s.dialog().textContent).toContain("Cargando etapas")
    await s.catalogs()
    for (const field of ["originId", "stageId"])
      expect(s.dialog().querySelector<HTMLSelectElement>(`#lead-${field}`)!.value).toBe("")
    expect(s.dialog().querySelector('option[value="11"]')?.textContent?.trim()).toBe(
      "Origen real · Inactivo"
    )
    expect(s.dialog().querySelector('option[value="12"]')?.textContent?.trim()).toBe(
      "Etapa real · Final"
    )
    expect(s.dialog().querySelector('option[value="11"]')?.getAttribute("value")).toBe("11")
    expect(s.dialog().querySelector('option[value="12"]')?.getAttribute("value")).toBe("12")
    // Creation never asks for a stage-change reason: it has no funnel transition.
    expect(s.dialog().querySelector("#lead-motivo")).toBeNull()
    expect(s.dialog().textContent).not.toMatch(/Editar|Convertido|Registro|Cliente vinculado/)
    await s.submit()
    expect(s.create).not.toHaveBeenCalled()
    expect(s.dialog().textContent).toContain("Selecciona")
  })
  it("trims only writable fields, accepts contract-only phone and unbounded observation; success alone refreshes effective inbox once", async () => {
    const s = await setup()
    await s.click("Crear prospecto")
    await s.valid()
    await s.fill("phone", " ext. A ")
    await s.fill("referenceAddress", " Dirección ")
    await s.fill("email", " lead@example.test ")
    await s.fill("observation", " <b>" + "x".repeat(600) + "</b> ")
    await s.submit()
    await s.submit()
    expect(s.create).toHaveBeenCalledExactlyOnceWith({
      originId: 11,
      stageId: 12,
      name: "Nuevo",
      email: "lead@example.test",
      phone: "ext. A",
      referenceAddress: "Dirección",
      observation: "<b>" + "x".repeat(600) + "</b>"
    })
    expect(Object.keys((s.create.mock.calls[0] as unknown as [object])[0]!)).not.toContain(
      "comentarioSeguimiento"
    )
    expect(s.success).not.toHaveBeenCalled()
    expect(s.list).toHaveBeenCalledTimes(1)
    s.response.next(Result.success(lead))
    await s.settle()
    expect(s.success).toHaveBeenCalledExactlyOnceWith("Prospecto creado correctamente.")
    expect(s.list).toHaveBeenCalledTimes(2)
    expect(s.list).toHaveBeenLastCalledWith({ offset: 5, limit: 5 })
    expect(s.root.textContent).toContain("6–6 de 45 prospectos")
    expect(
      s.root.querySelector("a[aria-label='Ver detalle de Prospecto']")?.getAttribute("href")
    ).toContain("offset=5&limit=5")
  })
  it("maps blank nullable optionals to null", async () => {
    const s = await setup()
    await s.click("Crear prospecto")
    await s.valid()
    for (const field of ["email", "phone", "referenceAddress", "observation"])
      await s.fill(field, "  ")
    await s.submit()
    expect(s.create).toHaveBeenCalledExactlyOnceWith({
      originId: 11,
      stageId: 12,
      name: "Nuevo",
      email: null,
      phone: null,
      referenceAddress: null,
      observation: null
    })
  })
  it.each([
    ["name", " ", "nombre"],
    ["name", "n".repeat(121), "120"],
    ["email", "bad", "correo"],
    ["email", "a".repeat(111) + "@test.test", "120"],
    ["phone", "a".repeat(31), "30"],
    ["referenceAddress", "a".repeat(201), "200"]
  ])("rejects invalid %s via visible form errors", async (field, value, message) => {
    const s = await setup()
    await s.click("Crear prospecto")
    await s.valid()
    await s.fill(field, value)
    await s.submit()
    expect(s.create).not.toHaveBeenCalled()
    expect(s.dialog().textContent).toContain(message)
  })
  it("keeps independent catalog errors, does not fake empty, retries explicitly without losing draft", async () => {
    const s = await setup()
    await s.click("Crear prospecto")
    await s.fill("name", "Borrador")
    s.origins[0].next(Result.failure(new CustomerError("FORBIDDEN")))
    s.origins[0].complete()
    s.stages[0].next(Result.success([]))
    s.stages[0].complete()
    await s.settle()
    expect(s.dialog().textContent).toContain("No se pudieron cargar los orígenes")
    expect(s.dialog().textContent).not.toContain("No hay orígenes")
    expect(s.dialog().textContent).toContain("No hay etapas")
    await s.click("Reintentar orígenes", s.dialog())
    expect(s.readOrigins).toHaveBeenCalledTimes(2)
    expect(s.readStages).toHaveBeenCalledTimes(1)
    expect(s.dialog().querySelector<HTMLInputElement>("#lead-name")!.value).toBe("Borrador")
    await s.submit()
    expect(s.create).not.toHaveBeenCalled()
  })
  it("preserves selection during same-session refresh and blocks dispatch after selected catalog identity disappears", async () => {
    const s = await setup()
    await s.click("Crear prospecto")
    await s.valid()
    await s.click("Actualizar orígenes", s.dialog())
    expect(s.dialog().querySelector<HTMLSelectElement>("#lead-originId")!.value).toBe("11")
    expect(s.dialog().textContent).toContain("Actualizando orígenes")
    s.origins[1].next(Result.success([]))
    s.origins[1].complete()
    await s.settle()
    await s.submit()
    expect(s.create).not.toHaveBeenCalled()
    expect(s.dialog().textContent).toContain("Selecciona")
  })
  it.each(["FORBIDDEN", "NETWORK", "INVALID_RESPONSE", "CONFLICT"] as const)(
    "preserves draft on safe %s failure without success/reload/replay",
    async code => {
      const s = await setup()
      await s.click("Crear prospecto")
      await s.valid()
      await s.submit()
      s.response.next(Result.failure(new CustomerError(code)))
      await s.settle()
      expect(s.dialog().querySelector<HTMLInputElement>("#lead-name")!.value).toBe(" Nuevo ")
      expect(s.dialog().querySelector('[role="alert"]')).not.toBeNull()
      expect(s.success).not.toHaveBeenCalled()
      expect(s.list).toHaveBeenCalledTimes(1)
      expect(s.create).toHaveBeenCalledTimes(1)
      await s.submit()
      expect(s.create).toHaveBeenCalledTimes(2)
    }
  )
  it("guards pending Cancel/Escape/outside and duplicate save; idle dismissal cancels catalog reads", async () => {
    const s = await setup()
    await s.click("Crear prospecto")
    await s.valid()
    await s.submit()
    const overlay = s.overlay(),
      editor = s.dialog()
    expect(
      [...editor.querySelectorAll<HTMLButtonElement>("button")].find(
        b => b.textContent?.trim() === "Cancelar"
      )!.disabled
    ).toBe(true)
    ;(overlay.keydownEvents() as Subject<KeyboardEvent>).next(
      new KeyboardEvent("keydown", { key: "Escape" })
    )
    ;(overlay.backdropClick() as Subject<MouseEvent>).next(new MouseEvent("click"))
    ;(overlay.outsidePointerEvents() as Subject<MouseEvent>).next(new MouseEvent("click"))
    await s.settle()
    expect(s.dialog()).toBe(editor)
    await s.submit()
    expect(s.create).toHaveBeenCalledTimes(1)
    s.response.next(Result.failure(new CustomerError("NETWORK")))
    await s.settle()
    await s.click("Cancelar", editor)
    expect(s.success).not.toHaveBeenCalled()
  })
  it.each(["logout", "replacement", "destruction"])(
    "cancels pending creation and fences feedback on %s",
    async change => {
      const s = await setup()
      await s.click("Crear prospecto")
      await s.valid()
      await s.submit()
      expect(s.response.observed).toBe(true)
      if (change === "destruction") s.fixture.destroy()
      else
        s.session.next(
          change === "logout"
            ? null
            : AuthSession.create("Other", "other@example.test", null, Date.now() + 600000, 8)
        )
      expect(s.response.observed).toBe(false)
      s.response.next(Result.success(lead))
      if (change !== "destruction") await s.settle()
      expect(s.success).not.toHaveBeenCalled()
      expect(s.list).toHaveBeenCalledTimes(1)
    }
  )
  it("same-session renewal preserves pending creation", async () => {
    const s = await setup()
    await s.click("Crear prospecto")
    await s.valid()
    await s.submit()
    const current = s.session.value!
    s.session.next(
      AuthSession.create(current.name, current.email, current.role, current.expiresAt, current.id)
    )
    expect(s.response.observed).toBe(true)
    s.response.next(Result.success(lead))
    await s.settle()
    expect(s.success).toHaveBeenCalledTimes(1)
  })
  it("cancels catalog requests on owner destruction and does not dispatch SSR catalogs/writes", async () => {
    const s = await setup()
    await s.click("Crear prospecto")
    s.fixture.destroy()
    expect(s.origins[0].observed).toBe(false)
    expect(s.stages[0].observed).toBe(false)
  })
  it.each(["escape", "backdrop", "outside"])(
    "allows idle %s dismissal and fences closing-animation submission",
    async dismissal => {
      const s = await setup()
      await s.click("Crear prospecto")
      const editor = s.dialog(),
        overlay = s.overlay()
      if (dismissal === "escape")
        (overlay.keydownEvents() as Subject<KeyboardEvent>).next(
          new KeyboardEvent("keydown", { key: "Escape" })
        )
      else if (dismissal === "backdrop")
        (overlay.backdropClick() as Subject<MouseEvent>).next(new MouseEvent("click"))
      else (overlay.outsidePointerEvents() as Subject<MouseEvent>).next(new MouseEvent("click"))
      editor
        .querySelector("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
      await s.settle()
      expect(s.create).not.toHaveBeenCalled()
      expect(s.success).not.toHaveBeenCalled()
      expect(overlay.hasAttached()).toBe(false)
    }
  )
  it("reuses fresh verified catalogs on reopen without replacing draft choices on a successful refresh", async () => {
    const s = await setup()
    await s.click("Crear prospecto")
    await s.valid()
    await s.click("Actualizar etapas", s.dialog())
    expect(s.dialog().querySelector<HTMLSelectElement>("#lead-stageId")!.value).toBe("12")
    s.stages[1].next(Result.success([stage]))
    s.stages[1].complete()
    await s.settle()
    expect(s.dialog().querySelector<HTMLSelectElement>("#lead-stageId")!.value).toBe("12")
    await s.click("Cancelar", s.dialog())
    await s.click("Crear prospecto")
    expect(s.readOrigins).toHaveBeenCalledTimes(1)
    expect(s.readStages).toHaveBeenCalledTimes(2)
    expect(s.dialog().querySelector<HTMLSelectElement>("#lead-stageId")!.value).toBe("")
  })
  it("failed stage revalidation preserves selection visibly but requires explicit successful retry before dispatch", async () => {
    const s = await setup()
    await s.click("Crear prospecto")
    await s.valid()
    await s.click("Actualizar etapas", s.dialog())
    s.stages[1].next(Result.failure(new CustomerError("NETWORK")))
    s.stages[1].complete()
    await s.settle()
    await s.submit()
    expect(s.create).not.toHaveBeenCalled()
    expect(s.dialog().querySelector<HTMLSelectElement>("#lead-stageId")!.value).toBe("12")
    await s.click("Reintentar etapas", s.dialog())
    s.stages[2].next(Result.success([stage]))
    s.stages[2].complete()
    await s.settle()
    await s.submit()
    expect(s.create).toHaveBeenCalledTimes(1)
    expect(s.readOrigins).toHaveBeenCalledTimes(1)
  })
  it("fences the post-await success callback if session changes after Result delivery", async () => {
    const s = await setup()
    await s.click("Crear prospecto")
    await s.valid()
    await s.submit()
    s.response.next(Result.success(lead))
    s.session.next(null)
    await s.settle()
    expect(s.success).not.toHaveBeenCalled()
  })
  it("does not open or request catalogs in SSR", async () => {
    const s = await setup(true)
    await s.click("Crear prospecto")
    expect(s.dialog()).toBeNull()
    expect(s.readOrigins).not.toHaveBeenCalled()
    expect(s.readStages).not.toHaveBeenCalled()
    expect(s.create).not.toHaveBeenCalled()
  })
})

// T5e/S1: the editor is attached by the overlay from the root injector, so it cannot read the scope
// the inbox inherits; the opener passes its reactive language through the dialog context.
describe("LeadEditor localized dialog copy", () => {
  it("renders the create copy, catalog state and form feedback in the session locale", async () => {
    const lookup = vi.fn(() => of(Result.failure<CustomerError>(new CustomerError("NETWORK"))))
    const s = await setup(false, lookup, () => "en")
    await s.click("Create prospect")
    const editor = s.dialog()
    expect(editor.querySelector("h2")?.textContent).toContain("Create prospect")
    expect(editor.textContent).toContain("Register the prospect's details.")
    expect(editor.textContent).toContain("Choose the origin and stage from the catalog.")
    expect(editor.textContent).toContain("Prospect details")
    expect(editor.textContent).toContain("Origin (required)")
    expect(editor.textContent).toContain("Stage (required)")
    expect(editor.textContent).toContain("Loading origins…")
    expect(editor.textContent).toContain("Loading stages…")
    expect(editor.textContent).toContain("Name (required)")
    expect(editor.textContent).toContain("Email (optional)")
    expect(editor.textContent).toContain("Phone (optional)")
    expect(editor.textContent).toContain("Reference address (optional)")
    expect(editor.textContent).toContain("Observation (optional)")
    expect(editor.textContent).toContain("Up to 120 characters.")
    expect(editor.textContent).toContain("Leading and trailing spaces are trimmed.")
    expect(editor.textContent).toContain("Save prospect")
    expect(editor.textContent).toContain("Cancel")
    expect(editor.textContent).not.toMatch(/Crear prospecto|Guardar prospecto|Cancelar/)
    await s.catalogs()
    // Supplied catalog names stay literal; the active/final suffixes are application copy.
    expect(editor.querySelector('option[value="11"]')?.textContent?.trim()).toBe(
      "Origen real · Inactive"
    )
    expect(editor.querySelector('option[value="12"]')?.textContent?.trim()).toBe(
      "Etapa real · Final"
    )
    await s.fill("email", "ana@example.test")
    expect(editor.textContent).toContain("Matches could not be checked")
    expect(editor.textContent).toContain("Retry the email check")
    await s.submit()
    // Validation feedback is resolved while rendering, so it follows the dialog locale.
    expect(editor.textContent).toContain("Enter the name.")
    expect(s.create).not.toHaveBeenCalled()
  })

  it("localizes catalog failures and their retry", async () => {
    const s = await setup(false, undefined, () => "en")
    await s.click("Create prospect")
    s.origins[0].next(Result.failure(new CustomerError("FORBIDDEN")))
    s.origins[0].complete()
    await s.settle()
    expect(s.dialog().textContent).toContain("The origins could not be loaded.")
    expect(s.dialog().textContent).toContain("Retry to verify the options. Your draft is kept.")
    expect(s.dialog().textContent).toContain("Retry origins")
    expect(s.dialog().textContent).not.toContain("No se pudieron cargar")
  })

  it("localizes a safe write refusal without printing the server message", async () => {
    const s = await setup(false, undefined, () => "en")
    await s.click("Create prospect")
    await s.valid()
    await s.submit()
    s.response.next(Result.failure(new CustomerError("FORBIDDEN")))
    await s.settle()
    const alerts = [...s.dialog().querySelectorAll("[role=alert]")].map(alert =>
      alert.textContent!.replace(/\s+/g, " ").trim()
    )
    const refusal = alerts.find(alert => alert.includes("The save was not completed"))
    expect(refusal).toContain("You do not have permission to perform this operation.")
    expect(s.dialog().textContent).not.toContain("No tienes permiso")
    expect(s.create).toHaveBeenCalledTimes(1)
  })

  it("localizes a verified empty catalog without inventing options", async () => {
    const s = await setup(false, undefined, () => "en")
    await s.click("Create prospect")
    s.stages[0].next(Result.success([]))
    s.stages[0].complete()
    await s.settle()
    expect(s.dialog().textContent).toContain("There are no stages in the received catalog.")
    expect(s.dialog().textContent).not.toContain("No hay etapas")
  })

  it("re-renders the open dialog when the confirmed session language changes", async () => {
    const language = signal<"es" | "en">("es")
    const s = await setup(false, undefined, () => language())
    await s.click("Crear prospecto")
    expect(s.dialog().textContent).toContain("Crear prospecto")
    language.set("en")
    await s.settle()
    expect(s.dialog().textContent).toContain("Create prospect")
    expect(s.dialog().textContent).not.toContain("Guardar prospecto")
  })
})
