import { signal } from "@angular/core"
import { ComponentFixture, TestBed } from "@angular/core/testing"
import { provideRouter } from "@angular/router"
import { BehaviorSubject, Subject, of } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { HotToastService } from "@ngxpert/hot-toast"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { Result } from "@/app/shared/utils/result"
import { PaginationResponse } from "@/app/shared/pagination/pagination.response"
import {
  ListCrmEmailsUseCase,
  ListCrmNotesUseCase,
  ListEmailTemplatesUseCase,
  SendCrmEmailUseCase
} from "../../../application/use-cases/crm-communications.use-cases"
import { CrmEmail, CrmEmailStatus } from "../../../domain/entities/crm-email.entity"
import { CrmTarget, SendCrmEmailParams } from "../../../domain/params/crm-communications.params"
import { CommunicationsError } from "../../../domain/errors/communications.error"
import { CrmEmails } from "./crm-emails"

const date = new Date("2026-03-02T12:00:00Z")
const recorded = (id: number, status: CrmEmailStatus) =>
  CrmEmail.create(
    id,
    7,
    null,
    null,
    "cliente@example.test",
    `Asunto ${id}`,
    `Cuerpo ${id}`,
    status,
    null,
    12,
    "Autora",
    date
  )
type EmailsRead = Result<PaginationResponse<CrmEmail>, CommunicationsError>

async function setup(options: { locale?: AppLocale } = {}) {
  // Mutable on purpose: a session language change must be observable with the dialog still open.
  const locale = signal<AppLocale>(options.locale ?? "es")
  const reads: Subject<EmailsRead>[] = []
  const listEmails = vi.fn(() => {
    const request = new Subject<EmailsRead>()
    reads.push(request)
    return request
  })
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Fixture", "fixture@example.test", null, Date.now() + 600000, 12)
  )
  // The send stays unresolved: this case only needs the dispatched payload.
  const send = vi.fn(
    (_target: CrmTarget, _params: SendCrmEmailParams) =>
      new Subject<Result<CrmEmail, CommunicationsError>>()
  )
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn() }
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session.asObservable() } },
      { provide: ListCrmEmailsUseCase, useValue: { execute: listEmails } },
      { provide: ListCrmNotesUseCase, useValue: { execute: () => new Subject() } },
      {
        provide: ListEmailTemplatesUseCase,
        useValue: { execute: () => of(Result.success([])) }
      },
      { provide: SendCrmEmailUseCase, useValue: { execute: send } },
      { provide: HotToastService, useValue: toast },
      // Same installation the admin shell performs; without it the panel keeps Spanish.
      ...(options.locale ? provideLocaleScope(() => () => locale()) : [])
    ]
  })
  const fixture: ComponentFixture<CrmEmails> = TestBed.createComponent(CrmEmails)
  fixture.componentRef.setInput("kind", "customer")
  fixture.componentRef.setInput("targetId", 7)
  fixture.componentRef.setInput("targetName", "Cliente siete")
  fixture.componentRef.setInput("recipient", "cliente@example.test")
  fixture.componentRef.setInput("ownerChanged$", new Subject<void>().asObservable())
  const host = () => fixture.nativeElement as HTMLElement
  const dialog = () => document.querySelector<HTMLElement>("app-email-composer")
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const respond = async (items: CrmEmail[], total = items.length) => {
    reads.at(-1)!.next(Result.success({ items, total, offset: 0, limit: 20 }))
    reads.at(-1)!.complete()
    await settle()
  }
  const click = async (label: string) => {
    const button = [...host().querySelectorAll<HTMLButtonElement>("button")].find(
      candidate => candidate.textContent?.trim() === label
    )
    expect(button, label).toBeDefined()
    button!.click()
    await settle()
  }
  const setLocale = async (next: AppLocale) => {
    locale.set(next)
    await settle()
  }
  const fill = async (selector: string, value: string) => {
    const field = dialog()!.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!
    field.value = value
    field.dispatchEvent(new Event("input", { bubbles: true }))
    field.dispatchEvent(new Event("change", { bubbles: true }))
    field.dispatchEvent(new Event("blur"))
    await settle()
  }
  const submit = async () => {
    dialog()!
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true }))
    await settle()
  }
  await settle()
  return { host, dialog, settle, respond, click, setLocale, fill, submit, send, toast }
}

describe("CrmEmails and composer · session locale", () => {
  afterEach(() => {
    document.querySelectorAll("app-email-composer").forEach(node => node.remove())
    vi.restoreAllMocks()
  })

  it("renders the panel, its rows and its accessible labels in the session language", async () => {
    const s = await setup({ locale: "en" })
    await s.respond([recorded(10, "INTENTO")], 41)
    expect(s.host().textContent).toContain("Emails")
    expect(s.host().textContent).toContain("Recorded deliveries for the record")
    expect(s.host().textContent).toContain("Compose email")
    expect(s.host().querySelector("ul")?.getAttribute("aria-label")).toBe(
      "Recorded emails for the record"
    )
    expect(s.host().querySelector("nav")?.getAttribute("aria-label")).toBe("Emails pagination")
    expect(s.host().textContent).toContain("Emails 1–1 of 41")
    expect(s.host().textContent).toContain("Unconfirmed")
    expect(s.host().textContent).toContain("The outcome of this delivery could not be confirmed")
    expect(s.host().textContent).toContain("Recipient: cliente@example.test")
    expect(s.host().textContent).toContain("Sent (UTC) 2026-03-02T12:00:00.000Z")
    expect(s.host().textContent).toContain("Author Autora (ID 12)")
    expect(s.host().textContent).toContain("No template")
    // Server-supplied subject and body stay literal in every locale.
    expect(s.host().textContent).toContain("Asunto 10")
    expect(s.host().textContent).toContain("Cuerpo 10")
    // The recorded state code is not translated: only the unknown outcome has authored copy.
    expect(s.host().textContent).not.toContain("INTENTO")
  })

  it("keeps Spanish as the source fallback for a fixture without the admin scope", async () => {
    const s = await setup()
    await s.respond([])
    expect(s.host().textContent).toContain("Correos")
    expect(s.host().textContent).toContain("Redactar correo")
    expect(s.host().textContent).toContain("No se ha registrado ningún correo")
  })

  it("renders the composer and its validation copy in the session language", async () => {
    const s = await setup({ locale: "en" })
    await s.respond([])
    await s.click("Compose email")
    const composer = s.dialog()!
    expect(composer.textContent).toContain("Compose email")
    expect(composer.textContent).toContain("Customer")
    expect(composer.textContent).toContain("Registered recipient: cliente@example.test")
    expect(composer.textContent).toContain("Template (optional)")
    expect(composer.textContent).toContain("No template: custom subject and body")
    expect(composer.textContent).toContain("Subject")
    expect(composer.textContent).toContain("Body")
    expect(composer.textContent).toContain("Cancel")
    expect(composer.textContent).toContain("Send email")
    await composer.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true }))
    await s.settle()
    expect(composer.textContent).toContain("Write the subject or choose a template.")
    expect(composer.textContent).toContain("Write the body or choose a template.")
  })

  it("re-renders the open composer validation in the new locale without touching the draft", async () => {
    const s = await setup({ locale: "en" })
    await s.respond([])
    await s.click("Compose email")
    const composer = s.dialog()!
    await s.submit()
    expect(composer.textContent).toContain("Write the subject or choose a template.")
    expect(composer.textContent).toContain("Write the body or choose a template.")
    // The same dialog keeps both drafts and its idle pending state while the locale changes.
    await s.setLocale("es")
    expect(s.dialog()).toBe(composer)
    expect(composer.textContent).toContain("Escribe el asunto o elige una plantilla.")
    expect(composer.textContent).toContain("Escribe el cuerpo o elige una plantilla.")
    expect(composer.textContent).not.toContain("Write the subject or choose a template.")
    expect(composer.textContent).not.toContain("Write the body or choose a template.")
    expect(composer.querySelector<HTMLInputElement>("#email-subject")!.value).toBe("")
    expect(composer.querySelector<HTMLTextAreaElement>("#email-body")!.value).toBe("")
    expect(composer.querySelector("hlm-spinner")).toBeNull()
    expect(s.send).not.toHaveBeenCalled()
    // Nothing was frozen by the locale change: the send still carries the same payload once.
    await s.fill("#email-subject", "Asunto propio")
    await s.fill("#email-body", "Cuerpo propio")
    await s.submit()
    expect(s.send).toHaveBeenCalledTimes(1)
    expect(s.send).toHaveBeenCalledWith(
      { kind: "customer", id: 7 },
      { templateId: null, subject: "Asunto propio", body: "Cuerpo propio" }
    )
  })
})
