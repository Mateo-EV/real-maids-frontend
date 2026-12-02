import { Component, computed, DestroyRef, inject, Signal, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { disabled, form, FormField, FormRoot, submit, validate } from "@angular/forms/signals"
import { firstValueFrom, Observable, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmFieldImports } from "@spartan-ng/helm/field"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { HlmTextareaImports } from "@spartan-ng/helm/textarea"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { customerDialogLifecycle } from "@/app/features/customers/presentation/components/customer-editor/customer-dialog-lifecycle"
import { SupportRequestView } from "../../../domain/models/support-views"
import {
  SupportDialogsMessageKey,
  supportDialogsMessage,
  supportMessageErrorKey
} from "../../i18n/support-admin-dialogs.messages"
import { SupportRequestsStore } from "../../state/support-requests.store"

export interface SupportMessageContext {
  request: SupportRequestView
  owner: DestroyRef
  ownerChanged$: Observable<void>
  current: () => boolean
  onSaved: () => void
  /**
   * T8/S1: reactive locale of the page that opens this overlay. The dialog is created by the root
   * `HlmDialogService`, so it cannot reach the `/admin` scope; a consumer that passes nothing keeps
   * the previous behaviour (the root scope, which reports no verified session, therefore Spanish).
   */
  locale?: Signal<AppLocale>
}

/** Documented wire limit for one follow-up message (S8). */
const messageLimit = 4000

/**
 * T8 reply consumer (S5, S6, S8): one trimmed message for the captured request. Author,
 * timestamp and any state movement stay server-owned; a refused answer is surfaced inline
 * with the draft intact and never replayed.
 */
@Component({
  selector: "app-support-message-dialog",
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
  templateUrl: "./support-message-dialog.html"
})
export class SupportMessageDialog {
  readonly context = injectBrnDialogContext<SupportMessageContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly store = inject(SupportRequestsStore)
  private readonly inheritedScope = inject(LocaleScope)
  /**
   * T8/S1: copy locale. The page that opens this overlay hands its reactive read over because the
   * root `HlmDialogService` injector cannot reach the `/admin` scope; handing nothing keeps this
   * dialog's own (root) scope, which reports no verified session and is therefore Spanish.
   */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  /** A refusal is kept as a copy key, so the painted alert changes with a confirmed locale. */
  readonly errorKey = signal<SupportDialogsMessageKey | null>(null)
  readonly model = signal({ message: "" })

  readonly profile = form(this.model, path => {
    disabled(path, () => this.store.writing())
    // Validators return the documented kind only; the copy is resolved when the template renders.
    validate(path.message, ({ value }) => {
      const message = value().trim()
      if (!message) return { kind: "required" }
      return message.length > messageLimit ? { kind: "maxLength" } : undefined
    })
  })
  readonly pending = computed(() => this.profile().submitting() || this.store.writing())
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.errorKey.set("common.session")
  )

  /** Copy of this overlay in the locale the opening page applies, placeholders resolved. */
  t(key: SupportDialogsMessageKey, params?: MessageParams): string {
    return supportDialogsMessage(this.locale(), key, params)
  }

  /** Validation copy of `kind`, resolved at render time in the applied locale. */
  validationCopy(kind: string): string {
    return kind === "required"
      ? this.t("message.required")
      : this.t("message.maxLength", { max: messageLimit })
  }

  private current(): boolean {
    return (
      !this.destroyRef.destroyed &&
      !this.context.owner.destroyed &&
      this.context.current() &&
      this.lifecycle.current() &&
      this.dialog.open
    )
  }

  save(): Promise<boolean> {
    if (!this.current() || this.pending()) return Promise.resolve(false)
    this.errorKey.set(null)
    return submit(this.profile, async () => {
      const message = this.model().message.trim()
      if (!this.current() || this.store.writing()) return
      if (!message || message.length > messageLimit) return
      try {
        const result = await firstValueFrom(
          this.store
            .addMessage(this.context.request.id, { message })
            .pipe(
              takeUntil(this.context.ownerChanged$),
              takeUntil(this.lifecycle.cancelled$),
              takeUntilDestroyed(this.destroyRef),
              takeUntilDestroyed(this.context.owner)
            ),
          { defaultValue: undefined }
        )
        if (!this.current() || !result) return
        if (!result.success) this.errorKey.set(supportMessageErrorKey(result.error.code))
        else {
          this.context.onSaved()
          if (this.current()) this.dialog.close()
        }
      } catch {
        if (this.current()) this.errorKey.set("message.unconfirmed")
      }
    })
  }

  cancel(): void {
    if (!this.destroyRef.destroyed && !this.pending() && this.dialog.open) this.dialog.close()
  }
}
