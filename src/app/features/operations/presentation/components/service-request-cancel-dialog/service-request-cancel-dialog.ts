import { Component, computed, DestroyRef, inject, Signal, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { form, FormField, FormRoot, submit, validate } from "@angular/forms/signals"
import { firstValueFrom, Observable, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmFieldImports } from "@spartan-ng/helm/field"
import { HlmTextareaImports } from "@spartan-ng/helm/textarea"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { customerDialogLifecycle } from "@/app/features/customers/presentation/components/customer-editor/customer-dialog-lifecycle"
import { ServiceRequestSummary } from "../../../domain/models/operations-read.models"
import { ServiceRequestsStore } from "../../state/service-requests.store"
import {
  OperationsRequestDialogsMessageKey,
  operationsRequestCancelErrorKey,
  operationsRequestDialogsMessage
} from "../../i18n/operations-request-dialogs.messages"

export interface ServiceRequestCancelContext {
  request: ServiceRequestSummary
  owner: DestroyRef
  ownerChanged$: Observable<void>
  current: () => boolean
  onCancelled: () => void
  /**
   * T7/S1: reactive locale of the detail page that opens this confirmation. The dialog is created
   * by the root `HlmDialogService`, so the `/admin` scope the shell installs is not reachable from
   * here; the consumer hands over the language it renders. Optional on purpose: a consumer that
   * passes nothing keeps the authored Spanish (the root scope reports no verified session).
   */
  locale?: Signal<AppLocale>
}

@Component({
  selector: "app-service-request-cancel-dialog",
  imports: [
    FormField,
    FormRoot,
    HlmDialogImports,
    HlmButtonImports,
    HlmFieldImports,
    HlmTextareaImports,
    HlmAlertImports,
    HlmSpinnerImports
  ],
  templateUrl: "./service-request-cancel-dialog.html"
})
export class ServiceRequestCancelDialog {
  readonly context = injectBrnDialogContext<ServiceRequestCancelContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly store = inject(ServiceRequestsStore)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  /** Write failure as a copy key; the message is resolved in the template, never stored frozen. */
  readonly errorKey = signal<OperationsRequestDialogsMessageKey | null>(null)
  readonly model = signal({ reason: "" })
  readonly profile = form(this.model, path => {
    // The validator returns the documented kind only: the copy is resolved when the dialog renders.
    validate(path.reason, ({ value }) => {
      const text = value().trim()
      return text.length > 0 && text.length <= 250 ? undefined : { kind: "reason" }
    })
  })
  readonly pending = computed(() => this.profile().submitting() || this.store.writing())
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.errorKey.set("common.session")
  )
  /** Copy of this dialog in the locale the opening page applies, placeholders resolved. */
  t(key: OperationsRequestDialogsMessageKey, params?: MessageParams): string {
    return operationsRequestDialogsMessage(this.locale(), key, params)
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
    if (!this.current() || this.pending()) return Promise.resolve(false)
    this.errorKey.set(null)
    return submit(this.profile, async () => {
      const reason = this.model().reason.trim()
      if (!this.current() || this.store.writing() || !reason || reason.length > 250) return
      const request = this.context.request
      try {
        const result = await firstValueFrom(
          this.store
            .cancelRequest(request.id, { reason }, request.customerId)
            .pipe(
              takeUntil(this.context.ownerChanged$),
              takeUntil(this.lifecycle.cancelled$),
              takeUntilDestroyed(this.destroyRef),
              takeUntilDestroyed(this.context.owner)
            ),
          { defaultValue: undefined }
        )
        if (!this.current() || !result) return
        if (!result.success) this.errorKey.set(operationsRequestCancelErrorKey(result.error.code))
        else {
          this.context.onCancelled()
          if (this.current()) this.dialog.close()
        }
      } catch {
        if (this.current()) this.errorKey.set(operationsRequestCancelErrorKey("UNKNOWN"))
      }
    })
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.pending() && this.dialog.open) this.dialog.close()
  }
}
