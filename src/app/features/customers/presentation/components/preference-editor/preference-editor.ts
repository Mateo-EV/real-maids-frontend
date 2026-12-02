import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  Signal,
  signal
} from "@angular/core"
import { NgTemplateOutlet } from "@angular/common"
import { disabled, form, FormField, FormRoot, submit, validate } from "@angular/forms/signals"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { firstValueFrom, Observable, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmFieldImports } from "@spartan-ng/helm/field"
import { HlmInputImports } from "@spartan-ng/helm/input"
import { HlmTextareaImports } from "@spartan-ng/helm/textarea"
import { HlmNativeSelectImports } from "@spartan-ng/helm/native-select"
import { HlmCheckboxImports } from "@spartan-ng/helm/checkbox"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { CustomerPreference } from "../../../domain/entities/customer-preference.entity"
import { CreateCustomerPreferenceParams } from "../../../domain/params/customer-relations.params"
import { CustomerRelationsStore } from "../../state/customer-relations.store"
import {
  CrmCustomerRelationsMessageKey,
  crmCustomerRelationsMessage,
  crmCustomerRelationsPreferenceWriteKey
} from "../../i18n/crm-customer-relations.messages"
import { customerDialogLifecycle } from "../customer-editor/customer-dialog-lifecycle"
import { PreferencePropertyChoices } from "../customer-preferences/preference-property-choices"

export interface PreferenceEditorContext {
  customerId: number
  customerName: string
  preference: CustomerPreference | null
  choices: () => PreferencePropertyChoices
  owner: DestroyRef
  ownerChanged$: Observable<void>
  current: () => boolean
  /**
   * T5/S1: the reactive locale of the panel that opens this dialog. The dialog is created by the
   * root `HlmDialogService`, so its component injector is the root one and the `/admin` scope the
   * shell installs is not reachable from here; the consumer hands the language it renders over.
   * Optional on purpose: a consumer that passes no locale keeps the previous behaviour, because the
   * root scope reports no verified session and therefore resolves the Spanish source.
   */
  locale?: Signal<AppLocale>
  onSaved: () => void
}
/** Fields with authored validation copy; each `maxLength` documents its own limit. */
type ValidationField = "type" | "detail" | "propertyId"

@Component({
  selector: "app-preference-editor",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    FormField,
    FormRoot,
    HlmDialogImports,
    HlmButtonImports,
    HlmFieldImports,
    HlmInputImports,
    HlmTextareaImports,
    HlmNativeSelectImports,
    HlmCheckboxImports,
    HlmAlertImports,
    HlmSpinnerImports
  ],
  templateUrl: "./preference-editor.html"
})
export class PreferenceEditor {
  readonly context = injectBrnDialogContext<PreferenceEditorContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly relations = inject(CustomerRelationsStore)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  /** Write failure as a copy key; the message is resolved in the template, never stored frozen. */
  readonly errorKey = signal<CrmCustomerRelationsMessageKey | null>(null)
  readonly model = signal({
    propertyId:
      this.context.preference?.propertyId == null
        ? "general"
        : String(this.context.preference.propertyId),
    type: this.context.preference?.type ?? "",
    detail: this.context.preference?.detail ?? "",
    isActive: this.context.preference?.isActive ?? true
  })
  readonly unknownScope = computed(() => !this.validScope(this.model().propertyId))
  private validScope(value: string): boolean {
    return value === "general" || this.context.choices().items.some(p => String(p.id) === value)
  }
  readonly profile = form(this.model, path => {
    disabled(path.isActive, () => this.relations.pendingPreferenceWrites() > 0)
    // Validators return the documented kind only: the copy is resolved when the dialog renders, so a
    // language change with the dialog open re-renders the message instead of freezing the old one.
    for (const key of ["type", "detail"] as const)
      validate(path[key], ({ value }) => (!value().trim() ? { kind: "required" } : undefined))
    validate(path.type, ({ value }) =>
      value().trim().length > 50 ? { kind: "maxLength" } : undefined
    )
    validate(path.propertyId, ({ value }) =>
      !this.validScope(value()) ? { kind: "scope" } : undefined
    )
  })
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.errorKey.set(crmCustomerRelationsPreferenceWriteKey("UNAUTHENTICATED"))
  )
  /** Resolved copy of this dialog in the locale the opening panel applies. */
  t(key: CrmCustomerRelationsMessageKey, params?: MessageParams): string {
    return crmCustomerRelationsMessage(this.locale(), key, params)
  }
  /** Validation copy of `field` for `kind`, resolved at render time in the applied locale. */
  validationCopy(field: ValidationField, kind: string): string {
    return kind === "maxLength"
      ? this.t("preferenceDialog.error.maxLength", { max: 50 })
      : kind === "scope"
        ? this.t("preferenceDialog.error.scope")
        : field === "type" || field === "detail"
          ? this.t("preferenceDialog.error.required")
          : this.t("common.required")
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
    if (
      !this.current() ||
      this.profile().submitting() ||
      this.relations.pendingPreferenceWrites() > 0
    )
      return Promise.resolve(false)
    this.errorKey.set(null)
    return submit(this.profile, async () => {
      const v = this.model()
      // Recheck the live owner projection at dispatch; never coerce an unknown association to null.
      if (!this.validScope(v.propertyId)) return
      const params: CreateCustomerPreferenceParams = {
        propertyId: v.propertyId === "general" ? null : Number(v.propertyId),
        type: v.type.trim(),
        detail: v.detail.trim(),
        isActive: v.isActive
      }
      try {
        const request = this.context.preference
          ? this.relations.updatePreference(this.context.customerId, {
              id: this.context.preference.id,
              ...params
            })
          : this.relations.createPreference(this.context.customerId, params)
        const result = await firstValueFrom(
          request.pipe(
            takeUntil(this.context.ownerChanged$),
            takeUntil(this.lifecycle.cancelled$),
            takeUntilDestroyed(this.destroyRef),
            takeUntilDestroyed(this.context.owner)
          ),
          { defaultValue: undefined }
        )
        if (!this.current() || !result) return
        if (!result.success)
          this.errorKey.set(crmCustomerRelationsPreferenceWriteKey(result.error.code))
        else {
          this.context.onSaved()
          if (this.current()) this.dialog.close()
        }
      } catch {
        if (this.current()) this.errorKey.set("preferenceDialog.unconfirmed")
      }
    })
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.profile().submitting() && this.dialog.open)
      this.dialog.close()
  }
}
