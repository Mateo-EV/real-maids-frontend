import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  Signal,
  signal
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { firstValueFrom, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { Customer } from "../../../domain/entities/customer.entity"
import { CustomersStore } from "../../state/customers.store"
import {
  CrmCustomerDetailMessageKey,
  crmCustomerDetailMessage,
  crmCustomerDetailWriteErrorKey
} from "../../i18n/crm-customer-detail.messages"
import { customerDialogLifecycle } from "../customer-editor/customer-dialog-lifecycle"

export interface CustomerStatusContext {
  customer: Customer
  owner: DestroyRef
  onChanged: () => void
  /**
   * T5/S1: the reactive locale of the list that opens this dialog. The dialog is created by the root
   * `HlmDialogService`, so its component injector is the root one and the `/admin` scope the shell
   * installs is not reachable from here; the consumer hands over the language it renders. Optional
   * on purpose: a consumer that passes no locale keeps the previous behaviour, because the root
   * scope reports no verified session and therefore resolves the Spanish source.
   */
  locale?: Signal<AppLocale>
}

@Component({
  selector: "app-customer-status-dialog",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmDialogImports, HlmButtonImports, HlmAlertImports, HlmSpinnerImports],
  template: `
    <!-- T5/S1: copy resolved from the locale the opening list hands over; supplied values raw. -->
    <hlm-dialog-header>
      <h2 hlmDialogTitle>{{ t("customerStatus.title") }}</h2>
      <p hlmDialogDescription>{{ t("customerStatus.description") }}</p>
    </hlm-dialog-header>
    <div class="my-3 rounded-lg border bg-muted p-3">
      <p class="break-words font-semibold">
        {{ context.customer.name }} · #{{ context.customer.id }}
      </p>
      <p class="break-all text-sm">
        {{ context.customer.email ?? t("customerStatus.emailMissing") }}
      </p>
      <p class="mt-2 text-sm">{{ t("customerStatus.transition") }}</p>
    </div>
    <p class="text-sm">
      {{ t("customerStatus.effect") }}
    </p>
    @if (errorKey()) {
      <div hlmAlert variant="destructive" role="alert" class="my-4">
        <p hlmAlertTitle>{{ t("common.errorTitle") }}</p>
        <p hlmAlertDescription>{{ t(errorKey()!) }}</p>
      </div>
    }
    <hlm-dialog-footer class="mt-4 border-t pt-3">
      <button hlmBtn type="button" variant="outline" [disabled]="submitting()" (click)="cancel()">
        {{ t("common.cancel") }}
      </button>
      <button
        hlmBtn
        type="button"
        [disabled]="submitting()"
        [attr.aria-busy]="submitting()"
        (click)="confirm()"
      >
        @if (submitting()) {
          <hlm-spinner [aria-label]="t('customerStatus.busy')" />
        }
        {{ submitting() ? t("customerStatus.pending") : t("customerStatus.confirm") }}
      </button>
    </hlm-dialog-footer>
  `
})
export class CustomerStatusDialog {
  readonly context = injectBrnDialogContext<CustomerStatusContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly customers = inject(CustomersStore)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  readonly submitting = signal(false)
  /** Write failure as a copy key; the message is resolved in the template, never stored frozen. */
  readonly errorKey = signal<CrmCustomerDetailMessageKey | null>(null)
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.errorKey.set(crmCustomerDetailWriteErrorKey("UNAUTHENTICATED"))
  )

  /** Copy of this dialog in the locale the opening list applies, placeholders resolved. */
  t(key: CrmCustomerDetailMessageKey, params?: MessageParams): string {
    return crmCustomerDetailMessage(this.locale(), key, params)
  }

  async confirm(): Promise<void> {
    if (
      this.context.owner.destroyed ||
      !this.lifecycle.current() ||
      this.submitting() ||
      this.customers.writePending()
    )
      return
    this.submitting.set(true)
    this.errorKey.set(null)
    try {
      const result = await firstValueFrom(
        this.customers
          .setCustomerStatus({ customerId: this.context.customer.id, isActive: false })
          .pipe(
            takeUntil(this.lifecycle.cancelled$),
            takeUntilDestroyed(this.destroyRef),
            takeUntilDestroyed(this.context.owner)
          ),
        { defaultValue: undefined }
      )
      if (this.context.owner.destroyed || !this.lifecycle.current() || !result) return
      if (!result.success) this.errorKey.set(crmCustomerDetailWriteErrorKey(result.error.code))
      else {
        this.context.onChanged()
        if (this.lifecycle.current()) this.dialog.close()
      }
    } catch {
      if (this.lifecycle.current()) this.errorKey.set(crmCustomerDetailWriteErrorKey("UNEXPECTED"))
    } finally {
      if (!this.destroyRef.destroyed) this.submitting.set(false)
    }
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.submitting() && this.dialog.open) this.dialog.close()
  }
}
