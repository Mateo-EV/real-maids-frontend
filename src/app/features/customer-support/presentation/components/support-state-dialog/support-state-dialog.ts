import { Component, computed, DestroyRef, inject, Signal, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { disabled, form, FormField, FormRoot, submit, validate } from "@angular/forms/signals"
import { firstValueFrom, Observable, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmFieldImports } from "@spartan-ng/helm/field"
import { HlmNativeSelectImports } from "@spartan-ng/helm/native-select"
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
  supportStateErrorKey
} from "../../i18n/support-admin-dialogs.messages"
import { SupportRequestsStore } from "../../state/support-requests.store"

export interface SupportStateContext {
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

/**
 * Documented target codes of the change-state operation (S5 light/README). The transition
 * table is the backend's authority: this list is deliberately not filtered by "allowed"
 * moves, only the state the record already has is left out.
 */
const STATE_TARGETS = ["EN_REVISION", "RESUELTA", "CERRADA"] as const
const messageLimit = 4000

/**
 * T8 state consumer (S5, S6, S8): send the chosen code and surface the server's answer.
 * A 400 for a refused transition becomes a safe inline error with the draft preserved; the
 * client never pre-validates the backend's type-conditional rules.
 */
@Component({
  selector: "app-support-state-dialog",
  imports: [
    FormField,
    FormRoot,
    HlmAlertImports,
    HlmButtonImports,
    HlmDialogImports,
    HlmFieldImports,
    HlmNativeSelectImports,
    HlmSpinnerImports,
    HlmTextareaImports
  ],
  templateUrl: "./support-state-dialog.html"
})
export class SupportStateDialog {
  readonly context = injectBrnDialogContext<SupportStateContext>()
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
  readonly model = signal({ state: "", message: "" })
  /** The current state is not a target; no other move is predicted or hidden. */
  readonly targets = computed(() =>
    STATE_TARGETS.filter(code => code !== this.context.request.state).map(code => ({
      value: code,
      label: code
    }))
  )

  readonly profile = form(this.model, path => {
    disabled(path, () => this.store.writing())
    // Validators return the documented kind only; the copy is resolved when the template renders.
    validate(path.state, ({ value }) =>
      this.targets().some(target => target.value === value()) ? undefined : { kind: "choice" }
    )
    // The note is optional; the backend decides when a transition needs one.
    validate(path.message, ({ value }) =>
      value().trim().length <= messageLimit ? undefined : { kind: "maxLength" }
    )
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

  /** Validation copy of `field`/`kind`, resolved at render time in the applied locale. */
  validationCopy(field: "state" | "message", kind: string): string {
    if (field === "state") return this.t("state.targetRequired")
    return kind === "maxLength"
      ? this.t("state.maxLength", { max: messageLimit })
      : this.t("state.targetRequired")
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
    this.profile.state().markAsTouched()
    return submit(this.profile, async () => {
      const value = this.model()
      if (!this.current() || this.store.writing()) return
      const target = this.targets().find(candidate => candidate.value === value.state)
      if (!target) return
      const message = value.message.trim()
      if (message.length > messageLimit) return
      try {
        const result = await firstValueFrom(
          this.store
            .changeState(this.context.request.id, { state: target.value, message: message || null })
            .pipe(
              takeUntil(this.context.ownerChanged$),
              takeUntil(this.lifecycle.cancelled$),
              takeUntilDestroyed(this.destroyRef),
              takeUntilDestroyed(this.context.owner)
            ),
          { defaultValue: undefined }
        )
        if (!this.current() || !result) return
        if (!result.success) this.errorKey.set(supportStateErrorKey(result.error.code))
        else {
          this.context.onSaved()
          if (this.current()) this.dialog.close()
        }
      } catch {
        if (this.current()) this.errorKey.set("state.unconfirmed")
      }
    })
  }

  cancel(): void {
    if (!this.destroyRef.destroyed && !this.pending() && this.dialog.open) this.dialog.close()
  }
}
