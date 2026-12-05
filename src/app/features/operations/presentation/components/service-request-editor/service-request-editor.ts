import { Component, computed, DestroyRef, inject, OnInit, Signal, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { disabled, form, FormField, FormRoot, submit, validate } from "@angular/forms/signals"
import {
  catchError,
  EMPTY,
  firstValueFrom,
  Observable,
  of,
  Subject,
  switchMap,
  takeUntil,
  timer
} from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { AppLocale } from "@/app/core/i18n/locale"
import { MessageParams } from "@/app/core/i18n/messages"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmFieldImports } from "@spartan-ng/helm/field"
import { HlmInputImports } from "@spartan-ng/helm/input"
import { HlmTextareaImports } from "@spartan-ng/helm/textarea"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { CustomersStore } from "@/app/features/customers/presentation/state/customers.store"
import { CustomerPropertiesStore } from "@/app/features/customers/presentation/state/customer-properties.store"
import { customerDialogLifecycle } from "@/app/features/customers/presentation/components/customer-editor/customer-dialog-lifecycle"
import { ServiceCatalogStore } from "@/app/features/service-catalog/presentation/state/service-catalog.store"
import {
  CatalogCombobox,
  CatalogComboboxOption
} from "@/app/shared/components/catalog-combobox/catalog-combobox"
import { NormalizedPagination } from "@/app/shared/pagination/pagination.params"
import { ServiceRequestsStore } from "../../state/service-requests.store"
import {
  OperationsRequestDialogsMessageKey,
  operationsRequestDialogsMessage,
  operationsRequestEditorErrorKey
} from "../../i18n/operations-request-dialogs.messages"
import { ServiceRequestSummary } from "../../../domain/models/operations-read.models"
import { serviceTypeLabel } from "@/app/shared/i18n/service-type-label"

/**
 * CREATE-only guided capture supplied in memory by a caller that already identified the customer
 * (for example a CRM lead handoff). It is neither a write payload nor an authorization claim:
 * the editor re-verifies that same id through the existing customer detail read before any
 * dispatch, and the operator can never submit against another owner.
 */
export interface ServiceRequestPrefill {
  /** Fixed customer of the guided capture. Not editable, not inferred from anything else. */
  readonly customerId: number
  /** Seeds only: a candidate until a verified active option of the same owner backs it. */
  readonly propertyId?: number
  /** Seeds only: a candidate until the verified active service-type catalog carries it. */
  readonly serviceTypeId?: number
  /** Literal calendar day (`YYYY-MM-DD`); no timezone or browser-today inference. */
  readonly desiredDate?: string
}
export interface ServiceRequestEditorContext {
  owner: DestroyRef
  current: () => boolean
  onSaved: () => void
  request?: ServiceRequestSummary
  ownerChanged$?: Observable<void>
  /** Guided CREATE-only seed set; ignored when `request` is present (an edit never changes owner). */
  prefill?: ServiceRequestPrefill
  /**
   * T7/S1: reactive locale of the page that opens this editor. It is created by the root
   * `HlmDialogService`, so its component injector is the root one and the `/admin` scope the shell
   * installs is not reachable from here; the consumer hands over the language it renders. Optional
   * on purpose: a consumer that passes no locale keeps the authored Spanish, because the root scope
   * reports no verified session. The prefill/handoff consumer propagates the same signal.
   */
  locale?: Signal<AppLocale>
}
/**
 * Customer page the editor observes. The owner-properties list and the active service-type
 * catalog are finite server lists without a search parameter, so only this one carries one.
 */
type CustomerPageQuery = NormalizedPagination & { readonly search?: string }
/** Only the one catalog contract that really supports a server-side search is debounced. */
const searchDebounceMs = 250
/** One searchable picker contract: the panel never filters, pages or totals on its own. */
interface CatalogField {
  readonly key: "customerId" | "propertyId" | "serviceTypeId"
  readonly label: string
  readonly loading: string
  readonly failedTitle: string
  readonly emptyStatus: string
  readonly placeholder: string
  readonly searchPlaceholder: string
  readonly emptyLabel: string
  readonly errorLabel: string
  readonly options: readonly CatalogComboboxOption[]
  readonly selected: string
  /** Only the customer page has a server search parameter; the other two are finite lists. */
  readonly searchable: boolean
  readonly busy: boolean
  readonly failed: boolean
  readonly loaded: boolean
  readonly empty: boolean
  readonly page?: number
  readonly pageCount?: number
}
/** Validation kinds of this form, resolved to copy when the template renders. */
type ServiceRequestField =
  "customerId" | "propertyId" | "serviceTypeId" | "description" | "desiredDate"
const positiveId = (value: string) => /^[1-9]\d*$/.test(value) && Number(value) <= 2147483647
/** A selection whose option left the verified page stays visible without inventing a record. */
const calendar = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split("-").map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1]
}
/** A supplied identity is only usable when it can be the documented positive int32 id. */
const seededId = (value: number | undefined): number | null =>
  value !== undefined && Number.isSafeInteger(value) && value > 0 && value <= 2147483647
    ? value
    : null
/** A seeded choice becomes a model value only through the same int32 rule as a picked one. */
const seededChoice = (value: number | undefined): string => {
  const id = seededId(value)
  return id === null ? "" : String(id)
}
/** The preferred day stays the literal calendar day the caller captured. */
const seededDay = (value: string | undefined): string => {
  const day = value?.trim() ?? ""
  return calendar(day) ? day : ""
}

@Component({
  selector: "app-service-request-editor",
  imports: [
    FormField,
    FormRoot,
    HlmDialogImports,
    HlmButtonImports,
    HlmFieldImports,
    HlmInputImports,
    HlmTextareaImports,
    HlmAlertImports,
    HlmSpinnerImports,
    CatalogCombobox
  ],
  templateUrl: "./service-request-editor.html"
})
export class ServiceRequestEditor implements OnInit {
  readonly context = injectBrnDialogContext<ServiceRequestEditorContext>()
  // The detail consumer captures a legitimately loaded request once. Catalog
  // refreshes never rewrite its owner or the original-reference exception.
  readonly editing = this.context.request ? { ...this.context.request } : undefined
  /**
   * Guided CREATE-only capture. The identity below is context, never authority: the existing
   * customer detail read of that same id must verify it as active and fresh before any dispatch,
   * so the operator can never submit against another owner.
   */
  readonly prefill = this.editing ? undefined : this.context.prefill
  private readonly prefillCustomerId = seededId(this.prefill?.customerId)
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly customers = inject(CustomersStore)
  private readonly properties = inject(CustomerPropertiesStore)
  private readonly catalog = inject(ServiceCatalogStore)
  private readonly store = inject(ServiceRequestsStore)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  protected readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  private readonly requested = signal<CustomerPageQuery>({ offset: 0, limit: 20 })
  // Only the explicitly selected safe identity/context is retained locally, never
  // a catalog result. Its originating root entry remains the authority at dispatch.
  readonly selectedCustomer = signal<{
    id: number
    name: string
    query: CustomerPageQuery
  } | null>(null)
  /** One active customer key: a search supersedes the previous read instead of adding keys. */
  private readonly customerQueries = new Subject<{
    query: CustomerPageQuery
    force: boolean
    delay: number
  }>()
  private readonly ownerChanged = new Subject<void>()
  private readonly customerAdmissionError = signal(false)
  private readonly propertyAdmissionError = signal(false)
  private readonly typeAdmissionError = signal(false)
  private readonly guidedCustomerAdmissionError = signal(false)
  /** Write failure as a copy key; the message is resolved in the template, never stored frozen. */
  readonly errorKey = signal<OperationsRequestDialogsMessageKey | null>(null)
  readonly model = signal({
    customerId: this.editing
      ? String(this.editing.customerId)
      : seededChoice(this.prefill?.customerId),
    propertyId: this.editing
      ? String(this.editing.propertyId)
      : seededChoice(this.prefill?.propertyId),
    serviceTypeId: this.editing
      ? String(this.editing.serviceTypeId)
      : seededChoice(this.prefill?.serviceTypeId),
    description: this.editing?.description ?? "",
    desiredDate: this.editing?.desiredDate ?? seededDay(this.prefill?.desiredDate)
  })
  readonly customerEntry = computed(() => this.customers.selectQuery(this.requested()))
  readonly customerPage = computed(() => this.customerEntry().result)
  /** Effective returned metadata, carrying the search term of the observed key. */
  readonly customerQuery = computed<CustomerPageQuery>(() => {
    const page = this.customerPage()
    const search = this.requested().search
    return page
      ? { offset: page.offset, limit: page.limit, ...(search ? { search } : {}) }
      : this.requested()
  })
  readonly currentPage = computed(
    () => this.customerQuery().offset / this.customerQuery().limit + 1
  )
  readonly pageCount = computed(() =>
    Math.max(1, Math.ceil((this.customerPage()?.total ?? 0) / this.customerQuery().limit))
  )
  private readonly loadedCustomers = computed<readonly CatalogComboboxOption[]>(
    () =>
      this.customerEntry()
        .result?.items.filter(c => c.isActive)
        .map(c => ({ value: String(c.id), label: c.name })) ?? []
  )
  /** Verified page options plus the retained identity, never a fabricated customer. */
  readonly customerOptions = computed<readonly CatalogComboboxOption[]>(() => {
    const loaded = this.loadedCustomers()
    const selected = this.selectedCustomer()
    const value = this.model().customerId
    if (!value || loaded.some(option => option.value === value)) return loaded
    const name = selected && String(selected.id) === value ? selected.name : undefined
    return [
      {
        value,
        label: name
          ? `${name} · ${this.t("editor.customerUnavailable")}`
          : this.missingChoice(this.t("editor.catalogCustomer"))
      },
      ...loaded
    ]
  })
  readonly customerBusy = computed(
    () => this.customerEntry().loading || this.customerEntry().refreshing
  )
  readonly customerFailed = computed(
    () => !!this.customerEntry().error || this.customerAdmissionError()
  )
  /**
   * Guided capture: the fixed customer is observed through the existing detail entry, whose
   * cache/session owner keeps its own freshness, ref-counted flights and fencing. No catalogue
   * page is read for it and no copied result is trusted.
   */
  private readonly guidedCustomerEntry = computed(() =>
    this.prefillCustomerId === null
      ? undefined
      : this.customers.selectCustomer(this.prefillCustomerId)
  )
  /** Only the active loaded projection of the same id is ever shown as a value. */
  readonly guidedCustomerName = computed(() => {
    const id = this.prefillCustomerId
    const customer = this.guidedCustomerEntry()?.result
    return id !== null && customer && customer.id === id && customer.isActive ? customer.name : ""
  })
  readonly guidedCustomerBusy = computed(() => {
    const entry = this.guidedCustomerEntry()
    return !!entry && (entry.loading || entry.refreshing)
  })
  readonly guidedCustomerFailed = computed(
    () => !!this.guidedCustomerEntry()?.error || this.guidedCustomerAdmissionError()
  )
  readonly guidedCustomerInactive = computed(() => {
    const id = this.prefillCustomerId
    const customer = this.guidedCustomerEntry()?.result
    return id !== null && !!customer && customer.id === id && !customer.isActive
  })
  /** A supplied identity that is not a positive int32 is never turned into a read or a value. */
  readonly guidedIdentityInvalid = computed(() => !!this.prefill && this.prefillCustomerId === null)
  /** The owner the property list follows: captured edit, guided capture or picked customer. */
  private readonly ownerId = computed(
    () => this.editing?.customerId ?? this.prefillCustomerId ?? this.selectedCustomer()?.id ?? 0
  )
  readonly propertyEntry = computed(() => this.properties.selectProperties(this.ownerId()))
  readonly propertyBusy = computed(
    () => (this.propertyEntry().pendingReads ?? 0) > 0 || this.propertyEntry().refreshing
  )
  readonly propertyFailed = computed(
    () => !!this.propertyEntry().error || this.propertyAdmissionError()
  )
  readonly propertyOptions = computed(
    () =>
      this.propertyEntry()
        .data?.filter(p => p.isActive && p.customerId === this.ownerId())
        .map(p => ({
          id: p.id,
          label: `${p.alias ?? this.t("editor.noAlias")} · ${p.address}`
        })) ?? []
  )
  readonly typeEntry = computed(() => this.catalog.selectActiveServiceTypes())
  readonly typeBusy = computed(
    () => (this.typeEntry().pendingReads ?? 0) > 0 || this.typeEntry().refreshing
  )
  readonly typeFailed = computed(() => !!this.typeEntry().error || this.typeAdmissionError())
  readonly typeOptions = computed(
    () =>
      this.typeEntry().data?.map(t => ({
        id: t.id,
        // A blank supplied name is the only way this is null, and then the supplied text is shown.
        label: serviceTypeLabel(t.name, this.locale()) ?? t.name
      })) ?? []
  )

  readonly editPropertyOptions = computed(() =>
    this.editing
      ? [
          {
            id: this.editing.propertyId,
            label: this.editing.propertyName
          },
          ...this.propertyOptions().filter(option => option.id !== this.editing!.propertyId)
        ]
      : this.propertyOptions()
  )
  readonly editTypeOptions = computed(() =>
    this.editing
      ? [
          {
            id: this.editing.serviceTypeId,
            label:
              serviceTypeLabel(this.editing.serviceTypeName, this.locale()) ??
              this.editing.serviceTypeName
          },
          ...this.typeOptions().filter(option => option.id !== this.editing!.serviceTypeId)
        ]
      : this.typeOptions()
  )
  private readonly propertyChoices = computed<readonly CatalogComboboxOption[]>(() =>
    this.withMissing(
      this.editPropertyOptions(),
      this.model().propertyId,
      this.t("editor.catalogProperty")
    )
  )
  private readonly typeChoices = computed<readonly CatalogComboboxOption[]>(() =>
    this.withMissing(
      this.editTypeOptions(),
      this.model().serviceTypeId,
      this.t("editor.catalogServiceType")
    )
  )

  readonly catalogs = computed<readonly CatalogField[]>(() => [
    ...(this.editing || this.prefill
      ? []
      : [
          {
            key: "customerId" as const,
            label: this.t("editor.catalogCustomer"),
            loading: this.t("editor.loadingCustomer"),
            failedTitle: this.t("editor.errorCustomer"),
            emptyStatus: this.t("editor.emptyStatusCustomer"),
            placeholder: this.t("editor.placeholderCustomer"),
            searchPlaceholder: this.t("editor.searchCustomer"),
            emptyLabel: this.t("editor.emptyCustomer"),
            errorLabel: this.t("editor.errorCustomer"),
            options: this.customerOptions(),
            selected: this.choiceLabel(this.customerOptions(), this.model().customerId),
            searchable: true,
            loaded: !!this.customerPage(),
            empty: !this.loadedCustomers().length,
            busy: this.customerBusy(),
            failed: this.customerFailed(),
            page: this.currentPage(),
            pageCount: this.pageCount()
          }
        ]),
    {
      key: "propertyId" as const,
      label: this.t("editor.catalogProperty"),
      loading: this.t("editor.loadingProperty"),
      failedTitle: this.t("editor.errorProperty"),
      emptyStatus: this.t("editor.emptyStatusProperty"),
      placeholder: this.t("editor.placeholderProperty"),
      searchPlaceholder: this.t("editor.searchProperty"),
      emptyLabel: this.t("editor.emptyProperty"),
      errorLabel: this.t("editor.errorProperty"),
      options: this.propertyChoices(),
      selected: this.choiceLabel(this.propertyChoices(), this.model().propertyId),
      searchable: false,
      loaded: this.propertyEntry().loaded,
      empty: !this.propertyOptions().length,
      busy: this.propertyBusy(),
      failed: this.propertyFailed()
    },
    {
      key: "serviceTypeId" as const,
      label: this.t("editor.catalogServiceType"),
      loading: this.t("editor.loadingServiceType"),
      failedTitle: this.t("editor.errorServiceType"),
      emptyStatus: this.t("editor.emptyStatusServiceType"),
      placeholder: this.t("editor.placeholderServiceType"),
      searchPlaceholder: this.t("editor.searchServiceType"),
      emptyLabel: this.t("editor.emptyServiceType"),
      errorLabel: this.t("editor.errorServiceType"),
      options: this.typeChoices(),
      selected: this.choiceLabel(this.typeChoices(), this.model().serviceTypeId),
      searchable: false,
      loaded: this.typeEntry().loaded,
      empty: !this.typeOptions().length,
      busy: this.typeBusy(),
      failed: this.typeFailed()
    }
  ])
  readonly textFields = [
    {
      key: "description" as const,
      labelKey: "editor.descriptionLabel" as const,
      helpKey: "editor.descriptionHelp" as const
    },
    {
      key: "desiredDate" as const,
      labelKey: "editor.dateLabel" as const,
      helpKey: "editor.dateHelp" as const
    }
  ]
  loadCatalog(key: "customerId" | "propertyId" | "serviceTypeId"): void {
    if (key === "customerId") this.loadCustomers(true)
    else if (key === "propertyId") this.loadProperties(true)
    else this.loadTypes(true)
  }
  /** Only a value the picker actually offers becomes the model; nothing is inferred. */
  choiceChanged(key: "customerId" | "propertyId" | "serviceTypeId", value: string): void {
    if (!this.current() || this.pending()) return
    if (key === "customerId") {
      this.customerChanged(value)
      return
    }
    if (value === this.model()[key]) return
    this.model.update(m => ({ ...m, [key]: value }))
  }

  private validCustomer(value: string): boolean {
    if (this.editing) return positiveId(value) && Number(value) === this.editing.customerId
    if (this.prefill)
      return (
        positiveId(value) &&
        this.prefillCustomerId !== null &&
        Number(value) === this.prefillCustomerId &&
        this.guidedCustomerVerified()
      )
    const selected = this.selectedCustomer()
    if (!positiveId(value) || !selected || selected.id !== Number(value)) return false
    const source = this.customers.selectQuery(selected.query)
    const requested = this.requested()
    const sameQuery =
      selected.query.offset === requested.offset &&
      selected.query.limit === requested.limit &&
      (selected.query.search ?? "") === (requested.search ?? "")
    if (sameQuery && this.customerAdmissionError()) return false
    return (
      !!source.result &&
      !source.loading &&
      !source.refreshing &&
      !source.error &&
      source.expires > Date.now() &&
      source.result.items.some(c => c.id === selected.id && c.isActive)
    )
  }
  /**
   * The guided capture is dispatchable only through a fresh, successful, active same-id detail
   * read. A loaded but expired projection is displayed, never treated as authority.
   */
  private guidedCustomerVerified(): boolean {
    const id = this.prefillCustomerId
    const entry = this.guidedCustomerEntry()
    if (id === null || !entry) return false
    const customer = entry.result
    return (
      !!customer &&
      customer.id === id &&
      customer.isActive &&
      !entry.loading &&
      !entry.refreshing &&
      !entry.error &&
      entry.expires > Date.now()
    )
  }
  private validProperty(value: string): boolean {
    if (this.editing)
      return (
        positiveId(value) &&
        (Number(value) === this.editing.propertyId ||
          (this.propertyEntry().loaded &&
            this.propertyEntry().expires > Date.now() &&
            !this.propertyBusy() &&
            !this.propertyFailed() &&
            this.propertyOptions().some(p => p.id === Number(value))))
      )
    return (
      this.validCustomer(this.model().customerId) &&
      positiveId(value) &&
      this.propertyEntry().loaded &&
      this.propertyEntry().expires > Date.now() &&
      !this.propertyBusy() &&
      !this.propertyFailed() &&
      this.propertyOptions().some(p => p.id === Number(value))
    )
  }
  private validType(value: string): boolean {
    if (this.editing && positiveId(value) && Number(value) === this.editing.serviceTypeId)
      return true
    return (
      positiveId(value) &&
      this.typeEntry().loaded &&
      this.typeEntry().expires > Date.now() &&
      !this.typeBusy() &&
      !this.typeFailed() &&
      this.typeOptions().some(t => t.id === Number(value))
    )
  }
  readonly profile = form(this.model, path => {
    disabled(path, () => this.store.writing())
    // Validators return the documented kind only: the copy is resolved when the dialog renders, so a
    // language change with the dialog open re-renders the message instead of freezing the old one.
    validate(path.customerId, ({ value }) =>
      this.validCustomer(value()) ? undefined : { kind: "customer" }
    )
    validate(path.propertyId, ({ value }) =>
      this.validProperty(value()) ? undefined : { kind: "property" }
    )
    validate(path.serviceTypeId, ({ value }) =>
      this.validType(value()) ? undefined : { kind: "serviceType" }
    )
    validate(path.description, ({ value }) =>
      value().trim().length <= 2000 ? undefined : { kind: "description" }
    )
    validate(path.desiredDate, ({ value }) =>
      !value().trim() || calendar(value().trim()) ? undefined : { kind: "desiredDate" }
    )
  })
  readonly pending = computed(() => this.profile().submitting() || this.store.writing())
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.errorKey.set("common.session")
  )
  private current(): boolean {
    return (
      !this.destroyRef.destroyed &&
      !this.context.owner.destroyed &&
      this.context.current() &&
      this.lifecycle.current() &&
      this.dialog.open
    )
  }
  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.ownerChanged.next()
      this.ownerChanged.complete()
    })
    if (this.editing) {
      this.loadProperties()
      this.loadTypes()
      return
    }
    if (this.prefill) {
      // Guided: the identity is verified through its own profile read, never a catalogue page.
      this.loadGuidedCustomer()
      this.loadTypes()
      return
    }
    this.customerQueries
      .pipe(
        switchMap(request =>
          (request.delay ? timer(request.delay) : of(0)).pipe(
            switchMap(() => {
              if (!this.current() || this.editing) return EMPTY
              const query = request.query
              this.requested.set(query)
              this.customerAdmissionError.set(false)
              return this.customers.observeQuery(query, request.force).pipe(
                takeUntil(this.lifecycle.cancelled$),
                catchError(() => {
                  this.customerAdmissionError.set(true)
                  return EMPTY
                })
              )
            })
          )
        ),
        takeUntilDestroyed(this.destroyRef),
        takeUntilDestroyed(this.context.owner)
      )
      .subscribe(result => {
        if (!this.current()) return
        if (!result.success) {
          if (!this.customerEntry().error) this.customerAdmissionError.set(true)
          return
        }
        const selected = this.selectedCustomer()
        const verified = selected && result.data.items.find(c => c.id === selected.id && c.isActive)
        // A verified same-owner revisit may use a different effective query key.
        // Rebind its authority without resetting the property or fetching it again.
        if (verified)
          this.selectedCustomer.set({
            id: verified.id,
            name: verified.name,
            query: { ...this.requested() }
          })
      })
    this.loadCustomers()
    this.loadTypes()
  }
  loadCustomers(force = false): void {
    if (this.editing) return
    if (!this.current() || this.pending()) return
    this.customerQueries.next({ query: this.requested(), force, delay: 0 })
  }
  /**
   * Server-side search inside the picker. The current effective size is kept, the page
   * restarts at zero, and the selection/property context is never reset by a search.
   *
   * Every call emits, so `switchMap` supersedes a still-pending debounced term. Returning
   * early when the box goes back to the dispatched term would leave that timer alive and its
   * delayed read would fire for the abandoned text. The same-term emission instead re-reads
   * the observed key with no delay and without forcing, so it resolves from the verified
   * entry: no request, no page change and no selection/property change.
   */
  searchCustomers(value: string): void {
    if (this.editing) return
    if (!this.current() || this.pending()) return
    const search = value.trim()
    if ((this.requested().search ?? "") === search) {
      this.customerQueries.next({ query: this.requested(), force: false, delay: 0 })
      return
    }
    this.customerQueries.next({
      query: {
        offset: 0,
        limit: this.customerQuery().limit,
        ...(search ? { search } : {})
      },
      force: false,
      delay: searchDebounceMs
    })
  }
  goToPage(page: number): void {
    if (this.editing) return
    if (
      !this.current() ||
      this.pending() ||
      this.customerBusy() ||
      !this.customerPage() ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > this.pageCount() ||
      page === this.currentPage()
    )
      return
    const { limit, search } = this.customerQuery()
    this.customerQueries.next({
      query: { offset: (page - 1) * limit, limit, ...(search ? { search } : {}) },
      force: false,
      delay: 0
    })
  }
  customerChanged(value: string): void {
    if (this.editing) return
    if (!this.current() || this.pending()) return
    if (value === String(this.selectedCustomer()?.id ?? "")) return
    // Cancel the prior owner before resetting/reading any replacement context.
    this.ownerChanged.next()
    this.selectedCustomer.set(null)
    this.model.update(m => ({ ...m, customerId: value, propertyId: "" }))
    this.propertyAdmissionError.set(false)
    const entry = this.customerEntry()
    const customer =
      !this.customerBusy() && !this.customerFailed()
        ? entry.result?.items.find(c => c.id === Number(value) && c.isActive)
        : undefined
    if (!customer || !positiveId(value)) return
    this.selectedCustomer.set({
      id: customer.id,
      name: customer.name,
      query: { ...this.requested() }
    })
    this.loadProperties()
  }
  /**
   * Guided capture: the supplied identity is re-verified through the existing customer detail
   * read (its own cache/session owner, TTL and fencing). Only that verified active profile lets
   * its owner property list follow, so a stale or absent customer never becomes a write owner.
   */
  loadGuidedCustomer(force = false): void {
    const id = this.prefillCustomerId
    if (id === null || !this.current() || this.pending()) return
    this.guidedCustomerAdmissionError.set(false)
    let propertiesRequested = false
    this.customers
      .observeCustomer(id, force)
      .pipe(
        takeUntil(this.ownerChanged),
        takeUntil(this.lifecycle.cancelled$),
        takeUntilDestroyed(this.destroyRef),
        takeUntilDestroyed(this.context.owner),
        catchError(() => {
          if (this.current() && this.prefillCustomerId === id)
            this.guidedCustomerAdmissionError.set(true)
          return EMPTY
        })
      )
      .subscribe(result => {
        if (!this.current() || this.prefillCustomerId !== id) return
        if (!result.success) {
          if (!this.guidedCustomerEntry()?.error) this.guidedCustomerAdmissionError.set(true)
          return
        }
        if (propertiesRequested) return
        propertiesRequested = true
        this.loadProperties()
      })
  }
  /** A seeded property is only a candidate, so the operator may drop it and choose again. */
  clearProperty(): void {
    if (!this.prefill || !this.current() || this.pending()) return
    this.propertyAdmissionError.set(false)
    this.model.update(m => ({ ...m, propertyId: "" }))
  }
  /** The property list/feedback only follows the owner that is currently verified. */
  private sameOwner(id: number): boolean {
    if (this.editing) return this.editing.customerId === id
    if (this.prefill) return this.prefillCustomerId === id
    return this.selectedCustomer()?.id === id
  }
  loadProperties(force = false): void {
    if (this.editing) {
      this.loadEditProperties(force)
      return
    }
    if (!this.current() || this.pending() || !this.validCustomer(this.model().customerId)) return
    const owner = this.ownerId()
    this.propertyAdmissionError.set(false)
    this.properties
      .loadProperties(owner, force)
      .pipe(
        takeUntil(this.ownerChanged),
        takeUntil(this.lifecycle.cancelled$),
        takeUntilDestroyed(this.destroyRef),
        takeUntilDestroyed(this.context.owner),
        catchError(() => {
          if (this.current() && this.sameOwner(owner)) this.propertyAdmissionError.set(true)
          return EMPTY
        })
      )
      .subscribe(result => {
        if (
          !result.success &&
          this.current() &&
          this.sameOwner(owner) &&
          !this.propertyEntry().error
        )
          this.propertyAdmissionError.set(true)
      })
  }
  private loadEditProperties(force: boolean): void {
    const request = this.editing
    if (!request || !this.current() || this.pending()) return
    this.propertyAdmissionError.set(false)
    this.properties
      .loadProperties(request.customerId, force)
      .pipe(
        takeUntil(this.context.ownerChanged$ ?? EMPTY),
        takeUntil(this.lifecycle.cancelled$),
        takeUntilDestroyed(this.destroyRef),
        takeUntilDestroyed(this.context.owner),
        catchError(() => {
          if (this.current()) this.propertyAdmissionError.set(true)
          return EMPTY
        })
      )
      .subscribe(result => {
        if (!result.success && this.current() && !this.propertyEntry().error)
          this.propertyAdmissionError.set(true)
      })
  }
  loadTypes(force = false): void {
    if (!this.current() || this.pending()) return
    this.typeAdmissionError.set(false)
    this.catalog
      .loadActiveServiceTypes(force)
      .pipe(
        takeUntil(this.context.ownerChanged$ ?? EMPTY),
        takeUntil(this.lifecycle.cancelled$),
        takeUntilDestroyed(this.destroyRef),
        takeUntilDestroyed(this.context.owner),
        catchError(() => {
          if (this.current()) this.typeAdmissionError.set(true)
          return EMPTY
        })
      )
      .subscribe(result => {
        if (!result.success && this.current() && !this.typeEntry().error)
          this.typeAdmissionError.set(true)
      })
  }
  private choiceLabel(options: readonly CatalogComboboxOption[], value: string): string {
    return options.find(option => option.value === value)?.label ?? ""
  }
  /** Verified choices plus the retained value, labelled without inventing a catalog name. */
  private withMissing(
    options: readonly { readonly id: number; readonly label: string }[],
    value: string,
    label: string
  ): readonly CatalogComboboxOption[] {
    const loaded = options.map(option => ({ value: String(option.id), label: option.label }))
    if (!value || loaded.some(option => option.value === value)) return loaded
    return [{ value, label: this.missingChoice(label) }, ...loaded]
  }
  /** A selection whose option left the verified page stays visible without inventing a record. */
  private missingChoice(label: string): string {
    return this.t("common.missing", { label })
  }
  /** Copy of this dialog in the locale the opening page applies, placeholders resolved. */
  t(key: OperationsRequestDialogsMessageKey, params?: MessageParams): string {
    return operationsRequestDialogsMessage(this.locale(), key, params)
  }
  /** Validation copy of `field` for `kind`, resolved at render time in the applied locale. */
  validationCopy(field: ServiceRequestField, kind: string): string {
    switch (kind) {
      case "customer":
        return this.t(this.prefill ? "validation.customerGuided" : "validation.customerCreate")
      case "property":
        return this.t("validation.property")
      case "serviceType":
        return this.t("validation.serviceType")
      case "description":
        return this.t("validation.description")
      case "desiredDate":
        return this.t("validation.date")
      default:
        return field === "desiredDate"
          ? this.t("validation.date")
          : this.t("validation.description")
    }
  }
  /**
   * Native selects were replaced by pickers, so nothing blurs a choice field. A submission
   * attempt must still surface its validation messages for all three catalog choices.
   */
  private touchChoices(): void {
    this.profile.customerId().markAsTouched()
    this.profile.propertyId().markAsTouched()
    this.profile.serviceTypeId().markAsTouched()
  }
  save(): Promise<boolean> {
    if (this.editing) return this.saveEdit()
    if (!this.current() || this.pending()) return Promise.resolve(false)
    this.errorKey.set(null)
    this.touchChoices()
    return submit(this.profile, async () => {
      const v = this.model()
      if (!this.current() || this.store.writing()) return
      if (
        !this.validCustomer(v.customerId) ||
        !this.validProperty(v.propertyId) ||
        !this.validType(v.serviceTypeId)
      ) {
        this.errorKey.set(
          this.prefill && !this.validCustomer(v.customerId)
            ? "editor.verifyGuided"
            : "editor.refreshChoices"
        )
        return
      }
      if (
        v.description.trim().length > 2000 ||
        (v.desiredDate.trim() !== "" && !calendar(v.desiredDate.trim()))
      )
        return
      try {
        const result = await firstValueFrom(
          this.store
            .createRequest({
              customerId: Number(v.customerId),
              propertyId: Number(v.propertyId),
              serviceTypeId: Number(v.serviceTypeId),
              description: v.description.trim() || null,
              desiredDate: v.desiredDate.trim() || null
            })
            .pipe(
              takeUntil(this.ownerChanged),
              takeUntil(this.lifecycle.cancelled$),
              takeUntilDestroyed(this.destroyRef),
              takeUntilDestroyed(this.context.owner)
            ),
          { defaultValue: undefined }
        )
        if (!this.current() || !result) return
        if (!result.success) this.errorKey.set(operationsRequestEditorErrorKey(result.error.code))
        else {
          this.context.onSaved()
          if (this.current()) this.dialog.close()
        }
      } catch {
        if (this.current()) this.errorKey.set("editor.errorUnconfirmed")
      }
    })
  }
  private saveEdit(): Promise<boolean> {
    const request = this.editing
    if (!request || !this.current() || this.pending()) return Promise.resolve(false)
    this.errorKey.set(null)
    this.touchChoices()
    return submit(this.profile, async () => {
      const v = this.model()
      if (!this.current() || this.store.writing()) return
      // Original references are legitimate captured metadata. Only a changed
      // choice must be backed by a fresh, successful active-membership read.
      if (
        !this.validCustomer(v.customerId) ||
        !this.validProperty(v.propertyId) ||
        !this.validType(v.serviceTypeId)
      ) {
        this.errorKey.set("editor.refreshChoices")
        return
      }
      if (
        v.description.trim().length > 2000 ||
        (v.desiredDate.trim() !== "" && !calendar(v.desiredDate.trim()))
      )
        return
      try {
        const result = await firstValueFrom(
          this.store
            .updateRequest(
              request.id,
              {
                propertyId: Number(v.propertyId),
                serviceTypeId: Number(v.serviceTypeId),
                description: v.description.trim() || null,
                desiredDate: v.desiredDate.trim() || null
              },
              request.customerId
            )
            .pipe(
              takeUntil(this.context.ownerChanged$ ?? EMPTY),
              takeUntil(this.lifecycle.cancelled$),
              takeUntilDestroyed(this.destroyRef),
              takeUntilDestroyed(this.context.owner)
            ),
          { defaultValue: undefined }
        )
        if (!this.current() || !result) return
        if (!result.success) this.errorKey.set(operationsRequestEditorErrorKey(result.error.code))
        else {
          this.context.onSaved()
          if (this.current()) this.dialog.close()
        }
      } catch {
        if (this.current()) this.errorKey.set("editor.errorUnconfirmed")
      }
    })
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.pending() && this.dialog.open) this.dialog.close()
  }
}
