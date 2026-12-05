import { Component, computed, DestroyRef, inject, OnInit, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { ActivatedRoute, RouterLink } from "@angular/router"
import { catchError, EMPTY, Subject, switchMap, takeUntil, tap } from "rxjs"
import { HlmAlert, HlmAlertDescription, HlmAlertTitle } from "@spartan-ng/helm/alert"
import { HlmBadge } from "@spartan-ng/helm/badge"
import { HlmButton } from "@spartan-ng/helm/button"
import {
  HlmEmpty,
  HlmEmptyDescription,
  HlmEmptyHeader,
  HlmEmptyTitle
} from "@spartan-ng/helm/empty"
import { HlmSpinner } from "@spartan-ng/helm/spinner"
import {
  HlmTable,
  HlmTableContainer,
  HlmTBody,
  HlmTd,
  HlmTh,
  HlmTHead,
  HlmTr
} from "@spartan-ng/helm/table"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { OperationsError } from "@/app/features/operations/domain/errors/operations.error"
import { ServiceRequestSummary } from "@/app/features/operations/domain/models/operations-read.models"
import { ServiceRequestsStore } from "@/app/features/operations/presentation/state/service-requests.store"
import {
  portalPageContext,
  portalPagingParams
} from "@/app/experiences/portal/presentation/navigation/portal-paging"
import {
  portalRequestMessage,
  PortalRequestMessageKey
} from "@/app/experiences/portal/presentation/i18n/portal-requests.messages"
import { CatalogFrame } from "@/app/shared/components/catalog-frame/catalog-frame"
import { serviceTypeLabel } from "@/app/shared/i18n/service-type-label"
import { TablePagination } from "@/app/shared/components/table-pagination/table-pagination"
import { PaginationParams } from "@/app/shared/pagination/pagination.params"
import { PaginationResponse } from "@/app/shared/pagination/pagination.response"
import { BadgeTone } from "@/app/shared/ui/badge-tone.directive"

type Query = Required<PaginationParams>
type Page = PaginationResponse<ServiceRequestSummary>

/** The list read failures this page can render, as copy keys; the store's message is never printed. */
function readErrorKey(code: OperationsError["code"] | undefined): PortalRequestMessageKey {
  switch (code) {
    case "FORBIDDEN":
      return "requests.readForbidden"
    case "UNAUTHENTICATED":
      return "common.session"
    case "UNCONFIGURED":
      return "requests.unconfigured"
    case "UNAVAILABLE":
      return "requests.unavailable"
    default:
      return "requests.readError"
  }
}

/**
 * WP10 T2 / S7 — `/portal/requests`, the customer's own read-only request list.
 *
 * The backend already scopes `GET /api/solicitudes` to the caller, so this consumer never sends a
 * customer id and never filters or slices locally: it asks for one page and shows exactly what came
 * back. Paging, freshness (30000 ms, success-only), same-key stale data and session fencing stay in
 * the existing root store; this page owns only its query, its state feedback and its cancellation.
 *
 * Its initial offset/limit are read from `page`/`size` once, on entry, through the single portal
 * paging contract (`navigation/portal-paging`), so returning from a detail lands on the page the
 * customer came from; later navigation is not written back to the URL.
 *
 * Rows open their own read-only detail with the effective page context in the URL. No write action,
 * no invented filter, total or KPI is rendered here.
 *
 * Helm dependencies are declared by name, never as a spread of an imported `*Imports` constant: the
 * dev server re-applies this metadata through `ɵɵnamespaces` and resolves those entries by index,
 * which threw `Cannot read properties of undefined (reading 'HlmCaption')` here and left the page's
 * metadata broken whenever that array and the loaded chunk disagreed.
 */
@Component({
  selector: "app-portal-requests-page",
  imports: [
    RouterLink,
    CatalogFrame,
    TablePagination,
    BadgeTone,
    HlmAlert,
    HlmAlertDescription,
    HlmAlertTitle,
    HlmBadge,
    HlmButton,
    HlmEmpty,
    HlmEmptyDescription,
    HlmEmptyHeader,
    HlmEmptyTitle,
    HlmSpinner,
    HlmTable,
    HlmTableContainer,
    HlmTBody,
    HlmTd,
    HlmTh,
    HlmTHead,
    HlmTr
  ],
  templateUrl: "./portal-requests-page.html"
})
export class PortalRequestsPage implements OnInit {
  private readonly store = inject(ServiceRequestsStore)
  private readonly destroyRef = inject(DestroyRef)
  private readonly route = inject(ActivatedRoute)
  /** Runtime translations of this experience; the portal shell owns the scope this page reads. */
  readonly i18n = inject(LocaleScope)
  /** Captured once, through the portal's single paging contract: entry only, never a live binding. */
  private readonly entry = portalPageContext(this.route.snapshot.queryParamMap)
  private readonly requested = signal<Query>(this.entry)
  private readonly admissionError = signal<OperationsError | undefined>(undefined)
  private readonly queries = new Subject<{ query: Query; force: boolean } | null>()
  private revision = 0
  private recoveryUsed = false
  private readonly scope = createSessionReadScope(() => {
    this.revision++
    this.queries.next(null)
    this.admissionError.set(undefined)
    this.requested.set(this.entry)
    const generation = this.scope.generation()
    // A session replacement runs inside a transition; wait before admitting the new read.
    queueMicrotask(() => {
      if (!this.current(generation)) return
      this.recoveryUsed = false
      this.load(this.entry)
    })
  })

  readonly list = computed(() => this.store.selectRequests(this.requested()))
  readonly result = computed(() => this.list().result)
  readonly rows = computed(() => this.result()?.items ?? [])
  /** Effective server metadata, never the requested one, once a page is verified. */
  readonly query = computed<Query>(() => {
    const page = this.result()
    return page ? { offset: page.offset, limit: page.limit } : this.requested()
  })
  readonly currentPage = computed(() => Math.floor(this.query().offset / this.query().limit) + 1)
  readonly pageCount = computed(() =>
    Math.max(1, Math.ceil((this.result()?.total ?? 0) / this.query().limit))
  )
  /** URL page/size pair for the detail link, derived from the effective returned metadata. */
  readonly paging = computed(() => portalPagingParams(this.query()))
  readonly rangeStart = computed(() => (this.rows().length ? this.result()!.offset + 1 : 0))
  readonly rangeEnd = computed(() =>
    this.rows().length ? this.result()!.offset + this.rows().length : 0
  )
  readonly error = computed(() => this.list().error ?? this.admissionError())
  readonly errorMessage = computed(() => this.t(readErrorKey(this.error()?.code)))

  /** Copy of this page in the locale the portal shell applies, with its placeholders resolved. */
  t(key: PortalRequestMessageKey, params?: MessageParams): string {
    return portalRequestMessage(this.i18n.language(), key, params)
  }
  /**
   * Supplied service type in the locale the portal applies: the shared bilingual label of the
   * service-type catalog. Unknown supplied text is printed literally, never rewritten.
   */
  serviceLabel(name: string): string | null {
    return serviceTypeLabel(name, this.i18n.language())
  }

  ngOnInit(): void {
    this.queries
      .pipe(
        switchMap(request => {
          if (!request) return EMPTY
          const { query, force } = request
          const revision = this.revision
          const generation = this.scope.generation()
          return this.store.observeRequests(query, force).pipe(
            takeUntil(this.scope.cancelled$),
            tap(response => {
              if (!this.current(generation, revision)) return
              if (!response.success) {
                if (!this.store.selectRequests(query).error) this.admissionError.set(response.error)
                return
              }
              const page = response.data
              if (
                this.recoveryUsed ||
                page.items.length ||
                page.total <= 0 ||
                page.offset < page.total
              )
                return
              this.recoveryUsed = true
              queueMicrotask(() => {
                if (!this.current(generation, revision)) return
                this.load(
                  {
                    offset: Math.floor((page.total - 1) / page.limit) * page.limit,
                    limit: page.limit
                  },
                  true
                )
              })
            }),
            catchError(() => {
              if (this.current(generation, revision))
                this.admissionError.set(new OperationsError("UNKNOWN", "Request read failed"))
              return EMPTY
            })
          )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
    if (this.scope.check()) this.load(this.entry)
  }

  retry(): void {
    this.recoveryUsed = false
    this.load(this.requested(), true)
  }

  goToPage(page: number): void {
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > this.pageCount() ||
      page === this.currentPage() ||
      this.list().loading ||
      !this.result()
    )
      return
    this.recoveryUsed = false
    this.load({ offset: (page - 1) * this.query().limit, limit: this.query().limit })
  }

  private current(generation: number, revision?: number): boolean {
    return (
      !this.destroyRef.destroyed &&
      this.scope.check() &&
      generation === this.scope.generation() &&
      (revision === undefined || revision === this.revision)
    )
  }

  private load(query: Query, force = false): void {
    if (this.destroyRef.destroyed || !this.scope.check()) return
    this.revision++
    this.admissionError.set(undefined)
    this.requested.set(query)
    this.queries.next({ query, force })
  }
}
