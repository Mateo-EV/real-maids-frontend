import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { Dialog } from "@angular/cdk/dialog"
import { LeadConversionDialog } from "../../components/lead-conversion-dialog/lead-conversion-dialog"
import { ActivatedRoute, RouterLink } from "@angular/router"
import { distinctUntilChanged, EMPTY, map, startWith, Subject, switchMap, take } from "rxjs"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { BadgeTone } from "@/app/shared/ui/badge-tone.directive"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { CatalogFrame } from "@/app/shared/components/catalog-frame/catalog-frame"
import { CustomerAcquisitionStore } from "../../state/customer-acquisition.store"
import { crmCatalogPageContext } from "../../navigation/crm-catalog-page-context"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { BrnDialogRef } from "@spartan-ng/brain/dialog"
import { HotToastService } from "@ngxpert/hot-toast"
import { LeadEditor } from "../../components/lead-editor/lead-editor"
import { LeadFollowUps } from "../../components/lead-follow-ups/lead-follow-ups"
import { LeadRequestHandoff } from "../../components/lead-request-handoff/lead-request-handoff"
import { PropertyEditor } from "../../components/property-editor/property-editor"
import {
  ServiceRequestEditor,
  ServiceRequestPrefill
} from "@/app/features/operations/presentation/components/service-request-editor/service-request-editor"
import { Lead } from "../../../domain/entities/lead.entity"
import { CrmNotes } from "@/app/features/communications/presentation/components/crm-notes/crm-notes"
import { CrmEmails } from "@/app/features/communications/presentation/components/crm-emails/crm-emails"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { CrmLeadDetailMessageKey, crmLeadDetailMessage } from "../../i18n/crm-lead-detail.messages"
import { MessageParams } from "@/app/core/i18n/messages"
import { serviceTypeLabel } from "@/app/shared/i18n/service-type-label"

/**
 * Presentation keys of the closed home-size wire codes the public form captures. The label reads the
 * same square-foot range the code names: never bedrooms, never an invented measurement. An unknown
 * code is printed literally instead of being guessed.
 */
const HOME_SIZE_KEYS: Partial<Record<string, CrmLeadDetailMessageKey>> = {
  UNDER_1000_SQFT: "detail.homeSize.under1000",
  BETWEEN_1000_AND_2000_SQFT: "detail.homeSize.between1000and2000",
  BETWEEN_2000_AND_3000_SQFT: "detail.homeSize.between2000and3000",
  OVER_3000_SQFT: "detail.homeSize.over3000"
}
/** Only the documented positive int32 identity may name a customer returned by a write. */
const linkedId = (value: number): boolean =>
  Number.isSafeInteger(value) && value > 0 && value <= 2147483647

@Component({
  selector: "app-lead-detail-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    CatalogFrame,
    HlmButtonImports,
    HlmAlertImports,
    HlmSpinnerImports,
    HlmBadgeImports,
    BadgeTone,
    LeadFollowUps,
    CrmNotes,
    CrmEmails
  ],
  templateUrl: "./lead-detail-page.html"
})
export class LeadDetailPage {
  private readonly route = inject(ActivatedRoute)
  private readonly destroyRef = inject(DestroyRef)
  private readonly acquisition = inject(CustomerAcquisitionStore)
  private readonly dialogs = inject(HlmDialogService)
  private readonly overlays = inject(Dialog)
  /**
   * Inherited from the `/admin` shell: this page and the panel it mounts resolve their own copy from
   * it, and the dialogs it opens are attached outside this injector, so their reactive reader is
   * forwarded through the dialog context.
   */
  private readonly i18n = inject(LocaleScope)
  readonly convertedCustomerId = signal<number | null>(null)
  private readonly toast = inject(HotToastService)
  private dialog: BrnDialogRef | undefined
  private readonly ownerChanged = new Subject<void>()
  readonly ownerChanged$ = this.ownerChanged.asObservable()
  private ownerRevision = 0
  readonly followUpsOpen = signal(false)
  private readonly followUpsPanel = viewChild(LeadFollowUps)
  private readonly followUpsDisclosure =
    viewChild<ElementRef<HTMLDetailsElement>>("followUpsDisclosure")
  /** The converted-prospect copy that explains why the guide cannot start. */
  readonly handoffNotice = signal<CrmLeadDetailMessageKey | null>(null)
  private readonly scope = createSessionReadScope(() => {
    this.convertedCustomerId.set(null)
    this.followUpsOpen.set(false)
    this.handoffNotice.set(null)
    this.followUpsPanel()?.stop()
    this.dialog?.close()
  })
  readonly followUpsCurrent = () =>
    !this.destroyRef.destroyed &&
    this.followUpsOpen() &&
    !this.dialog?.open &&
    !!this.followUpsDisclosure()?.nativeElement.open &&
    this.lead()?.id === this.id() &&
    this.scope.check()
  readonly writing = this.acquisition.writing
  readonly id = signal<number | null>(null)
  private readonly params = signal(this.route.snapshot.queryParamMap)
  readonly backContext = computed(() => crmCatalogPageContext(this.params()))
  private readonly selection = computed(() =>
    this.id() === null ? undefined : this.acquisition.selectLead(this.id()!)
  )
  readonly detail = computed(() => this.selection()?.())
  /**
   * The adapter's typed absence, distinct from a transient failure: repeating the same `GET` cannot
   * produce the record, so this state is definitive and offers no retry.
   */
  readonly notFound = computed(() => this.detail()?.error?.code === "LEAD_NOT_FOUND")
  readonly lead = computed(() => {
    const entry = this.detail()
    return entry?.loaded && entry.data?.id === this.id() ? entry.data : undefined
  })
  private readonly retries = new Subject<boolean>()
  /**
   * Copy of this page in the language the shell applies. It reads the locale signal, so a confirmed
   * language change re-renders the labels and every computed built from them, without a remount.
   */
  t(key: CrmLeadDetailMessageKey, params?: MessageParams): string {
    return crmLeadDetailMessage(this.i18n.language(), key, params)
  }
  /** The closed home-size code selects its own label; an unknown code is printed literally. */
  private homeSizeLabel(code: string | null): string | null {
    if (code === null) return null
    const key = HOME_SIZE_KEYS[code]
    return key ? this.t(key) : code
  }
  /**
   * The supplied service type of the web capture in this page's locale: the one shared bilingual
   * label of the catalog. Unknown supplied text stays literal and an absent one stays absent.
   */
  private serviceTypeText(name: string | null): string | null {
    return serviceTypeLabel(name, this.i18n.language())
  }
  readonly profile = computed(() => {
    const lead = this.lead()
    return lead
      ? [
          [this.t("detail.field.id"), lead.id],
          [this.t("detail.field.email"), lead.email],
          [this.t("detail.field.phone"), lead.phone],
          [this.t("detail.field.origin"), lead.originId],
          [this.t("detail.field.stage"), lead.stageId],
          [this.t("detail.field.referenceAddress"), lead.referenceAddress],
          [this.t("detail.field.registeredAt"), lead.registeredAt.toISOString()],
          [this.t("detail.field.registeredBy"), lead.registeredByUserId]
        ]
      : []
  })
  /**
   * Detail-only capture: the four documented values as their own labelled fields. Every value is
   * supplied by the server or null, and the preferred day stays the literal calendar string.
   */
  readonly webQuote = computed(() => {
    const capture = this.lead()?.webQuote
    return capture
      ? [
          [this.t("detail.webQuote.serviceType"), this.serviceTypeText(capture.serviceTypeName)],
          [this.t("detail.webQuote.postalCode"), capture.postalCode],
          [this.t("detail.webQuote.homeSize"), this.homeSizeLabel(capture.homeSize)],
          [this.t("detail.webQuote.preferredDay"), capture.preferredDay]
        ]
      : []
  })
  readonly errorMessage = computed(() => {
    switch (this.detail()?.error?.code) {
      case "LEAD_NOT_FOUND":
      case "NOT_FOUND":
        return this.t("detail.notFound")
      case "FORBIDDEN":
        return this.t("detail.forbidden")
      case "UNAUTHENTICATED":
        return this.t("detail.session")
      case "UNCONFIGURED":
        return this.t("detail.unconfigured")
      default:
        return this.t("detail.loadError")
    }
  })

  constructor() {
    this.destroyRef.onDestroy(() => this.dialog?.close())
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.params.set(params))
    this.route.paramMap
      .pipe(
        map(params => {
          const text = params.get("id") ?? "",
            id = Number(text)
          return /^\d+$/.test(text) && Number.isSafeInteger(id) && id > 0 && id <= 2147483647
            ? id
            : null
        }),
        distinctUntilChanged(),
        switchMap(id => {
          // Cancel the captured editor before selecting any replacement owner's data.
          this.ownerRevision++
          this.convertedCustomerId.set(null)
          this.ownerChanged.next()
          this.followUpsOpen.set(false)
          this.dialog?.close()
          this.id.set(id)
          // Route replacement releases the old observer; root state owns TTL/session/SSR fencing.
          return id === null || !this.scope.check()
            ? EMPTY
            : this.retries.pipe(
                startWith(false),
                switchMap(force => this.acquisition.observeLead(id, force))
              )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
  }

  edit(): void {
    const lead = this.lead()
    if (
      !lead ||
      lead.id !== this.id() ||
      !this.scope.check() ||
      this.destroyRef.destroyed ||
      this.writing() ||
      this.dialog?.open
    )
      return
    const generation = this.scope.generation(),
      revision = this.ownerRevision
    const current = () =>
      !this.destroyRef.destroyed &&
      revision === this.ownerRevision &&
      this.id() === lead.id &&
      this.scope.check() &&
      generation === this.scope.generation() &&
      !!this.dialog?.open
    this.dialog = this.dialogs.open(LeadEditor, {
      context: {
        lead,
        owner: this.destroyRef,
        ownerChanged$: this.ownerChanged.asObservable(),
        current,
        language: () => this.i18n.language(),
        onSaved: () => {
          if (current()) this.toast.success(this.t("detail.toastUpdated"))
          // Existing root observers revalidate detail and active inboxes; do not reload twice.
        }
      },
      showCloseButton: false,
      disableClose: true,
      contentClass: "sm:max-w-2xl"
    })
  }

  convert(): void {
    this.openConversion()
  }

  /**
   * Guided start from a verified prospect (`T4c`, `S3`). The client comes only from the real link the
   * protected detail reports: it is never inferred from the email, from the `convertido` flag or from
   * a lookup, and no conversion POST is sent to discover it. Without a link an unconverted prospect
   * goes through the existing explicit conversion; a converted one without a published link is
   * explained and re-read instead of being forced into another customer.
   */
  createRequest(): void {
    const lead = this.lead()
    if (
      !lead ||
      lead.id !== this.id() ||
      !lead.webQuote ||
      !this.scope.check() ||
      this.destroyRef.destroyed ||
      this.writing() ||
      this.dialog?.open ||
      this.overlays.openDialogs.length
    )
      return
    this.handoffNotice.set(null)
    if (lead.linkedCustomerId !== undefined) {
      this.openHandoff(lead, lead.linkedCustomerId)
      return
    }
    if (lead.isConverted) {
      this.handoffNotice.set("detail.convertedWithoutLink")
      return
    }
    this.openConversion(customerId => {
      const current = this.lead()
      // Only the documented positive int32 identity returned by the confirmed write may continue.
      if (!linkedId(customerId) || !current || current.id !== lead.id) return
      this.openHandoff(current, customerId)
    })
  }

  /** Explicit re-read of the source when a converted prospect has no published link. */
  refreshLead(): void {
    if (this.detail()?.loading || this.detail()?.refreshing) return
    this.handoffNotice.set(null)
    this.retry()
  }

  private openConversion(resume?: (customerId: number) => void): void {
    const lead = this.lead()
    if (
      !lead ||
      lead.id !== this.id() ||
      !this.scope.check() ||
      this.destroyRef.destroyed ||
      this.writing() ||
      this.dialog?.open ||
      this.overlays.openDialogs.length
    )
      return
    const alive = this.stepAlive(lead.id)
    let confirmed: number | null = null
    let ref: BrnDialogRef | undefined
    const current = () => !!ref?.open && alive()
    ref = this.dialogs.open(LeadConversionDialog, {
      context: {
        leadId: lead.id,
        name: lead.name,
        owner: this.destroyRef,
        ownerChanged$: this.ownerChanged$,
        current,
        language: () => this.i18n.language(),
        onConfirmed: (customerId: number, accountCreated: boolean) => {
          if (!current()) return
          this.toast.success(
            accountCreated
              ? this.t("detail.toastConvertedAccount")
              : this.t("detail.toastConverted")
          )
          if (current()) this.convertedCustomerId.set(customerId)
          if (current()) confirmed = customerId
          // Root observers own invalidation/refetches. No copied profile or optimistic flag.
        }
      },
      showCloseButton: false,
      disableClose: true,
      contentClass: "sm:max-w-lg"
    })
    this.dialog = ref
    if (!resume) return
    // The guide resumes only after this confirmation dialog is safely closed, never on top of it.
    ref.closed$.pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!alive() || confirmed === null) return
      resume(confirmed)
    })
  }

  /**
   * One fence for every guided step: the route owner, its revision, the loaded prospect and the
   * session generation must still be the same. Same-session renewal keeps the work; replacement,
   * removal or destruction closes it.
   */
  private stepAlive(leadId: number) {
    const revision = this.ownerRevision,
      generation = this.scope.generation()
    return () =>
      !this.destroyRef.destroyed &&
      revision === this.ownerRevision &&
      this.id() === leadId &&
      this.lead()?.id === leadId &&
      this.scope.check() &&
      generation === this.scope.generation()
  }

  private openHandoff(lead: Lead, customerId: number): void {
    const alive = this.stepAlive(lead.id),
      capture = lead.webQuote
    let ref: BrnDialogRef | undefined
    const current = () => !!ref?.open && alive()
    ref = this.dialogs.open(LeadRequestHandoff, {
      context: {
        leadId: lead.id,
        leadName: lead.name,
        customerId,
        capture: {
          serviceTypeId: capture?.serviceTypeId ?? null,
          serviceTypeName: capture?.serviceTypeName ?? null,
          preferredDay: capture?.preferredDay ?? null
        },
        owner: this.destroyRef,
        ownerChanged$: this.ownerChanged$,
        current,
        language: () => this.i18n.language(),
        onContinue: (prefill: ServiceRequestPrefill) => {
          if (!current() || prefill.customerId !== customerId) return
          ref?.close()
          this.openGuidedRequest(lead.id, prefill)
        },
        onAddProperty: (customer: { readonly id: number; readonly name: string }) => {
          if (!current() || customer.id !== customerId) return
          ref?.close()
          this.openGuidedProperty(lead.id, customer)
        }
      },
      showCloseButton: false,
      disableClose: true,
      contentClass: "sm:max-w-lg"
    })
    this.dialog = ref
  }

  /**
   * Explicit property creation for the same verified customer, through the unchanged editor. Its
   * context exposes no created identity, so nothing is seeded from it: after a confirmed save the
   * guide resumes and the request editor reads the owner properties again, letting the operator
   * select the freshly loaded record. Cancelling returns to the guide instead of dropping it.
   */
  private openGuidedProperty(
    leadId: number,
    customer: { readonly id: number; readonly name: string }
  ): void {
    const alive = this.stepAlive(leadId)
    let ref: BrnDialogRef | undefined
    const current = () => !!ref?.open && alive()
    let saved = false
    ref = this.dialogs.open(PropertyEditor, {
      context: {
        customerId: customer.id,
        customerName: customer.name,
        property: null,
        owner: this.destroyRef,
        ownerChanged$: this.ownerChanged$,
        current,
        onSaved: () => {
          if (!current()) return
          saved = true
          this.toast.success(this.t("detail.toastPropertyCreated"))
        }
      },
      showCloseButton: false,
      disableClose: true,
      contentClass: "sm:max-w-2xl max-h-[90dvh] overflow-y-auto"
    })
    this.dialog = ref
    ref.closed$.pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!alive()) return
      const lead = this.lead()
      if (!lead || lead.id !== leadId) return
      if (saved) this.openGuidedRequest(leadId, this.guidedPrefill(lead, customer.id))
      else this.openHandoff(lead, customer.id)
    })
  }

  /** Captured seeds only: the editor revalidates every one of them before dispatching. */
  private guidedPrefill(lead: Lead, customerId: number): ServiceRequestPrefill {
    const capture = lead.webQuote
    return {
      customerId,
      ...(capture?.serviceTypeId == null ? {} : { serviceTypeId: capture.serviceTypeId }),
      ...(capture?.preferredDay ? { desiredDate: capture.preferredDay } : {})
    }
  }

  private openGuidedRequest(leadId: number, prefill: ServiceRequestPrefill): void {
    const alive = this.stepAlive(leadId)
    let ref: BrnDialogRef | undefined
    const current = () => !!ref?.open && alive()
    ref = this.dialogs.open(ServiceRequestEditor, {
      context: {
        owner: this.destroyRef,
        current,
        onSaved: () => {
          if (current()) this.toast.success(this.t("detail.toastRequestCreated"))
        },
        prefill,
        // The overlay is attached from the root injector, so the guided capture receives the same
        // reactive locale this page renders instead of a frozen copy.
        locale: this.i18n.language
      },
      disableClose: true,
      showCloseButton: false,
      contentClass: "sm:max-w-xl max-h-[90dvh] overflow-y-auto"
    })
    this.dialog = ref
  }

  toggleFollowUps(ownerId: number, event: Event): void {
    const target = event.target as HTMLDetailsElement
    if (
      this.destroyRef.destroyed ||
      ownerId !== this.id() ||
      this.lead()?.id !== ownerId ||
      target !== this.followUpsDisclosure()?.nativeElement ||
      !target.isConnected ||
      !this.scope.check()
    )
      return
    if (!target.open) this.followUpsPanel()?.stop()
    this.followUpsOpen.set(target.open)
  }

  retry(): void {
    if (
      !this.destroyRef.destroyed &&
      this.id() !== null &&
      !this.detail()?.loading &&
      !this.detail()?.refreshing
    )
      this.retries.next(true)
  }
}
