import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Signal,
  signal
} from "@angular/core"
import { FIELD_STAFF_ROLE_NAME } from "@/app/features/auth/presentation/routing/audience-navigation"
import {
  applyWhen,
  email,
  form,
  FormField,
  FormRoot,
  minLength,
  maxLength,
  required,
  submit,
  validate
} from "@angular/forms/signals"
import { firstValueFrom } from "rxjs"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { connectUserDialogDismissal } from "../user-dialog-dismissal"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmFieldImports } from "@spartan-ng/helm/field"
import { HlmInputImports } from "@spartan-ng/helm/input"
import { HlmNativeSelectImports } from "@spartan-ng/helm/native-select"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { Lang, User } from "../../../domain/entities/user.entity"
import { UserErrorCode } from "../../../domain/errors/user.error"
import {
  CUSTOMER_ROLE_NAME,
  CreateUserParams,
  CustomerType,
  isCustomerType
} from "../../../domain/params/create-user.params"
import { RolesStore } from "../../state/roles.store"
import { UserStore } from "../../state/user.store"
import { UserSavedEvent, userFieldError } from "./user-write-feedback"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import {
  IamUserDialogsMessageKey,
  iamUserDialogsMessage,
  iamUserWriteErrorKey
} from "../../i18n/iam-user-dialogs.messages"

export interface UserEditorContext {
  user: User | null
  onSaved: (saved?: UserSavedEvent) => void
  /**
   * T6e/S1: the reactive locale of the page that opens this dialog. `HlmDialogService` creates the
   * editor from the root injector, where the `/admin` scope the shell installs is not reachable, so
   * the consumer hands over the language it renders. Optional on purpose: a consumer that passes no
   * locale keeps the previous behaviour, because the root scope reports no verified session and
   * therefore resolves the Spanish source.
   */
  locale?: Signal<AppLocale>
}

/**
 * Identity, not ACL: `PERSONAL_CAMPO` is the label `PerfilResponse.rol` returns for the field staff
 * audience, the same one the auth routing names `FIELD_STAFF_ROLE_NAME`.
 */

@Component({
  selector: "app-user-editor",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormField,
    FormRoot,
    HlmDialogImports,
    HlmButtonImports,
    HlmFieldImports,
    HlmInputImports,
    HlmNativeSelectImports,
    HlmSpinnerImports,
    HlmAlertImports
  ],
  templateUrl: "./user-editor.html",
  styleUrl: "./user-editor.css"
})
export class UserEditor {
  readonly context = injectBrnDialogContext<UserEditorContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly users = inject(UserStore)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  readonly roles = inject(RolesStore)
  /** General write failure as a copy key; the template resolves it in the applied locale. */
  private readonly errorKey = signal<IamUserDialogsMessageKey | null>(null)
  /** Documented 409 marker rendered on the email input instead of the general alert. */
  private readonly emailErrorKey = signal<IamUserDialogsMessageKey | null>(null)
  /** Resolved copy of the stored failure, kept in sync for the editor's existing consumers. */
  readonly error = signal("")
  readonly emailError = signal("")
  readonly model = signal({
    name: this.context.user?.name ?? "",
    email: this.context.user?.email ?? "",
    password: "",
    lang: this.context.user?.lang ?? Lang.ES,
    isActive: this.context.user?.isActive ?? true,
    roleId: this.context.user ? String(this.context.user.roleId) : "",
    customerType: "" as CustomerType | "",
    phone: ""
  })
  readonly availableRoles = computed(() =>
    this.roles.roles().filter(role => role.isActive || role.id === this.context.user?.roleId)
  )
  readonly selectedRole = computed(() =>
    this.availableRoles().find(role => String(role.id) === this.model().roleId)
  )
  /**
   * Only a new CLIENTE account creates the customer row; editing sends the profile `PUT`, which
   * has no `tipo`/`telefono` and never creates a customer.
   */
  readonly customerAccountRequired = computed(
    () => !this.context.user && this.selectedRole()?.name === CUSTOMER_ROLE_NAME
  )
  /**
   * Only a new PERSONAL_CAMPO account is announced: the staff record that decides what «Mis
   * servicios» shows is linked from RRHH, never from this alta, so editing keeps its flow.
   */
  readonly staffAccountNotice = computed(
    () => !this.context.user && this.selectedRole()?.name === FIELD_STAFF_ROLE_NAME
  )
  readonly userForm = form(this.model, path => {
    // Validators carry the copy of the applied locale: the `validate` callbacks and the built-in
    // `message` functions run inside the reactive validation, so a confirmed language change
    // re-renders the message instead of freezing the previous one.
    validate(path.name, ({ value }) =>
      value().trim() ? undefined : { kind: "required", message: this.t("validation.nameRequired") }
    )
    required(path.email, { message: () => this.t("validation.emailRequired") })
    email(path.email, { message: () => this.t("validation.emailInvalid") })
    applyWhen(
      path.password,
      ({ value }) => value() !== "" || !this.context.user,
      password => {
        minLength(password, 8, { message: () => this.t("validation.passwordMin") })
        maxLength(password, 64, { message: () => this.t("validation.passwordMax") })
      }
    )
    validate(path.password, ({ value }) => {
      const password = value()
      if (password === "" && this.context.user) return undefined
      if (password === "")
        return { kind: "required", message: this.t("validation.passwordRequired") }
      return password.length >= 8 &&
        password.length <= 64 &&
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/.test(password)
        ? undefined
        : { kind: "password", message: this.t("validation.passwordPolicy") }
    })
    // required(path.roleId, { message: "Selecciona un rol." })
    validate(path.roleId, ({ value }) =>
      this.availableRoles().some(role => String(role.id) === value())
        ? undefined
        : { kind: "role", message: this.t("validation.roleRequired") }
    )
    // The customer row created with a CLIENTE account requires its type; the other roles never
    // request a customer, so these fields stay valid and unused for them.
    validate(path.customerType, ({ value }) =>
      this.customerAccountRequired() && !isCustomerType(value())
        ? { kind: "customerType", message: this.t("validation.customerTypeRequired") }
        : undefined
    )
    validate(path.phone, ({ value }) => {
      if (!this.customerAccountRequired()) return undefined
      const phone = value().trim()
      return phone && !/^\+?[0-9 ()-]{7,30}$/.test(phone)
        ? { kind: "phone", message: this.t("validation.phoneInvalid") }
        : undefined
    })
    validate(path.lang, ({ value }) =>
      value() === Lang.ES || value() === Lang.EN
        ? undefined
        : { kind: "language", message: this.t("validation.languageRequired") }
    )
  })

  constructor() {
    connectUserDialogDismissal(this.destroyRef, () => this.cancel())
  }

  /** Copy of this dialog in the locale the page renders, placeholders resolved. */
  t(key: IamUserDialogsMessageKey, params?: MessageParams): string {
    return iamUserDialogsMessage(this.locale(), key, params)
  }

  /** General failure resolved from its key, so a locale change re-renders the visible alert. */
  readonly errorText = computed(() => {
    const key = this.errorKey()
    return key ? this.t(key) : ""
  })

  /** Email conflict resolved from its key, rendered on the input it belongs to. */
  readonly emailErrorText = computed(() => {
    const key = this.emailErrorKey()
    return key ? this.t(key) : ""
  })

  save(): Promise<boolean> {
    if (this.destroyRef.destroyed || this.userForm().submitting()) return Promise.resolve(false)
    this.clearFeedback()
    return submit(this.userForm, async () => {
      const value = this.model()
      const customerCreated = this.customerAccountRequired()
      // Defense in depth: the form already requires the type, and nothing leaves without it.
      if (customerCreated && !isCustomerType(value.customerType)) return undefined
      const params: CreateUserParams = {
        name: value.name.trim(),
        email: value.email.trim(),
        password: value.password,
        lang: value.lang,
        isActive: value.isActive,
        roleId: Number(value.roleId),
        ...this.customerParams()
      }
      try {
        const request = this.context.user
          ? this.users.updateUserById(this.context.user.id, {
              ...params,
              ...(params.password ? { password: params.password } : {})
            })
          : this.users.createUser(params)
        const result = await firstValueFrom(request.pipe(takeUntilDestroyed(this.destroyRef)), {
          defaultValue: undefined
        })
        if (this.destroyRef.destroyed || !result) return undefined
        if (result.success) {
          this.context.onSaved({
            created: !this.context.user,
            customerCreated,
            customerId: result.data.customerId
          })
          this.dialog.close()
        } else {
          this.reportFailure(result.error.code, customerCreated)
        }
      } catch {
        if (this.destroyRef.destroyed) return undefined
        this.reportFailure("UNEXPECTED", customerCreated)
      }
      return undefined
    })
  }

  /** The email is shared between accounts and customers, so its conflict stays on that input. */
  private reportFailure(code: UserErrorCode, customerCreated: boolean): void {
    const field = userFieldError(code)
    if (field) {
      this.errorKey.set(null)
      this.error.set("")
      this.emailErrorKey.set(field.key)
      this.emailError.set(this.t(field.key))
      return
    }
    this.emailErrorKey.set(null)
    this.emailError.set("")
    const key = iamUserWriteErrorKey(code, { customerCreated })
    this.errorKey.set(key)
    this.error.set(this.t(key))
  }

  /** Drops both stored failures, their keys and the copy already resolved from them. */
  private clearFeedback(): void {
    this.errorKey.set(null)
    this.emailErrorKey.set(null)
    this.error.set("")
    this.emailError.set("")
  }

  clearEmailError(): void {
    this.emailErrorKey.set(null)
    this.emailError.set("")
  }

  /** Leaving CLIENTE drops the account-only fields and their validation state. */
  roleChanged(): void {
    this.clearFeedback()
    if (this.customerAccountRequired()) return
    this.model.update(value => ({ ...value, customerType: "", phone: "" }))
    this.userForm.customerType().reset()
    this.userForm.phone().reset()
  }

  cancel(): void {
    if (!this.destroyRef.destroyed && !this.userForm().submitting() && this.dialog.open)
      this.dialog.close()
  }

  /** Account-only data travels only with a CLIENTE alta; the other roles never see these keys. */
  private customerParams(): Pick<CreateUserParams, "customerType" | "phone"> {
    if (!this.customerAccountRequired()) return {}
    const phone = this.model().phone.trim()
    const customerType = this.model().customerType
    return {
      ...(customerType ? { customerType } : {}),
      ...(phone ? { phone } : {})
    }
  }
}
