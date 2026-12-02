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
import { HlmTextareaImports } from "@spartan-ng/helm/textarea"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { Property } from "../../../domain/entities/property.entity"
import { CreatePropertyParams } from "../../../domain/params/property.params"
import { CustomerPropertiesStore } from "../../state/customer-properties.store"
import {
  CrmCustomerDetailMessageKey,
  crmCustomerDetailMessage,
  crmCustomerDetailWriteErrorKey
} from "../../i18n/crm-customer-detail.messages"
import { customerDialogLifecycle } from "../customer-editor/customer-dialog-lifecycle"

/** Documented maximum of each authored text field; also the `{max}` of its validation copy. */
const PROPERTY_LIMITS = {
  alias: 80,
  address: 200,
  city: 80,
  region: 80,
  postalCode: 15,
  accessInstructions: 2000,
  doorCode: 30,
  roomCount: 200,
  bathroomCount: 100
} as const

/** Fields with authored validation copy; the same `maxLength` kind means a different limit each. */
type PropertyField = keyof typeof PROPERTY_LIMITS

export interface PropertyEditorContext {
  customerId: number
  customerName: string
  property: Property | null
  owner: DestroyRef
  ownerChanged$: Observable<void>
  current: () => boolean
  onSaved: () => void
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
  selector: "app-property-editor",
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
    HlmTextareaImports,
    HlmAlertImports,
    HlmSpinnerImports
  ],
  templateUrl: "./property-editor.html"
})
export class PropertyEditor {
  readonly context = injectBrnDialogContext<PropertyEditorContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly properties = inject(CustomerPropertiesStore)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  /** Write failure as a copy key; the message is resolved in the template, never stored frozen. */
  readonly errorKey = signal<CrmCustomerDetailMessageKey | null>(null)
  readonly model = signal({
    alias: this.context.property?.alias ?? "",
    address: this.context.property?.address ?? "",
    city: this.context.property?.city ?? "",
    region: this.context.property?.region ?? "",
    postalCode: this.context.property?.postalCode ?? "",
    areaM2: this.context.property?.areaM2 ?? "",
    roomCount: this.context.property?.roomCount?.toString() ?? "",
    bathroomCount: this.context.property?.bathroomCount?.toString() ?? "",
    accessInstructions: this.context.property?.accessInstructions ?? "",
    doorCode: this.context.property?.doorCode ?? "",
    hasPets: this.context.property?.hasPets ?? false
  })
  readonly profile = form(this.model, path => {
    disabled(path.hasPets, () => this.properties.pendingWrites() > 0)
    // Validators return the documented kind only: the copy is resolved when the dialog renders, so a
    // language change with the dialog open re-renders the message instead of freezing the old one.
    validate(path.address, ({ value }) => (!value().trim() ? { kind: "required" } : undefined))
    for (const [key, max] of [
      ["alias", PROPERTY_LIMITS.alias],
      ["address", PROPERTY_LIMITS.address],
      ["city", PROPERTY_LIMITS.city],
      ["region", PROPERTY_LIMITS.region],
      ["postalCode", PROPERTY_LIMITS.postalCode],
      ["accessInstructions", PROPERTY_LIMITS.accessInstructions],
      ["doorCode", PROPERTY_LIMITS.doorCode]
    ] as const)
      validate(path[key], ({ value }) =>
        value().trim().length > max ? { kind: "maxLength" } : undefined
      )
    validate(path.postalCode, ({ value }) =>
      value().trim() && !/^[A-Za-z0-9 -]{3,15}$/.test(value().trim())
        ? { kind: "postal" }
        : undefined
    )
    validate(path.areaM2, ({ value }) => {
      const v = value().trim()
      // Validate bounded hundredths without parsing arbitrary floating-point input.
      const [whole, fraction = ""] = v.split(".")
      const hundredths = Number(whole) * 100 + Number(fraction.padEnd(2, "0"))
      return v && (!/^\d{1,6}(?:\.\d{1,2})?$/.test(v) || hundredths < 100 || hundredths > 99999999)
        ? { kind: "area" }
        : undefined
    })
    for (const [key, max] of [
      ["roomCount", PROPERTY_LIMITS.roomCount],
      ["bathroomCount", PROPERTY_LIMITS.bathroomCount]
    ] as const)
      validate(path[key], ({ value }) => {
        const v = value().trim()
        return v && (!/^\d+$/.test(v) || !Number.isSafeInteger(Number(v)) || Number(v) > max)
          ? { kind: "count" }
          : undefined
      })
  })
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.errorKey.set(crmCustomerDetailWriteErrorKey("UNAUTHENTICATED"))
  )

  /** Copy of this dialog in the locale the opening page applies, placeholders resolved. */
  t(key: CrmCustomerDetailMessageKey, params?: MessageParams): string {
    return crmCustomerDetailMessage(this.locale(), key, params)
  }

  /** Validation copy of `field` for `kind`, resolved at render time in the applied locale. */
  validationCopy(field: PropertyField, kind: string): string {
    switch (kind) {
      case "required":
        return this.t("propertyEditor.validationAddressRequired")
      case "maxLength":
        return this.t("propertyEditor.validationMax", { max: PROPERTY_LIMITS[field] })
      case "postal":
        return this.t("propertyEditor.validationPostal")
      case "area":
        return this.t("propertyEditor.validationArea")
      case "count":
        return this.t("propertyEditor.validationCount", { max: PROPERTY_LIMITS[field] })
      default:
        return this.t("propertyEditor.validationInvalid")
    }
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
    if (!this.current() || this.profile().submitting() || this.properties.pendingWrites() > 0)
      return Promise.resolve(false)
    this.errorKey.set(null)
    return submit(this.profile, async () => {
      const v = this.model()
      const params: CreatePropertyParams = {
        alias: v.alias.trim() || null,
        address: v.address.trim(),
        city: v.city.trim() || null,
        region: v.region.trim() || null,
        postalCode: v.postalCode.trim() || null,
        areaM2: v.areaM2.trim() || null,
        roomCount: v.roomCount.trim() ? Number(v.roomCount.trim()) : null,
        bathroomCount: v.bathroomCount.trim() ? Number(v.bathroomCount.trim()) : null,
        accessInstructions: v.accessInstructions.trim() || null,
        doorCode: v.doorCode.trim() || null,
        hasPets: v.hasPets
      }
      try {
        const request = this.context.property
          ? this.properties.updateProperty(this.context.customerId, {
              id: this.context.property.id,
              ...params
            })
          : this.properties.createProperty(this.context.customerId, params)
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
          this.errorKey.set(
            result.error.code === "PROPERTY_NOT_FOUND"
              ? "propertyEditor.notFound"
              : result.error.code === "INVALID_INPUT"
                ? "propertyEditor.invalidInput"
                : result.error.code === "CONFLICT"
                  ? "propertyEditor.conflict"
                  : crmCustomerDetailWriteErrorKey(result.error.code)
          )
        else {
          this.context.onSaved()
          if (this.current()) this.dialog.close()
        }
      } catch {
        if (this.current()) this.errorKey.set("propertyEditor.unconfirmed")
      }
    })
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.profile().submitting() && this.dialog.open)
      this.dialog.close()
  }
}
