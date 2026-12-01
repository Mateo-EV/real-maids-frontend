import { Component, computed, DestroyRef, inject, OnInit, Signal, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { disabled, form, FormField, FormRoot, submit, validate } from "@angular/forms/signals"
import { firstValueFrom, Observable, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmFieldImports } from "@spartan-ng/helm/field"
import { HlmInputImports } from "@spartan-ng/helm/input"
import { HlmNativeSelectImports } from "@spartan-ng/helm/native-select"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { HlmTextareaImports } from "@spartan-ng/helm/textarea"
import { customerDialogLifecycle } from "@/app/features/customers/presentation/components/customer-editor/customer-dialog-lifecycle"
import { AppLocale } from "@/app/core/i18n/locale"
import { MessageParams } from "@/app/core/i18n/messages"
import { CrmEmail } from "../../../domain/entities/crm-email.entity"
import { CommunicationsErrorCode } from "../../../domain/errors/communications.error"
import { CrmTargetKind } from "../../../domain/params/crm-communications.params"
import { CrmCommunicationsStore } from "../../state/crm-communications.store"
import {
  crmCommunicationMessage,
  CrmCommunicationMessageKey
} from "../../i18n/crm-communications.messages"

export interface EmailComposerContext {
  kind: CrmTargetKind
  targetId: number
  targetName: string | null
  /** The address the server already holds for this record; the client never sends one. */
  recipient: string | null
  /**
   * Locale of the panel that opened this dialog, as a signal. The dialog is created by the root
   * `HlmDialogService`, so it never reaches the admin shell's element injector; receiving the read
   * from the panel keeps one source of truth and stays reactive while the dialog is open.
   */
  locale: Signal<AppLocale>
  owner: DestroyRef
  ownerChanged$: Observable<void>
  current: () => boolean
  onSent: (email: CrmEmail) => void
}

/** A refused send is a kind, never a message: the copy is resolved at render time. */
export function emailSendError(code: CommunicationsErrorCode): CrmCommunicationMessageKey {
  switch (code) {
    case "FORBIDDEN":
      return "composer.sendForbidden"
    case "CONFLICT":
    case "INVALID_INPUT":
      return "composer.sendNoAddress"
    case "UNAUTHENTICATED":
      return "common.session"
    case "NETWORK":
      return "composer.sendNetwork"
    case "UNCONFIGURED":
      return "composer.sendUnconfigured"
    default:
      return "composer.sendUnexpected"
  }
}

/**
 * Email composer (S4/S6/S8): one editable template copy, a subject and a body. Blank values fall back
 * to the chosen template, so they are not sent; without a template both are required. Only a
 * confirmed recorded delivery reaches the caller.
 */
@Component({
  selector: "app-email-composer",
  imports: [
    FormField,
    FormRoot,
    HlmAlertImports,
    HlmButtonImports,
    HlmDialogImports,
    HlmFieldImports,
    HlmInputImports,
    HlmNativeSelectImports,
    HlmSpinnerImports,
    HlmTextareaImports
  ],
  templateUrl: "./email-composer.html"
})
export class EmailComposer implements OnInit {
  readonly context = injectBrnDialogContext<EmailComposerContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly store = inject(CrmCommunicationsStore)
  /** Why the last send did not apply, as a copy key; the message is resolved in the active locale. */
  private readonly failure = signal<CrmCommunicationMessageKey | null>(null)
  readonly error = computed(() => {
    const failure = this.failure()
    return failure === null ? "" : this.t(failure)
  })
  readonly templates = computed(() => this.store.selectTemplates())
  readonly record = computed(() =>
    this.t("composer.record", {
      kind: this.t(this.context.kind === "customer" ? "common.customer" : "common.lead"),
      name: this.context.targetName ?? this.t("common.notRegistered"),
      id: this.context.targetId
    })
  )
  readonly recipientContext = computed(() =>
    this.t("composer.recipient", {
      recipient: this.context.recipient ?? this.t("composer.noRecipient")
    })
  )
  readonly model = signal({ templateId: "", subject: "", body: "" })
  readonly profile = form(this.model, path => {
    disabled(path.subject, () => this.store.writing())
    disabled(path.body, () => this.store.writing())
    validate(path.subject, ({ value }) => {
      if (this.model().templateId) return undefined
      return value().trim()
        ? undefined
        : { kind: "required", message: this.t("composer.subjectRequired") }
    })
    validate(path.body, ({ value }) => {
      if (this.model().templateId) return undefined
      return value().trim()
        ? undefined
        : { kind: "required", message: this.t("composer.bodyRequired") }
    })
  })
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.failure.set(emailSendError("UNAUTHENTICATED"))
  )
  /** Copy of this dialog in the locale the opening panel hands over. */
  t(key: CrmCommunicationMessageKey, params?: MessageParams): string {
    return crmCommunicationMessage(this.context.locale(), key, params)
  }
  ngOnInit(): void {
    if (!this.lifecycle.current()) return
    this.store.loadTemplates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe()
  }
  private current(): boolean {
    return (
      !this.context.owner.destroyed &&
      this.context.current() &&
      this.lifecycle.current() &&
      this.dialog.open
    )
  }
  /** Picking a template copies its subject and body into the editable draft. */
  chooseTemplate(value: string | null | undefined): void {
    if (!this.current() || this.store.writing()) return
    const chosen = value ?? ""
    this.model.update(model => ({ ...model, templateId: chosen }))
    const template = this.templates().data?.find(item => String(item.id) === chosen)
    if (template)
      this.model.update(model => ({
        ...model,
        subject: template.subject ?? "",
        body: template.body
      }))
  }
  retryTemplates(): void {
    if (this.current())
      this.store.loadTemplates(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe()
  }
  save(): Promise<boolean> {
    if (!this.current() || this.profile().submitting() || this.store.writing()) {
      this.failure.set("common.pending")
      return Promise.resolve(false)
    }
    this.failure.set(null)
    return submit(this.profile, async () => {
      const model = this.model()
      const target = { kind: this.context.kind, id: this.context.targetId }
      const templateId = model.templateId ? Number(model.templateId) : null
      try {
        const result = await firstValueFrom(
          this.store
            .sendEmail(target, {
              templateId,
              subject: model.subject.trim() || null,
              body: model.body.trim() || null
            })
            .pipe(
              takeUntil(this.context.ownerChanged$),
              takeUntil(this.lifecycle.cancelled$),
              takeUntilDestroyed(this.context.owner)
            ),
          { defaultValue: undefined }
        )
        if (!this.current() || !result) return
        if (!result.success) this.failure.set(emailSendError(result.error.code))
        else {
          this.context.onSent(result.data)
          if (this.current()) this.dialog.close()
        }
      } catch {
        if (this.current()) this.failure.set(emailSendError("UNEXPECTED"))
      }
    }).then(sent => {
      if (!sent && this.current()) this.failure.set("composer.invalid")
      return sent
    })
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.profile().submitting() && this.dialog.open)
      this.dialog.close()
  }
}
