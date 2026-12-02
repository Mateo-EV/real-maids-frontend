import { Component, computed, DestroyRef, inject, Signal, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { form, FormField, FormRoot, submit, validate } from "@angular/forms/signals"
import { firstValueFrom, Observable, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmFieldImports } from "@spartan-ng/helm/field"
import { HlmInputImports } from "@spartan-ng/helm/input"
import { HlmTextareaImports } from "@spartan-ng/helm/textarea"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { customerDialogLifecycle } from "@/app/features/customers/presentation/components/customer-editor/customer-dialog-lifecycle"
import { ServiceOrdersStore } from "../../state/service-orders.store"
import {
  OperationsRequestDialogsMessageKey,
  operationsRequestDialogsMessage,
  operationsRequestOrderCreateErrorKey
} from "../../i18n/operations-request-dialogs.messages"

export interface ServiceOrderCreateContext {
  requestId: number
  customerId: number
  customerName: string
  owner: DestroyRef
  ownerChanged$: Observable<void>
  current: () => boolean
  onCreated: (orderId: number) => void
  /**
   * T7/S1: reactive locale of the request detail page that opens this confirmation. The dialog is
   * created by the root `HlmDialogService`, so the `/admin` scope the shell installs is not reachable
   * from here; the consumer hands over the language it renders. Optional on purpose: a consumer that
   * passes nothing keeps the authored Spanish (the root scope reports no verified session).
   */
  locale?: Signal<AppLocale>
}

const validAmount = (value: string) =>
  value === "" || /^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(value)

@Component({
  selector: "app-service-order-create-dialog",
  imports: [
    FormField,
    FormRoot,
    HlmDialogImports,
    HlmButtonImports,
    HlmFieldImports,
    HlmInputImports,
    HlmTextareaImports,
    HlmAlertImports,
    HlmSpinnerImports
  ],
  templateUrl: "./service-order-create-dialog.html"
})
export class ServiceOrderCreateDialog {
  readonly context = injectBrnDialogContext<ServiceOrderCreateContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly orders = inject(ServiceOrdersStore)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  /** Write failure as a copy key; the message is resolved in the template, never stored frozen. */
  readonly errorKey = signal<OperationsRequestDialogsMessageKey | null>(null)
  readonly model = signal({ estimatedAmount: "", observation: "" })
  readonly profile = form(this.model, path => {
    // The validators return the documented kind only: the copy is resolved when the dialog renders.
    validate(path.estimatedAmount, ({ value }) =>
      validAmount(value()) ? undefined : { kind: "amount" }
    )
    validate(path.observation, ({ value }) =>
      value().length <= 2000 ? undefined : { kind: "length" }
    )
  })
  readonly pending = computed(() => this.profile().submitting() || this.orders.writing())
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
      const { estimatedAmount, observation } = this.model()
      if (
        !this.current() ||
        this.orders.writing() ||
        !validAmount(estimatedAmount) ||
        observation.length > 2000
      )
        return
      try {
        const result = await firstValueFrom(
          this.orders
            .createOrder(
              {
                requestId: this.context.requestId,
                estimatedAmount: estimatedAmount === "" ? null : estimatedAmount,
                observation: observation.trim() === "" ? null : observation
              },
              this.context.customerId
            )
            .pipe(
              takeUntil(this.context.ownerChanged$),
              takeUntil(this.lifecycle.cancelled$),
              takeUntilDestroyed(this.destroyRef),
              takeUntilDestroyed(this.context.owner)
            ),
          { defaultValue: undefined }
        )
        if (!this.current() || !result) return
        if (!result.success)
          this.errorKey.set(operationsRequestOrderCreateErrorKey(result.error.code))
        else {
          // The existing HTTP/store boundary validates target, linkage and owner.
          this.context.onCreated(result.data.order.id)
          if (this.current()) this.dialog.close()
        }
      } catch {
        if (this.current()) this.errorKey.set(operationsRequestOrderCreateErrorKey("UNKNOWN"))
      }
    })
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.pending() && this.dialog.open) this.dialog.close()
  }
}
