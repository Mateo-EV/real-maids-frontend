import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { form, FormField, FormRoot, submit, validate } from "@angular/forms/signals"
import { firstValueFrom, Observable, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmFieldImports } from "@spartan-ng/helm/field"
import { HlmInputImports } from "@spartan-ng/helm/input"
import { HlmNativeSelectImports } from "@spartan-ng/helm/native-select"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { CustomerType } from "../../../domain/entities/customer.entity"
import { CustomerErrorCode } from "../../../domain/errors/customer.error"
import { CustomerAcquisitionStore } from "../../state/customer-acquisition.store"
import { customerDialogLifecycle } from "../customer-editor/customer-dialog-lifecycle"
import { AppLocale } from "@/app/core/i18n/locale"
import {
  CrmLeadDetailMessageKey,
  crmLeadDetailFieldFailure,
  crmLeadDetailLocale,
  crmLeadDetailMessage,
  crmLeadDetailWriteErrorKey
} from "../../i18n/crm-lead-detail.messages"

interface ConversionContext {
  leadId: number
  name: string
  owner: DestroyRef
  ownerChanged$: Observable<void>
  current: () => boolean
  /**
   * Reactive language of the opening page. The overlay attaches this dialog from the root injector,
   * outside the `/admin` shell scope, so the opener hands its own reader over.
   */
  language?: () => AppLocale | undefined
  /** The account flag is the caller's request, not a server field: conversion returns a Customer. */
  onConfirmed: (customerId: number, accountCreated: boolean) => void
}

/**
 * `403` is authoritative and never rendered as server copy; conversion needs both permissions. The
 * remaining codes reuse the flow catalog, so no failure string is frozen at write time.
 */
function conversionWriteErrorKey(code: CustomerErrorCode): CrmLeadDetailMessageKey {
  switch (code) {
    case "FORBIDDEN":
      return "conversion.forbidden"
    case "LEAD_NOT_FOUND":
      return "conversion.leadMissing"
    case "NETWORK":
      return "conversion.network"
    default:
      return crmLeadDetailWriteErrorKey(code)
  }
}

@Component({
  selector: "app-lead-conversion-dialog",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormField,
    FormRoot,
    HlmDialogImports,
    HlmButtonImports,
    HlmFieldImports,
    HlmInputImports,
    HlmNativeSelectImports,
    HlmAlertImports,
    HlmSpinnerImports
  ],
  templateUrl: "./lead-conversion-dialog.html"
})
export class LeadConversionDialog {
  readonly context = injectBrnDialogContext<ConversionContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly store = inject(CustomerAcquisitionStore)
  /** Copy locale: the handed-over language, otherwise this dialog's own (root) scope. */
  readonly language = computed(() => crmLeadDetailLocale(this.context.language))
  t(key: CrmLeadDetailMessageKey): string {
    return crmLeadDetailMessage(this.language(), key)
  }
  readonly errorKey = signal<CrmLeadDetailMessageKey | null>(null)
  /** A documented marker owns one input; `null` means the general alert instead. */
  readonly fieldError = signal<{
    field: "email" | "password"
    key: CrmLeadDetailMessageKey
  } | null>(null)
  readonly types = computed(() => [
    { value: CustomerType.RESIDENTIAL, label: this.t("conversion.typeResidential") },
    { value: CustomerType.COMMERCIAL, label: this.t("conversion.typeCommercial") }
  ])
  /** The validation kind selects its copy at render time, never a frozen string. */
  validationMessage(kind: string): string {
    return this.t(kind === "required" ? "conversion.passwordRequired" : "conversion.requiredType")
  }
  // The account choice is off by default so an untouched conversion keeps behaving as before.
  readonly model = signal({ type: "", createAccount: false, password: "" })
  readonly createAccount = () => this.model().createAccount
  private selectedType(): CustomerType | undefined {
    return this.types().find(type => type.value === this.model().type)?.value
  }
  readonly profile = form(this.model, path => {
    validate(path.type, () => (this.selectedType() ? undefined : { kind: "choice" }))
    validate(path.password, ({ value }) =>
      this.createAccount() && value().length === 0 ? { kind: "required" } : undefined
    )
  })
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.errorKey.set("write.session")
  )
  private current(): boolean {
    return (
      !this.context.owner.destroyed &&
      this.context.current() &&
      this.lifecycle.current() &&
      this.dialog.open
    )
  }
  clearFieldError(): void {
    this.fieldError.set(null)
  }
  /** The marker belongs to the current choice, so changing it starts the feedback over. */
  accountToggled(): void {
    this.clearFieldError()
  }
  /**
   * The account intent that travels with the confirmation: the flag is explicit `true` only when the
   * choice is ticked, and an unticked box sends no account key at all. Password bytes are never
   * trimmed and only travel with `true`.
   */
  private accountParams(): { createAccount: boolean; password: string } | undefined {
    return this.createAccount()
      ? { createAccount: true, password: this.model().password }
      : undefined
  }
  private reportFailure(code: CustomerErrorCode): void {
    const failure = crmLeadDetailFieldFailure(code)
    if (failure && (failure.field === "email" || this.createAccount())) {
      this.errorKey.set(null)
      this.fieldError.set(failure)
      return
    }
    this.fieldError.set(null)
    this.errorKey.set(failure ? failure.key : conversionWriteErrorKey(code))
  }
  save(): Promise<boolean> {
    if (!this.current() || this.profile().submitting() || this.store.writing())
      return Promise.resolve(false)
    this.errorKey.set(null)
    this.fieldError.set(null)
    return submit(this.profile, async () => {
      const type = this.selectedType()
      if (!type || !this.current()) return
      const account = this.accountParams()
      try {
        const result = await firstValueFrom(
          this.store
            .convertLead({
              leadId: this.context.leadId,
              type,
              ...(account ?? {})
            })
            .pipe(
              takeUntil(this.context.ownerChanged$),
              takeUntil(this.lifecycle.cancelled$),
              takeUntilDestroyed(this.destroyRef),
              takeUntilDestroyed(this.context.owner)
            ),
          { defaultValue: undefined }
        )
        if (!this.current() || !result) return
        if (!result.success) this.reportFailure(result.error.code)
        else {
          // The HTTP boundary validates the full Customer and captured lead ownership.
          // Repeats can return a previously linked customer with a different stored type.
          const customer = result.data
          if (
            customer.leadId !== this.context.leadId ||
            !Number.isInteger(customer.id) ||
            customer.id <= 0 ||
            customer.id > 2147483647
          ) {
            this.errorKey.set(crmLeadDetailWriteErrorKey("INVALID_RESPONSE"))
            return
          }
          this.context.onConfirmed(customer.id, !!account)
          if (this.current()) this.dialog.close()
        }
      } catch {
        if (this.current()) this.errorKey.set("conversion.network")
      }
    })
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.profile().submitting() && this.dialog.open)
      this.dialog.close()
  }
}
