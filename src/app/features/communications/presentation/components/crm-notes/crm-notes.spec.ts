import { signal } from "@angular/core"
import { ComponentFixture, TestBed } from "@angular/core/testing"
import { provideRouter } from "@angular/router"
import { BehaviorSubject, Subject } from "rxjs"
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
  CreateCrmNoteUseCase,
  ListCrmNotesUseCase,
  UpdateCrmNoteUseCase
} from "../../../application/use-cases/crm-communications.use-cases"
import { CrmNote } from "../../../domain/entities/crm-note.entity"
import { CommunicationsError } from "../../../domain/errors/communications.error"
import { CrmNotes } from "./crm-notes"

const date = new Date("2026-03-02T12:00:00Z")
const note = CrmNote.create(4, 7, null, "Nota de la sesión", 7, "Autora", date, null)
type NotesRead = Result<PaginationResponse<CrmNote>, CommunicationsError>

async function setup(options: { locale?: AppLocale } = {}) {
  // Mutable on purpose: a session language change must be observable with the dialog still open.
  const locale = signal<AppLocale>(options.locale ?? "es")
  const reads: Subject<NotesRead>[] = []
  const creates: Subject<Result<CrmNote, CommunicationsError>>[] = []
  const read = vi.fn(() => {
    const request = new Subject<NotesRead>()
    reads.push(request)
    return request
  })
  const create = vi.fn(() => {
    const request = new Subject<Result<CrmNote, CommunicationsError>>()
    creates.push(request)
    return request
  })
  const success = vi.fn(),
    error = vi.fn()
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Fixture", "fixture@example.test", null, Date.now() + 600000, 7)
  )
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session.asObservable() } },
      { provide: ListCrmNotesUseCase, useValue: { execute: read } },
      { provide: CreateCrmNoteUseCase, useValue: { execute: create } },
      { provide: UpdateCrmNoteUseCase, useValue: { execute: vi.fn() } },
      { provide: HotToastService, useValue: { success, error } },
      // Same installation the admin shell performs; without it the panel keeps Spanish.
      ...(options.locale ? provideLocaleScope(() => () => locale()) : [])
    ]
  })
  const fixture: ComponentFixture<CrmNotes> = TestBed.createComponent(CrmNotes)
  const ownerChanged$ = new Subject<void>()
  fixture.componentRef.setInput("kind", "customer")
  fixture.componentRef.setInput("targetId", 7)
  fixture.componentRef.setInput("targetName", "Cliente siete")
  fixture.componentRef.setInput("ownerChanged$", ownerChanged$.asObservable())
  const host = () => fixture.nativeElement as HTMLElement
  const dialog = () => document.querySelector<HTMLElement>("app-note-editor")
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const setLocale = async (next: AppLocale) => {
    locale.set(next)
    await settle()
  }
  const respond = async (items: CrmNote[], total = items.length) => {
    reads.at(-1)!.next(Result.success({ items, total, offset: 0, limit: 20 }))
    reads.at(-1)!.complete()
    await settle()
  }
  const click = async (label: string, within: ParentNode = host()) => {
    const button = [...within.querySelectorAll<HTMLButtonElement>("button")].find(
      candidate =>
        candidate.textContent?.trim() === label || candidate.getAttribute("aria-label") === label
    )
    expect(button, label).toBeDefined()
    button!.click()
    await settle()
  }
  const fill = async (value: string) => {
    const field = dialog()!.querySelector<HTMLTextAreaElement>("#note-content")!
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
  return {
    host,
    dialog,
    settle,
    respond,
    click,
    fill,
    submit,
    setLocale,
    reads,
    creates,
    success,
    read,
    create
  }
}

describe("CrmNotes · session locale", () => {
  afterEach(() => {
    document.querySelectorAll("app-note-editor").forEach(node => node.remove())
    vi.restoreAllMocks()
  })

  it("renders the panel and its accessible labels in the session language", async () => {
    const s = await setup({ locale: "en" })
    await s.respond([note], 41)
    expect(s.host().textContent).toContain("Notes")
    expect(s.host().textContent).toContain("Saved notes for the record")
    expect(s.host().textContent).toContain("New note")
    expect(s.host().querySelector("ul")?.getAttribute("aria-label")).toBe("Notes for the record")
    expect(s.host().querySelector("nav")?.getAttribute("aria-label")).toBe("Notes pagination")
    expect(s.host().textContent).toContain("Notes 1–1 of 41")
    expect(s.host().textContent).toContain("Notes are never deleted and only their author can edit")
    expect(s.host().textContent).toContain("Edit note")
    expect(s.host().querySelector("[aria-label='Edit note 4']")).not.toBeNull()
    // Server-supplied content and stored values stay literal in every locale.
    expect(s.host().textContent).toContain("Nota de la sesión")
    expect(s.host().textContent).toContain("Autora")
  })

  it("localizes the empty state and keeps Spanish as the source fallback", async () => {
    const spanish = await setup()
    await spanish.respond([])
    expect(spanish.host().textContent).toContain("No hay notas registradas")
    expect(spanish.host().textContent).toContain("Nueva nota")
  })

  it("renders the editor dialog, its validation copy and a refusal in the same locale", async () => {
    const s = await setup({ locale: "en" })
    await s.respond([])
    expect(s.host().textContent).toContain("No notes recorded")
    expect(s.host().textContent).toContain("The server returned an empty page for this record.")
    await s.click("New note")
    const editor = s.dialog()!
    expect(editor.textContent).toContain("New note")
    expect(editor.textContent).toContain("Content (required, max 4000)")
    expect(editor.textContent).toContain("Leading and trailing spaces are trimmed")
    expect(editor.textContent).toContain("Cancel")
    expect(editor.textContent).toContain("Save note")
    // Blank content is refused by the form with the authored copy, not a raw validator key.
    await s.submit()
    expect(editor.textContent).toContain("Write the note content.")
    await s.fill("Borrador")
    await s.submit()
    expect(s.create).toHaveBeenCalledWith({ kind: "customer", id: 7 }, { content: "Borrador" })
    s.creates.at(-1)!.next(Result.failure(new CommunicationsError("FORBIDDEN")))
    s.creates.at(-1)!.complete()
    await s.settle()
    expect(s.dialog()!.textContent).toContain(
      "You do not have permission to save this note. Only its author can edit it."
    )
  })

  it("re-renders the open editor validation in the new locale without touching the draft", async () => {
    const s = await setup({ locale: "en" })
    await s.respond([])
    await s.click("New note")
    const editor = s.dialog()!
    await s.submit()
    expect(editor.textContent).toContain("Write the note content.")
    // The same dialog keeps its draft and pending state while the confirmed locale changes.
    await s.setLocale("es")
    expect(s.dialog()).toBe(editor)
    expect(editor.textContent).toContain("Escribe el contenido de la nota.")
    expect(editor.textContent).not.toContain("Write the note content.")
    expect(editor.querySelector<HTMLTextAreaElement>("#note-content")!.value).toBe("")
    expect(editor.querySelector("hlm-spinner")).toBeNull()
    expect(s.create).not.toHaveBeenCalled()
    // Nothing was frozen by the locale change: the write still sends the same payload once.
    await s.fill("Borrador")
    await s.submit()
    expect(s.create).toHaveBeenCalledTimes(1)
    expect(s.create).toHaveBeenCalledWith({ kind: "customer", id: 7 }, { content: "Borrador" })
  })

  it("writes the success toast in the locale the panel applies", async () => {
    const s = await setup({ locale: "en" })
    await s.respond([note])
    await s.click("New note")
    expect(s.dialog()).not.toBeNull()
    await s.fill("Nota nueva")
    await s.submit()
    s.creates
      .at(-1)!
      .next(Result.success(CrmNote.create(6, 7, null, "Nota nueva", 7, "A", date, null)))
    s.creates.at(-1)!.complete()
    await s.settle()
    expect(s.success).toHaveBeenCalledWith("Note recorded successfully.")
    expect(s.read).toHaveBeenCalledTimes(2)
  })
})
