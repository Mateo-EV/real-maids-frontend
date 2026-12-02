import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  Signal,
  signal
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { firstValueFrom, Observable, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { Property } from "../../../domain/entities/property.entity"
import { CustomerPropertiesStore } from "../../state/customer-properties.store"
import {
  CrmCustomerDetailMessageKey,
  crmCustomerDetailMessage,
  crmCustomerDetailWriteErrorKey
} from "../../i18n/crm-customer-detail.messages"
import { customerDialogLifecycle } from "../customer-editor/customer-dialog-lifecycle"

export interface PropertyStatusContext {
  customerId: number
  customerName: string
  property: Property
  isActive: boolean
  owner: DestroyRef
  ownerChanged$: Observable<void>
  current: () => boolean
  onChanged: () => void
  /**
   * T5/S1: the reactive locale of the page that opens this dialog. The dialog is created by the root
   * `HlmDialogService`, so its component injector is the root one and the `/admin` scope the shell
   * installs is not reachable from here; the consumer hands over the language it renders. Optional
   * on purpose: a consumer that passes no locale keeps the previous behaviour, because the root
   * scope reports no verified session and therefore resolves the Spanish source.
   */
  locale?: Signal<AppLocale>
}

@Component({
  selector: "app-property-status-dialog",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmDialogImports, HlmButtonImports, HlmAlertImports, HlmSpinnerImports],
  template: `
    <!-- T5/S1: copy resolved from the locale the opening page hands over; supplied values raw. -->
    <hlm-dialog-header>
      <h2 hlmDialogTitle>
        {{
          t(context.isActive ? "propertyStatus.activateTitle" : "propertyStatus.deactivateTitle")
        }}
      </h2>
      <p hlmDialogDescription>{{ t("propertyStatus.description") }}</p>
    </hlm-dialog-header>
    <div class="my-3 rounded-lg border bg-muted p-3">
      <p class="break-words font-semibold">
        {{ context.customerName }} · #{{ context.customerId }}
      </p>
      <p class="break-words">
        {{ context.property.alias ?? t("properties.noAlias") }} · #{{ context.property.id }}
      </p>
      <p class="break-words text-sm">{{ context.property.address }}</p>
      <p class="mt-2 text-sm">
        {{ t(context.property.isActive ? "properties.active" : "properties.inactive") }} →
        {{ t(context.isActive ? "properties.active" : "properties.inactive") }}
      </p>
    </div>
    <p class="text-sm">
      {{ t("propertyStatus.effect") }}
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
          <hlm-spinner [aria-label]="t('propertyStatus.busy')" />
        }
        {{
          submitting()
            ? t("propertyStatus.confirmPending")
            : t(
                context.isActive
                  ? "propertyStatus.confirmActivate"
                  : "propertyStatus.confirmDeactivate"
              )
        }}
      </button>
    </hlm-dialog-footer>
  `
})
export class PropertyStatusDialog {
  readonly context = injectBrnDialogContext<PropertyStatusContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly properties = inject(CustomerPropertiesStore)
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

  /** Copy of this dialog in the locale the opening page applies, placeholders resolved. */
  t(key: CrmCustomerDetailMessageKey, params?: MessageParams): string {
    return crmCustomerDetailMessage(this.locale(), key, params)
  }

  private current(): boolean {
    return (
      !this.context.owner.destroyed &&
      this.context.current() &&
      this.lifecycle.current() &&
      this.dialog.open
    )
  }
  async confirm(): Promise<void> {
    if (!this.current() || this.submitting() || this.properties.pendingWrites() > 0) return
    this.submitting.set(true)
    this.errorKey.set(null)
    try {
      const result = await firstValueFrom(
        this.properties
          .setPropertyStatus(
            this.context.customerId,
            this.context.property.id,
            this.context.isActive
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
      if (!result.success) {
        const code = result.error.code
        this.errorKey.set(
          code === "PROPERTY_NOT_FOUND" || code === "NOT_FOUND"
            ? "propertyEditor.notFound"
            : code === "CONFLICT"
              ? "propertyStatus.conflict"
              : code === "INVALID_INPUT"
                ? "propertyStatus.invalidInput"
                : code === "INVALID_RESPONSE"
                  ? "propertyStatus.invalidResponse"
                  : crmCustomerDetailWriteErrorKey(code)
        )
      } else {
        this.context.onChanged()
        if (this.current()) this.dialog.close()
      }
    } catch {
      if (this.current()) this.errorKey.set("propertyStatus.unconfirmed")
    } finally {
      if (!this.destroyRef.destroyed) this.submitting.set(false)
    }
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.submitting() && this.dialog.open) this.dialog.close()
  }
}
