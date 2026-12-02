import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Signal,
  signal
} from "@angular/core"
import { form, FormField, FormRoot, submit, validate } from "@angular/forms/signals"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { firstValueFrom, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmFieldImports } from "@spartan-ng/helm/field"
import { HlmInputImports } from "@spartan-ng/helm/input"
import { HlmNativeSelectImports } from "@spartan-ng/helm/native-select"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { Customer, CustomerType } from "../../../domain/entities/customer.entity"
import { CustomerErrorCode } from "../../../domain/errors/customer.error"
import { CustomersStore } from "../../state/customers.store"
import {
  CustomerEditorFieldFailure,
  CustomerEditorMessageKey,
  customerEditorFieldFailure,
  customerEditorWriteErrorKey,
  crmCustomerEditorMessage
} from "../../i18n/crm-customer-editor.messages"
import { customerDialogLifecycle } from "./customer-dialog-lifecycle"

export interface CustomerEditorContext {
  customer: Customer | null
  owner: DestroyRef
  onSaved: () => void
  /**
   * T5f/S1: the reactive locale of the page that opens this dialog. The dialog is created by the
   * root `HlmDialogService`, so its component injector is the root one and the `/admin` scope the
   * shell installs is not reachable from here; the consumer hands over the language it renders.
   * Optional on purpose: a consumer that passes no locale keeps the previous behaviour, because the
   * root scope reports no verified session and therefore resolves the Spanish source.
   */
  locale?: Signal<AppLocale>
}

/** Portal account state of the captured record; `none` also covers a legacy payload without a state. */
type AccountState = "none" | "active" | "inactive" | "unknown"

/** Fields with authored validation copy; the same `maxLength` kind means a different limit each. */
type ValidationField = "name" | "type" | "email" | "phone" | "password"

@Component({
  selector: "app-customer-editor",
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
  templateUrl: "./customer-editor.html"
})
export class CustomerEditor {
  readonly context = injectBrnDialogContext<CustomerEditorContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly customers = inject(CustomersStore)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  /** Write failure as a copy key; the message is resolved in the template, never stored frozen. */
  readonly errorKey = signal<CustomerEditorMessageKey | null>(null)
  /** Field-specific server failures already carry a documented marker; `null` means general alert. */
  readonly fieldError = signal<CustomerEditorFieldFailure | null>(null)
  readonly account = computed<AccountState>(() => {
    const customer = this.context.customer
    if (!customer) return "none"
    // A payload that predates `usuarioActivo` stays readable, but its account must not be mutated.
    if (customer.accountStateUnknown) return "unknown"
    if (customer.userId === null || customer.accountActive === null) return "none"
    return customer.accountActive ? "active" : "inactive"
  })
  readonly model = signal({
    name: this.context.customer?.name ?? "",
    type: this.context.customer?.type ?? CustomerType.RESIDENTIAL,
    email: this.context.customer?.email ?? "",
    phone: this.context.customer?.phone ?? "",
    // An active account starts checked: unchecking it is the explicit request to retire it.
    createAccount: this.account() === "active",
    password: ""
  })
  /** The account is being created or recreated, so a password and the customer email are required. */
  readonly accountRequested = computed(
    () => this.model().createAccount && this.account() !== "active"
  )
  readonly retireRequested = computed(
    () => this.account() === "active" && !this.model().createAccount
  )
  /** Deactivation cuts portal access immediately, so it needs an explicit second step. */
  readonly retireConfirmed = signal(false)
  readonly retireBlocked = computed(() => this.retireRequested() && !this.retireConfirmed())
  /** Account state as a copy key; the template resolves it in the applied locale. */
  readonly accountStateKey = computed<CustomerEditorMessageKey>(() => {
    switch (this.account()) {
      case "active":
        return "account.stateActive"
      case "inactive":
        return "account.stateInactive"
      case "unknown":
        return "account.stateUnknown"
      default:
        return "account.stateNone"
    }
  })
  /** Label of the tri-state switch, as a copy key of the current account state. */
  readonly accountToggleKey = computed<CustomerEditorMessageKey>(() => {
    switch (this.account()) {
      case "active":
        return "account.toggleKeep"
      case "inactive":
        return "account.toggleRecreate"
      default:
        return "account.toggleCreate"
    }
  })
  /** Validation kinds → copy keys, per field: `maxLength` documents a different limit each time. */
  private readonly validationKeys: Readonly<
    Record<ValidationField, Readonly<Record<string, CustomerEditorMessageKey>>>
  > = {
    name: { required: "validation.nameRequired", maxLength: "validation.nameMax" },
    type: { type: "validation.typeRequired" },
    email: {
      maxLength: "validation.emailMax",
      accountEmail: "validation.accountEmail",
      email: "validation.emailInvalid"
    },
    phone: { maxLength: "validation.phoneMax", phone: "validation.phoneInvalid" },
    password: { required: "validation.passwordRequired" }
  }
  readonly profile = form(this.model, path => {
    // Validators return the documented kind only: the copy is resolved when the dialog renders, so a
    // language change with the dialog open re-renders the message instead of freezing the old one.
    validate(path.name, ({ value }) => {
      const name = value().trim()
      return !name ? { kind: "required" } : name.length > 150 ? { kind: "maxLength" } : undefined
    })
    validate(path.type, ({ value }) =>
      Object.values(CustomerType).includes(value()) ? undefined : { kind: "type" }
    )
    validate(path.email, ({ value }) => {
      const email = value().trim()
      return email.length > 120
        ? { kind: "maxLength" }
        : !email && this.accountRequested()
          ? { kind: "accountEmail" }
          : email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
            ? { kind: "email" }
            : undefined
    })
    validate(path.phone, ({ value }) => {
      const phone = value().trim()
      return phone.length > 30
        ? { kind: "maxLength" }
        : phone && !/^\+?[0-9 ()-]{7,30}$/.test(phone)
          ? { kind: "phone" }
          : undefined
    })
    validate(path.password, ({ value }) =>
      this.accountRequested() && value().length === 0 ? { kind: "required" } : undefined
    )
  })
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.errorKey.set(customerEditorWriteErrorKey("UNAUTHENTICATED"))
  )

  /** Copy of this dialog in the locale the opening page applies, placeholders resolved. */
  t(key: CustomerEditorMessageKey, params?: MessageParams): string {
    return crmCustomerEditorMessage(this.locale(), key, params)
  }

  /** Validation copy of `field` for `kind`, resolved at render time in the applied locale. */
  validationCopy(field: ValidationField, kind: string): string {
    return this.t(this.validationKeys[field][kind] ?? "validation.invalid")
  }

  /**
   * The tri-state the form emits. `undefined` is the absent state that never touches the account;
   * `true` creates/reactivates and `false` retires an active account. Password bytes are never
   * trimmed and only travel with `true`.
   */
  private accountParams(): { createAccount?: boolean; password?: string } {
    // Unknown state: the account is never touched from a record this client cannot describe.
    if (this.account() === "unknown") return {}
    if (this.account() === "active") {
      if (this.model().createAccount) return {}
      return this.retireConfirmed() ? { createAccount: false } : {}
    }
    return this.model().createAccount
      ? { createAccount: true, password: this.model().password }
      : {}
  }
  private reportFailure(code: CustomerErrorCode): void {
    const failure = customerEditorFieldFailure(code)
    if (failure && (failure.field === "email" || this.accountRequested())) {
      this.errorKey.set(null)
      this.fieldError.set(failure)
      return
    }
    this.fieldError.set(null)
    this.errorKey.set(failure ? failure.key : customerEditorWriteErrorKey(code))
  }
  clearFieldError(): void {
    this.fieldError.set(null)
  }
  /** Any account toggle starts the confirmation over: it belongs to the current desired state. */
  accountToggled(): void {
    this.retireConfirmed.set(false)
    this.clearFieldError()
  }
  confirmRetire(): void {
    this.retireConfirmed.set(true)
    this.clearFieldError()
  }
  keepAccount(): void {
    this.model.update(value => ({ ...value, createAccount: true }))
    this.retireConfirmed.set(false)
    this.clearFieldError()
  }
  save(): Promise<boolean> {
    if (
      this.context.owner.destroyed ||
      !this.lifecycle.current() ||
      this.profile().submitting() ||
      this.customers.writePending() ||
      this.retireBlocked()
    )
      return Promise.resolve(false)
    this.errorKey.set(null)
    this.fieldError.set(null)
    return submit(this.profile, async () => {
      if (this.retireBlocked()) return
      const value = this.model()
      const params = {
        name: value.name.trim(),
        type: value.type,
        email: value.email.trim() || null,
        phone: value.phone.trim() || null,
        ...this.accountParams()
      }
      try {
        const request = this.context.customer
          ? this.customers.updateCustomer({ id: this.context.customer.id, ...params })
          : this.customers.createCustomer(params)
        const result = await firstValueFrom(
          request.pipe(
            takeUntil(this.lifecycle.cancelled$),
            takeUntilDestroyed(this.destroyRef),
            takeUntilDestroyed(this.context.owner)
          ),
          { defaultValue: undefined }
        )
        if (this.context.owner.destroyed || !this.lifecycle.current() || !result) return
        if (!result.success) this.reportFailure(result.error.code)
        else {
          this.context.onSaved()
          if (this.lifecycle.current()) this.dialog.close()
        }
      } catch {
        if (this.lifecycle.current()) this.errorKey.set(customerEditorWriteErrorKey("UNEXPECTED"))
      }
    })
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.profile().submitting() && this.dialog.open)
      this.dialog.close()
  }
}
