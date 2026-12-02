import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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
import { HlmCheckboxImports } from "@spartan-ng/helm/checkbox"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { CustomerContact } from "../../../domain/entities/customer-contact.entity"
import { CreateCustomerContactParams } from "../../../domain/params/customer-relations.params"
import { CustomerRelationsStore } from "../../state/customer-relations.store"
import {
  CrmCustomerRelationsMessageKey,
  crmCustomerRelationsContactWriteKey,
  crmCustomerRelationsMessage
} from "../../i18n/crm-customer-relations.messages"
import { customerDialogLifecycle } from "../customer-editor/customer-dialog-lifecycle"

export interface ContactEditorContext {
  customerId: number
  customerName: string
  contact: CustomerContact | null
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
/** Fields with authored validation copy; the same `maxLength` kind documents a different limit. */
type ValidationField = "name" | "position" | "email" | "phone"

@Component({
  selector: "app-contact-editor",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    FormField,
    FormRoot,
    HlmDialogImports,
    HlmButtonImports,
    HlmFieldImports,
    HlmInputImports,
    HlmCheckboxImports,
    HlmAlertImports,
    HlmSpinnerImports
  ],
  templateUrl: "./contact-editor.html"
})
export class ContactEditor {
  readonly context = injectBrnDialogContext<ContactEditorContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly relations = inject(CustomerRelationsStore)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  /** Write failure as a copy key; the message is resolved in the template, never stored frozen. */
  readonly errorKey = signal<CrmCustomerRelationsMessageKey | null>(null)
  private readonly maxLength: Readonly<Record<ValidationField, number>> = {
    name: 120,
    position: 80,
    email: 120,
    phone: 30
  }
  readonly model = signal({
    name: this.context.contact?.name ?? "",
    position: this.context.contact?.position ?? "",
    email: this.context.contact?.email ?? "",
    phone: this.context.contact?.phone ?? "",
    isPrimary: this.context.contact?.isPrimary ?? false,
    isActive: this.context.contact?.isActive ?? true
  })
  readonly profile = form(this.model, path => {
    disabled(path.isPrimary, () => this.relations.pendingContactWrites() > 0)
    disabled(path.isActive, () => this.relations.pendingContactWrites() > 0)
    // Validators return the documented kind only: the copy is resolved when the dialog renders, so a
    // language change with the dialog open re-renders the message instead of freezing the old one.
    validate(path.name, ({ value }) => (!value().trim() ? { kind: "required" } : undefined))
    for (const key of ["name", "position", "email", "phone"] as const)
      validate(path[key], ({ value }) =>
        value().trim().length > this.maxLength[key] ? { kind: "maxLength" } : undefined
      )
    validate(path.email, ({ value }) =>
      value().trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value().trim())
        ? { kind: "email" }
        : undefined
    )
  })
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.errorKey.set(crmCustomerRelationsContactWriteKey("UNAUTHENTICATED"))
  )
  /** Resolved copy of this dialog in the locale the opening panel applies. */
  t(key: CrmCustomerRelationsMessageKey, params?: MessageParams): string {
    return crmCustomerRelationsMessage(this.locale(), key, params)
  }
  /** Validation copy of `field` for `kind`, resolved at render time in the applied locale. */
  validationCopy(field: ValidationField, kind: string): string {
    return kind === "maxLength"
      ? this.t("contactDialog.error.maxLength", { max: this.maxLength[field] })
      : this.t(
          kind === "required"
            ? "contactDialog.error.required"
            : kind === "email"
              ? "contactDialog.error.email"
              : "common.required"
        )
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
    if (!this.current() || this.profile().submitting() || this.relations.pendingContactWrites() > 0)
      return Promise.resolve(false)
    this.errorKey.set(null)
    return submit(this.profile, async () => {
      const v = this.model()
      const params: CreateCustomerContactParams = {
        name: v.name.trim(),
        position: v.position.trim() || null,
        email: v.email.trim() || null,
        phone: v.phone.trim() || null,
        isPrimary: v.isPrimary,
        isActive: v.isActive
      }
      try {
        const request = this.context.contact
          ? this.relations.updateContact(this.context.customerId, {
              id: this.context.contact.id,
              ...params
            })
          : this.relations.createContact(this.context.customerId, params)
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
          this.errorKey.set(crmCustomerRelationsContactWriteKey(result.error.code))
        else {
          this.context.onSaved()
          if (this.current()) this.dialog.close()
        }
      } catch {
        if (this.current()) this.errorKey.set("contactDialog.unconfirmed")
      }
    })
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.profile().submitting() && this.dialog.open)
      this.dialog.close()
  }
}
