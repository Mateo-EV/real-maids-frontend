import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import {
  ActivatedRoute,
  convertToParamMap,
  NavigationStart,
  PRIMARY_OUTLET,
  Router,
  RouterLink
} from "@angular/router"
import { DEFAULT_DIALOG_CONFIG, Dialog, DialogConfig } from "@angular/cdk/dialog"
import { BrnDialogRef, BrnDialogService } from "@spartan-ng/brain/dialog"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { HotToastService } from "@ngxpert/hot-toast"
import { ServiceOrderScheduleDialog } from "../../components/service-order-schedule-dialog/service-order-schedule-dialog"
import { OrderEvidence } from "../../components/order-evidence/order-evidence"
import { ServiceOrderWriteDialogContext } from "../../components/service-order-write-dialog-context"
import {
  catchError,
  distinctUntilChanged,
  EMPTY,
  map,
  startWith,
  Subject,
  switchMap,
  takeUntil,
  tap
} from "rxjs"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { BadgeTone } from "@/app/shared/ui/badge-tone.directive"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmEmptyImports } from "@spartan-ng/helm/empty"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { CatalogFrame } from "@/app/shared/components/catalog-frame/catalog-frame"
import { OperationsError } from "../../../domain/errors/operations.error"
import {
  OperationsOrdersMessageKey,
  operationsOrderDetailErrorKey,
  operationsOrdersMessage
} from "../../i18n/operations-orders.messages"
import type { ScheduleSummary } from "../../../domain/models/operations-read.models"
import { serviceTypeLabel } from "@/app/shared/i18n/service-type-label"
import {
  serviceOrderPageContext,
  serviceOrderPagingParams,
  serviceOrderRouteId
} from "../../navigation/service-order-page-context"
import { ServiceOrdersStore } from "../../state/service-orders.store"

type DetailField = readonly [label: string, value: string | number | null]

@Component({
  selector: "app-service-order-detail-page",
  providers: [
    HlmDialogService,
    BrnDialogService,
    Dialog,
    {
      provide: DEFAULT_DIALOG_CONFIG,
      useFactory: () => ({
        ...new DialogConfig(),
        ...inject(DEFAULT_DIALOG_CONFIG, { optional: true, skipSelf: true }),
        closeOnNavigation: false
      })
    }
  ],
  imports: [
    RouterLink,
    CatalogFrame,
    OrderEvidence,
    HlmAlertImports,
    HlmBadgeImports,
    BadgeTone,
    HlmButtonImports,
    HlmEmptyImports,
    HlmSpinnerImports
  ],
  templateUrl: "./service-order-detail-page.html"
})
export class ServiceOrderDetailPage {
  private readonly route = inject(ActivatedRoute)
  private readonly destroyRef = inject(DestroyRef)
  private readonly orders = inject(ServiceOrdersStore)
  private readonly router = inject(Router)
  private readonly dialogs = inject(HlmDialogService)
  private readonly toast = inject(HotToastService, { optional: true })
  /** Runtime translations of this page; `/admin` owns the scope this page reads. */
  private readonly i18n = inject(LocaleScope)
  private dialog: BrnDialogRef | undefined
  private dialogIdentity: object | undefined
  private departing = false
  readonly writing = this.orders.writing
  private readonly retries = new Subject<boolean>()
  private readonly ownerChanged = new Subject<void>()
  private readonly params = signal(this.route.snapshot.queryParamMap)
  private readonly observationError = signal<OperationsError | undefined>(undefined)
  private readonly accessElement = viewChild<ElementRef<HTMLDetailsElement>>("propertyAccess")
  private ownerGeneration = -1
  readonly id = signal<number | null>(null)
  readonly ownerRevision = signal(0)
  readonly ownerActive = signal(false)
  readonly accessVisible = signal(false)
  private readonly scope = createSessionReadScope(() => this.stopOwner())

  readonly backContext = computed(() =>
    serviceOrderPagingParams(serviceOrderPageContext(this.params()))
  )
  // Key DOM lifetimes by route/session ownership, not by return parameters or
  // refreshed result objects. No local writable copy of order data is retained.
  readonly views = computed(() => [{ id: this.id(), revision: this.ownerRevision() }])
  readonly detail = computed(() => {
    const id = this.id()
    return id === null || !this.ownerActive() ? undefined : this.orders.selectOrder(id)
  })
  readonly selected = computed(() => {
    const result = this.detail()?.result
    return result?.order.id === this.id() ? result : undefined
  })
  readonly error = computed(() => this.detail()?.error ?? this.observationError())
  readonly errorMessage = computed(() =>
    this.t(operationsOrderDetailErrorKey(this.error()?.code ?? "UNKNOWN"))
  )
  /** Copy of this page in the locale `/admin` applies, with its placeholders resolved. */
  t(key: OperationsOrdersMessageKey, params?: MessageParams): string {
    return operationsOrdersMessage(this.i18n.language(), key, params)
  }
  readonly orderFields = computed<readonly DetailField[]>(() => {
    const order = this.selected()?.order
    return order
      ? [
          [this.t("order.id"), order.id],
          [this.t("order.code"), order.code],
          [this.t("order.statusCode"), order.status],
          [this.t("order.requestId"), order.requestId],
          [this.t("order.customer"), order.customerName],
          [this.t("order.customerId"), order.customerId],
          [this.t("order.property"), order.propertyName],
          [this.t("order.propertyId"), order.propertyId],
          [
            this.t("order.serviceType"),
            serviceTypeLabel(order.serviceTypeName, this.i18n.language())
          ],
          [this.t("order.serviceTypeId"), order.serviceTypeId],
          [this.t("order.duration"), order.estimatedDurationMinutes],
          [this.t("order.amount"), order.estimatedAmount],
          [this.t("order.createdAt"), order.createdAt.toISOString()],
          [this.t("order.updatedAt"), order.updatedAt?.toISOString() ?? null]
        ]
      : []
  })
  readonly propertyFields = computed<readonly DetailField[]>(() => {
    const property = this.selected()?.property
    // Access fields are intentionally absent from every summary projection.
    return property
      ? [
          [this.t("property.alias"), property.alias],
          [this.t("property.address"), property.address],
          [this.t("property.city"), property.city],
          [this.t("property.region"), property.region],
          [this.t("property.postalCode"), property.postalCode],
          [this.t("property.area"), property.areaSquareMeters],
          [this.t("property.rooms"), property.roomCount],
          [this.t("property.bathrooms"), property.bathroomCount],
          [this.t("property.pets"), property.hasPets ? this.t("common.yes") : this.t("common.no")],
          [
            this.t("property.active"),
            property.isActive ? this.t("property.activeValue") : this.t("property.inactiveValue")
          ],
          [this.t("property.createdAt"), property.createdAt.toISOString()]
        ]
      : []
  })

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.stopOwner()
      this.ownerChanged.complete()
      this.retries.complete()
    })
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      if (!(event instanceof NavigationStart)) return
      const segments = this.router.parseUrl(event.url).root.children[PRIMARY_OUTLET]?.segments
      const sameOwner =
        segments?.length === 4 &&
        segments[0].path === "admin" &&
        segments[1].path === "operations" &&
        segments[2].path === "orders" &&
        serviceOrderRouteId(convertToParamMap({ id: segments[3].path })) === this.id()
      if (!sameOwner) {
        this.departing = true
        this.stopDialog()
      }
    })
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.params.set(params))
    this.route.paramMap
      .pipe(
        map(params => serviceOrderRouteId(params)),
        distinctUntilChanged(),
        switchMap(id => {
          // switchMap releases the previous observation before replacement data
          // can be selected. Session cancellation never automatically rereads.
          this.stopOwner()
          this.departing = false
          this.id.set(id)
          if (id === null || !this.scope.check()) return EMPTY
          this.ownerGeneration = this.scope.generation()
          this.ownerActive.set(true)
          const revision = this.ownerRevision()
          return this.retries.pipe(
            startWith(false),
            switchMap(force => {
              if (!this.current(id, revision)) return EMPTY
              this.observationError.set(undefined)
              return this.orders.observeOrder(id, force).pipe(
                tap(result => {
                  if (!this.current(id, revision)) return
                  // Admission failures have no admitted root entry. Keep only
                  // their safe observation error locally, never a result cache.
                  this.observationError.set(
                    !result.success && !this.orders.selectOrder(id).error ? result.error : undefined
                  )
                }),
                catchError(() => {
                  if (this.current(id, revision))
                    this.observationError.set(
                      new OperationsError("UNKNOWN", "No se pudo consultar la orden.")
                    )
                  return EMPTY
                })
              )
            }),
            takeUntil(this.ownerChanged),
            takeUntil(this.scope.cancelled$)
          )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
  }

  scheduleFields(schedule: ScheduleSummary): readonly DetailField[] {
    return [
      [this.t("schedule.id"), schedule.id],
      [this.t("schedule.date"), schedule.date],
      [this.t("schedule.start"), schedule.startTime],
      [this.t("schedule.end"), schedule.endTime],
      [this.t("schedule.current"), schedule.isCurrent ? this.t("common.yes") : this.t("common.no")],
      [this.t("schedule.reason"), schedule.reasonName],
      [this.t("schedule.registeredBy"), schedule.registeredByName],
      [this.t("schedule.registeredAt"), schedule.registeredAt.toISOString()]
    ]
  }

  toggleAccess(element: HTMLDetailsElement, id: number | null, revision: number): void {
    if (
      !this.current(id, revision) ||
      this.accessElement()?.nativeElement !== element ||
      !this.selected()
    )
      return
    this.accessVisible.set(element.open)
  }

  retry(id: number | null, revision: number): void {
    if (!this.current(id, revision)) return
    // Native close can precede its queued toggle. Never let a retry preserve or
    // remount secret DOM merely because the previous open signal was still true.
    if (!this.accessElement()?.nativeElement.open) this.accessVisible.set(false)
    const detail = this.detail()
    if (detail?.loading || detail?.refreshing) return
    this.retries.next(true)
  }

  private current(id: number | null, revision: number): boolean {
    return (
      !this.destroyRef.destroyed &&
      id !== null &&
      id === this.id() &&
      revision === this.ownerRevision() &&
      this.ownerActive() &&
      this.scope.check() &&
      this.ownerGeneration === this.scope.generation() &&
      this.ownerActive()
    )
  }

  scheduleOrder(): void {
    this.openScheduleDialog()
  }
  /**
   * T3/S1-S2: the team is no longer replaced inside a modal. The verified order hands its identity
   * and return paging over to the assignment page, which owns the availability calendar.
   */
  manageTeam(): void {
    const id = this.id(),
      context = this.backContext()
    if (id === null || this.departing || this.writing() || !this.current(id, this.ownerRevision()))
      return
    void this.router.navigate(["/admin/operations/orders", id, "team"], {
      queryParams: { page: context.page, size: context.size }
    })
  }

  private openScheduleDialog(): void {
    const selected = this.selected()
    if (
      !selected ||
      this.departing ||
      this.writing() ||
      this.dialog?.open ||
      !this.current(this.id(), this.ownerRevision())
    )
      return
    // Safe captured context excludes the detail's operational access fields.
    const order = {
      ...selected.order,
      schedule: selected.order.schedule ? { ...selected.order.schedule } : null,
      assignedStaff: selected.order.assignedStaff.map(item => ({ ...item }))
    }
    const revision = this.ownerRevision(),
      generation = this.scope.generation(),
      identity = {}
    this.dialogIdentity = identity
    const current = () =>
      !this.departing &&
      this.dialogIdentity === identity &&
      this.current(order.id, revision) &&
      generation === this.scope.generation() &&
      !!this.dialog?.open
    const context: ServiceOrderWriteDialogContext = {
      order,
      owner: this.destroyRef,
      ownerChanged$: this.ownerChanged.asObservable(),
      current,
      onSaved: () => {
        if (current()) this.toast?.success(this.t("detail.toastScheduled"))
      },
      // The dialog is created from the root dialog service's injector, so the shell's scope is not
      // reachable from it: hand over the reactive language this page renders.
      locale: this.i18n.language
    }
    const options = {
      context,
      disableClose: true,
      showCloseButton: false,
      contentClass: "sm:max-w-xl max-h-[90dvh] overflow-y-auto"
    }
    this.dialog = this.dialogs.open(ServiceOrderScheduleDialog, options)
  }
  private stopDialog(): void {
    const dialog = this.dialog
    this.dialog = undefined
    this.dialogIdentity = undefined
    this.ownerChanged.next()
    if (this.destroyRef.destroyed) dialog?.forceClose()
    else dialog?.close()
  }

  private stopOwner(): void {
    this.stopDialog()
    this.ownerActive.set(false)
    this.ownerGeneration = -1
    this.accessVisible.set(false)
    if (!this.destroyRef.destroyed) {
      const element = this.accessElement()?.nativeElement
      if (element) element.open = false
    }
    this.observationError.set(undefined)
    this.ownerRevision.update(revision => revision + 1)
  }
}
