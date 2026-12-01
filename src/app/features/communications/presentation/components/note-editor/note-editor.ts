import { Component, computed, DestroyRef, Signal, inject, signal } from "@angular/core"
import { disabled, form, FormField, FormRoot, submit, validate } from "@angular/forms/signals"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { firstValueFrom, Observable, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmFieldImports } from "@spartan-ng/helm/field"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { HlmTextareaImports } from "@spartan-ng/helm/textarea"
import { customerDialogLifecycle } from "@/app/features/customers/presentation/components/customer-editor/customer-dialog-lifecycle"
import { AppLocale } from "@/app/core/i18n/locale"
import { MessageParams } from "@/app/core/i18n/messages"
import { CrmNote } from "../../../domain/entities/crm-note.entity"
import { CommunicationsErrorCode } from "../../../domain/errors/communications.error"
import { CrmTargetKind } from "../../../domain/params/crm-communications.params"
import { CrmCommunicationsStore } from "../../state/crm-communications.store"
import {
  crmCommunicationMessage,
  CrmCommunicationMessageKey
} from "../../i18n/crm-communications.messages"

export interface NoteEditorContext {
  kind: CrmTargetKind
  targetId: number
  targetName: string | null
  note: CrmNote | null
  /**
   * Locale of the panel that opened this dialog, as a signal. The dialog is created by the root
   * `HlmDialogService`, so it never reaches the admin shell's element injector; receiving the read
   * from the panel keeps one source of truth and stays reactive while the dialog is open.
   */
  locale: Signal<AppLocale>
  owner: DestroyRef
  ownerChanged$: Observable<void>
  current: () => boolean
  onSaved: () => void
}

/** Documented content limit for one note. */
export const noteContentMax = 4000

/** A refused save is a kind, never a message: the copy is resolved at render time. */
export function noteWriteError(code: CommunicationsErrorCode): CrmCommunicationMessageKey {
  switch (code) {
    case "FORBIDDEN":
      return "noteEditor.writeForbidden"
    case "NOT_FOUND":
      return "noteEditor.writeNotFound"
    case "INVALID_INPUT":
      return "noteEditor.writeInvalidInput"
    case "UNAUTHENTICATED":
      return "common.session"
    case "CONFLICT":
      return "noteEditor.writeConflict"
    case "NETWORK":
      return "noteEditor.writeNetwork"
    case "UNCONFIGURED":
      return "noteEditor.writeUnconfigured"
    default:
      return "noteEditor.writeUnexpected"
  }
}

/**
 * Note create/edit dialog. One content field, the captured record as context, and the shared dialog
 * lifecycle: pending blocks duplicates and dismissal, a refusal keeps the draft, and success alone
 * reaches the caller.
 */
@Component({
  selector: "app-note-editor",
  imports: [
    FormField,
    FormRoot,
    HlmAlertImports,
    HlmButtonImports,
    HlmDialogImports,
    HlmFieldImports,
    HlmSpinnerImports,
    HlmTextareaImports
  ],
  templateUrl: "./note-editor.html"
})
export class NoteEditor {
  readonly context = injectBrnDialogContext<NoteEditorContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly store = inject(CrmCommunicationsStore)
  /** Documented content limit, resolved into the field label. */
  readonly contentMax = noteContentMax
  /** Why the last save did not apply, as a copy key; the message is resolved in the active locale. */
  private readonly failure = signal<CrmCommunicationMessageKey | null>(null)
  readonly error = computed(() => {
    const failure = this.failure()
    return failure === null ? "" : this.t(failure)
  })
  readonly model = signal({ content: this.context.note?.content ?? "" })
  readonly record = computed(() =>
    this.t("noteEditor.record", {
      kind: this.t(this.context.kind === "customer" ? "common.customer" : "common.lead"),
      name: this.context.targetName ?? this.t("common.notRegistered"),
      id: this.context.targetId
    })
  )
  readonly profile = form(this.model, path => {
    disabled(path.content, () => this.store.writing())
    validate(path.content, ({ value }) => {
      const content = value().trim()
      if (!content) return { kind: "required", message: this.t("noteEditor.required") }
      return content.length > noteContentMax
        ? {
            kind: "maxLength",
            message: this.t("noteEditor.maxLength", { max: noteContentMax })
          }
        : undefined
    })
  })
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.failure.set(noteWriteError("UNAUTHENTICATED"))
  )
  /** Copy of this dialog in the locale the opening panel hands over. */
  t(key: CrmCommunicationMessageKey, params?: MessageParams): string {
    return crmCommunicationMessage(this.context.locale(), key, params)
  }
  private current(): boolean {
    return (
      !this.context.owner.destroyed &&
      this.context.current() &&
      this.lifecycle.current() &&
      this.dialog.open
    )
  }
  save(): Promise<boolean> {
    if (!this.current() || this.profile().submitting() || this.store.writing()) {
      this.failure.set("common.pending")
      return Promise.resolve(false)
    }
    this.failure.set(null)
    return submit(this.profile, async () => {
      const content = this.model().content.trim()
      const target = { kind: this.context.kind, id: this.context.targetId }
      try {
        const result = await firstValueFrom(
          (this.context.note
            ? this.store.updateNote(target, { id: this.context.note.id, content })
            : this.store.createNote(target, { content })
          ).pipe(
            takeUntil(this.context.ownerChanged$),
            takeUntil(this.lifecycle.cancelled$),
            takeUntilDestroyed(this.context.owner)
          ),
          { defaultValue: undefined }
        )
        if (!this.current() || !result) return
        if (!result.success) this.failure.set(noteWriteError(result.error.code))
        else {
          this.context.onSaved()
          if (this.current()) this.dialog.close()
        }
      } catch {
        if (this.current()) this.failure.set(noteWriteError("UNEXPECTED"))
      }
    }).then(saved => {
      // `submit` refuses to run the action on invalid input: say so instead of staying silent.
      if (!saved && this.current()) this.failure.set("noteEditor.invalid")
      return saved
    })
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.profile().submitting() && this.dialog.open)
      this.dialog.close()
  }
}
