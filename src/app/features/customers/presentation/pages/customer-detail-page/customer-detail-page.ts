import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  viewChild,
  computed,
  inject,
  signal
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { ActivatedRoute, RouterLink } from "@angular/router"
import {
  EMPTY,
  Subject,
  distinctUntilChanged,
  map,
  merge,
  startWith,
  switchMap,
  takeUntil,
  tap
} from "rxjs"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { BadgeTone } from "@/app/shared/ui/badge-tone.directive"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmEmptyImports } from "@spartan-ng/helm/empty"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { CatalogFrame } from "@/app/shared/components/catalog-frame/catalog-frame"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import { CustomersStore } from "../../state/customers.store"
import { CustomerPropertiesStore } from "../../state/customer-properties.store"
import { crmCatalogPageContext } from "../../navigation/crm-catalog-page-context"
import { Property } from "../../../domain/entities/property.entity"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { BrnDialogRef } from "@spartan-ng/brain/dialog"
import { HotToastService } from "@ngxpert/hot-toast"
import { PropertyEditor } from "../../components/property-editor/property-editor"
import { PropertyStatusDialog } from "../../components/property-status-dialog/property-status-dialog"
import { CustomerHistoryPanel } from "../../components/customer-history/customer-history-panel"
import { CustomerContacts } from "../../components/customer-contacts/customer-contacts"
import { CustomerPreferences } from "../../components/customer-preferences/customer-preferences"
import { CrmNotes } from "@/app/features/communications/presentation/components/crm-notes/crm-notes"
import { CrmEmails } from "@/app/features/communications/presentation/components/crm-emails/crm-emails"
import {
  CrmCustomerDetailMessageKey,
  crmCustomerDetailMessage
} from "../../i18n/crm-customer-detail.messages"

/** One label/value pair of the read-only projections; both sides of the pair can be copy keys. */
interface DetailField {
  readonly key: CrmCustomerDetailMessageKey
  /** Supplied value, printed raw; `null`/`undefined` renders the authored absence copy. */
  readonly value?: string | number | null
  /** Copy key of a value that is itself authored text, such as the customer type. */
  readonly valueKey?: CrmCustomerDetailMessageKey
}

@Component({
  selector: "app-customer-detail-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    CatalogFrame,
    HlmButtonImports,
    HlmBadgeImports,
    BadgeTone,
    HlmAlertImports,
    HlmEmptyImports,
    HlmSpinnerImports,
    CustomerContacts,
    CustomerPreferences,
    CustomerHistoryPanel,
    CrmNotes,
    CrmEmails
  ],
  templateUrl: "./customer-detail-page.html"
})
export class CustomerDetailPage {
  private readonly route = inject(ActivatedRoute)
  private readonly customers = inject(CustomersStore)
  private readonly properties = inject(CustomerPropertiesStore)
  private readonly destroyRef = inject(DestroyRef)
  private readonly dialogs = inject(HlmDialogService)
  private readonly toast = inject(HotToastService)
  private readonly i18n = inject(LocaleScope)
  private dialog: BrnDialogRef | undefined
  private readonly ownerChanged = new Subject<void>()
  readonly ownerChanged$ = this.ownerChanged.asObservable()
  readonly writePending = computed(() => this.properties.pendingWrites() > 0)
  private readonly scope = createSessionReadScope(() => {
    this.openProperties.set(new Set())
    this.historyOpen.set(false)
    this.historyPanel()?.stop()
    this.dialog?.close()
  })
  readonly id = signal<number | null>(null)
  readonly backContext = computed(() => crmCatalogPageContext(this.queryParams()))
  private readonly queryParams = signal(this.route.snapshot.queryParamMap)
  readonly detail = computed(() =>
    this.id() === null ? undefined : this.customers.selectCustomer(this.id()!)
  )
  readonly customer = computed(() => this.detail()?.result)
  /**
   * The adapter's typed absence, distinct from a transient failure: repeating the same `GET` cannot
   * produce the record, so this state is definitive and offers no retry.
   */
  readonly notFound = computed(() => this.detail()?.error?.code === "CUSTOMER_NOT_FOUND")
  readonly propertyRead = computed(() =>
    this.customer()?.id === this.id() ? this.properties.selectProperties(this.id()!) : undefined
  )
  readonly historyOpen = signal(false)
  private readonly historyPanel = viewChild(CustomerHistoryPanel)
  private readonly historyDisclosure =
    viewChild<ElementRef<HTMLDetailsElement>>("historyDisclosure")
  readonly openProperties = signal<ReadonlySet<number>>(new Set())
  private readonly customerRetries = new Subject<boolean>()
  private readonly propertyRetries = new Subject<boolean>()
  readonly profile = computed<readonly DetailField[]>(() => {
    const c = this.customer()
    return c
      ? [
          { key: "detail.fieldId", value: c.id },
          {
            key: "detail.fieldType",
            valueKey: c.type === "residencial" ? "detail.typeResidential" : "detail.typeCommercial"
          },
          { key: "detail.fieldEmail", value: c.email },
          { key: "detail.fieldPhone", value: c.phone },
          { key: "detail.fieldTaxId", value: c.taxIdentification },
          { key: "detail.fieldSystemOrigin", value: c.systemOrigin },
          { key: "detail.fieldExternalId", value: c.externalId },
          { key: "detail.fieldAccountId", value: c.userId },
          { key: "detail.fieldLeadId", value: c.leadId },
          { key: "detail.fieldRegisteredBy", value: c.registeredByUserId },
          { key: "detail.fieldCreatedAt", value: c.createdAt.toISOString() },
          { key: "detail.fieldUpdatedAt", value: c.updatedAt?.toISOString() }
        ]
      : []
  })
  /**
   * Rendered value of one projection pair: an authored value resolves its copy key, a supplied value
   * is printed raw and an absent one renders the authored absence copy.
   */
  detailValue(field: DetailField): string | number {
    if (field.valueKey) return this.t(field.valueKey)
    return field.value ?? this.t("detail.notRegistered")
  }
  /**
   * Copy of this surface in the locale the admin shell applies. The three dialogs it opens are
   * created by the root dialog service, so they receive this reactive signal through their context
   * instead of inheriting the shell's element injector.
   */
  t(key: CrmCustomerDetailMessageKey, params?: MessageParams): string {
    return crmCustomerDetailMessage(this.i18n.language(), key, params)
  }

  constructor() {
    this.destroyRef.onDestroy(() => this.dialog?.close())
    this.route.queryParamMap
      .pipe(takeUntilDestroyed())
      .subscribe(params => this.queryParams.set(params))
    this.route.paramMap
      .pipe(
        map(params => params.get("id")),
        distinctUntilChanged(),
        switchMap(raw => {
          const id = Number(raw)
          const valid =
            /^\d+$/.test(raw ?? "") && Number.isSafeInteger(id) && id > 0 && id <= 2147483647
          this.ownerChanged.next()
          this.historyOpen.set(false)
          this.dialog?.close()
          this.id.set(valid ? id : null)
          this.openProperties.set(new Set())
          if (!valid || !this.scope.check()) return EMPTY
          let propertiesStarted = false
          return merge(
            this.propertyRetries.pipe(
              switchMap(force => this.properties.loadProperties(id, force))
            ),
            this.customerRetries.pipe(
              startWith(false),
              switchMap(force => this.customers.observeCustomer(id, force)),
              tap(result => {
                if (result.success && result.data.id === id && !propertiesStarted) {
                  propertiesStarted = true
                  this.propertyRetries.next(false)
                }
              })
            )
          ).pipe(takeUntil(this.scope.cancelled$))
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
  }

  editProperty(property: Property | null = null): void {
    const customer = this.customer()
    if (
      !customer ||
      customer.id !== this.id() ||
      !this.scope.check() ||
      this.destroyRef.destroyed ||
      this.writePending() ||
      this.dialog?.open
    )
      return
    if (
      property &&
      (property.customerId !== customer.id ||
        !this.propertyRead()?.loaded ||
        !this.propertyRead()?.data.includes(property))
    )
      return
    const generation = this.scope.generation()
    const current = () =>
      !this.destroyRef.destroyed &&
      this.id() === customer.id &&
      this.scope.check() &&
      generation === this.scope.generation()
    this.dialog = this.dialogs.open(PropertyEditor, {
      context: {
        customerId: customer.id,
        customerName: customer.name,
        property,
        owner: this.destroyRef,
        ownerChanged$: this.ownerChanged.asObservable(),
        current,
        // T5/S1: this dialog is created by the root service, so it cannot inherit the shell scope.
        locale: this.i18n.language,
        onSaved: () => {
          if (!current()) return
          this.toast.success(property ? this.t("properties.updated") : this.t("properties.created"))
          // Unlike CustomersStore observers, property reads are finite: revalidate exactly once.
          if (current()) this.propertyRetries.next(true)
          if (current()) this.refreshHistory()
        }
      },
      showCloseButton: false,
      disableClose: true,
      contentClass: "sm:max-w-2xl max-h-[90dvh] overflow-y-auto"
    })
  }

  changePropertyStatus(property: Property, isActive: boolean): void {
    const customer = this.customer()
    if (
      !customer ||
      customer.id !== this.id() ||
      property.customerId !== customer.id ||
      !this.propertyRead()?.loaded ||
      !this.propertyRead()?.data.includes(property) ||
      !this.scope.check() ||
      this.destroyRef.destroyed ||
      this.writePending() ||
      this.dialog?.open
    )
      return
    const generation = this.scope.generation()
    const current = () =>
      !this.destroyRef.destroyed &&
      this.id() === customer.id &&
      this.scope.check() &&
      generation === this.scope.generation()
    this.dialog = this.dialogs.open(PropertyStatusDialog, {
      context: {
        customerId: customer.id,
        customerName: customer.name,
        property,
        isActive,
        owner: this.destroyRef,
        ownerChanged$: this.ownerChanged.asObservable(),
        current,
        locale: this.i18n.language,
        onChanged: () => {
          if (!current()) return
          this.toast.success(
            isActive ? this.t("properties.activated") : this.t("properties.deactivated")
          )
          if (current()) this.propertyRetries.next(true)
          if (current()) this.refreshHistory()
        }
      },
      showCloseButton: false,
      disableClose: true,
      contentClass: "sm:max-w-lg max-h-[90dvh] overflow-y-auto"
    })
  }

  toggleHistory(ownerId: number, event: Event): void {
    const target = event.target as HTMLDetailsElement
    if (
      ownerId !== this.id() ||
      this.customer()?.id !== ownerId ||
      target !== this.historyDisclosure()?.nativeElement ||
      !target.isConnected ||
      !this.scope.check()
    )
      return
    if (!target.open) this.historyPanel()?.stop()
    this.historyOpen.set(target.open)
  }
  refreshHistory(): void {
    if (
      this.historyOpen() &&
      this.historyDisclosure()?.nativeElement.open &&
      this.customer()?.id === this.id() &&
      !this.destroyRef.destroyed &&
      this.scope.check()
    )
      this.historyPanel()?.load(true)
  }

  retryCustomer(): void {
    if (this.scope.check()) this.customerRetries.next(true)
  }
  retryProperties(): void {
    if (this.customer()?.id === this.id() && this.scope.check()) this.propertyRetries.next(true)
  }
  toggleProperty(id: number, event: Event): void {
    const target = event.target as HTMLDetailsElement
    if (!target.isConnected || !this.scope.check()) return
    const open = target.open
    this.openProperties.update(current => {
      const next = new Set(current)
      if (open) next.add(id)
      else next.delete(id)
      return next
    })
  }
  propertyFields(p: Property): readonly DetailField[] {
    return [
      { key: "properties.fieldId", value: p.id },
      { key: "properties.fieldCity", value: p.city },
      { key: "properties.fieldRegion", value: p.region },
      { key: "properties.fieldPostalCode", value: p.postalCode },
      {
        key: "properties.fieldArea",
        value: p.areaM2 === null ? null : `${p.areaM2} m²`
      },
      { key: "properties.fieldRooms", value: p.roomCount },
      { key: "properties.fieldBathrooms", value: p.bathroomCount },
      {
        key: "properties.fieldPets",
        valueKey: p.hasPets ? "properties.petsYes" : "properties.petsNo"
      },
      { key: "properties.fieldCreatedAt", value: p.createdAt.toISOString() }
    ]
  }
}
