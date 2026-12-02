import { isPlatformBrowser, Location } from "@angular/common"
import {
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  OnInit,
  PLATFORM_ID,
  signal
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { ActivatedRoute, RouterLink } from "@angular/router"
import { BrnDialogRef } from "@spartan-ng/brain/dialog"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { NgIcon, provideIcons } from "@ng-icons/core"
import { lucidePlus } from "@ng-icons/lucide"
import { HotToastService } from "@ngxpert/hot-toast"
import { catchError, debounceTime, EMPTY, Subject, switchMap, takeUntil, tap } from "rxjs"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmEmptyImports } from "@spartan-ng/helm/empty"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { HlmTableImports } from "@spartan-ng/helm/table"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import { PaginationResponse } from "@/app/shared/pagination/pagination.response"
import {
  CatalogFilters,
  CatalogFilterSelect
} from "@/app/shared/components/catalog-filters/catalog-filters"
import { CatalogFrame } from "@/app/shared/components/catalog-frame/catalog-frame"
import { TablePagination } from "@/app/shared/components/table-pagination/table-pagination"
import { FieldOperationsError } from "../../../domain/errors/field-operations.error"
import {
  HrDirectoryMessageKey,
  hrDirectoryErrorKey,
  hrDirectoryMessage
} from "../../i18n/hr-directory.messages"
import { FieldStaffSummary } from "../../../domain/models/field-staff-summary"
import { FieldStaffQuery } from "../../../domain/params/field-operations.params"
import {
  staffPageContext,
  staffPagingParams,
  staffReturnFilters,
  staffReturnState,
  StaffNavigationOwner
} from "../../navigation/staff-page-context"
import { FieldStaffStore } from "../../state/field-staff.store"
import { StaffEditor } from "../../components/staff-editor/staff-editor"
import { RRHH_METRICS_REFRESH } from "../rrhh-shell/rrhh-metrics-refresh"

type Query = FieldStaffQuery & { offset: number; limit: number }
type Page = PaginationResponse<FieldStaffSummary>

@Component({
  selector: "app-staff-page",
  imports: [
    RouterLink,
    CatalogFrame,
    CatalogFilters,
    TablePagination,
    HlmAlertImports,
    HlmBadgeImports,
    HlmButtonImports,
    HlmEmptyImports,
    HlmSpinnerImports,
    HlmTableImports,
    NgIcon
  ],
  providers: [provideIcons({ lucidePlus })],
  templateUrl: "./staff-page.html"
})
export class StaffPage implements OnInit {
  private readonly staff = inject(FieldStaffStore)
  private readonly injector = inject(Injector)
  private readonly destroyRef = inject(DestroyRef)
  private readonly route = inject(ActivatedRoute)
  private readonly location = inject(Location)
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID))
  private readonly dialogs = inject(HlmDialogService)
  private readonly toast = inject(HotToastService)
  /** Inherited from the `/admin` shell through `AdminShell`; this page installs no scope. */
  private readonly i18n = inject(LocaleScope)
  private editor: BrnDialogRef | undefined
  /** The frame that owns the moved module totals; absent when this page is rendered standalone. */
  private readonly metrics = inject(RRHH_METRICS_REFRESH, { optional: true })
  private readonly requested = signal<Query>(staffPageContext(this.route.snapshot.queryParamMap))
  private readonly navigationOwner = signal<StaffNavigationOwner | null>(null)
  // Only controls and admission failures are local; verified read state stays in the root store.
  readonly searchDraft = signal("")
  readonly active = signal<boolean | null>(null)
  private readonly admissionError = signal<FieldOperationsError | undefined>(undefined)
  /** Shared filter row (CRM/Operations/IAM parity): only the directory query consumes it. */
  readonly statusFilters = computed<readonly CatalogFilterSelect[]>(() => [
    {
      id: "staff-active",
      label: this.t("directory.statusLabel"),
      allLabel: this.t("directory.statusAll"),
      value: this.active() === null ? "" : this.active() ? "true" : "false",
      options: [
        { value: "true", label: this.t("directory.statusActive") },
        { value: "false", label: this.t("directory.statusInactive") }
      ]
    }
  ])
  readonly list = computed(() => this.staff.selectStaff(this.requested()))
  readonly result = computed(() => this.list().result)
  readonly rows = computed(() => this.result()?.items ?? [])
  readonly query = computed<Query>(() => {
    const page = this.result()
    return page ? { ...this.requested(), offset: page.offset, limit: page.limit } : this.requested()
  })
  readonly paging = computed(() => staffPagingParams(this.query()))
  readonly returnState = computed(() => staffReturnState(this.query(), this.navigationOwner()))
  readonly currentPage = computed(() => this.query().offset / this.query().limit + 1)
  readonly pageCount = computed(() =>
    Math.max(1, Math.ceil((this.result()?.total ?? 0) / this.query().limit))
  )
  readonly rangeStart = computed(() => (this.rows().length ? this.result()!.offset + 1 : 0))
  readonly rangeEnd = computed(() =>
    this.rows().length ? this.result()!.offset + this.rows().length : 0
  )
  readonly error = computed(() => this.list().error ?? this.admissionError())
  /** Read failure as copy: the code is mapped, the server message is never printed. */
  readonly errorKey = computed<HrDirectoryMessageKey>(() =>
    hrDirectoryErrorKey(this.error()?.code ?? "")
  )
  private readonly queries = new Subject<{ query: Query; force: boolean } | null>()
  private readonly searches = new Subject<{ text: string; generation: number }>()
  private revision = 0
  private recoveryUsed = false
  private readonly scope = createSessionReadScope(() => {
    this.revision++
    this.queries.next(null)
    this.navigationOwner.set(null)
    this.searchDraft.set("")
    this.active.set(null)
    this.admissionError.set(undefined)
    this.requested.set({ offset: 0, limit: 20 })
    const generation = this.scope.generation()
    // Session notifications run inside a transition. Read only after that transition settles.
    queueMicrotask(() => {
      if (!this.current(generation)) return
      this.captureOwner()
      this.recoveryUsed = false
      this.load({ offset: 0, limit: 20 })
    })
  })

  constructor() {
    this.destroyRef.onDestroy(() => this.editor?.close())
  }

  /**
   * The only write entry point of the directory: registration with the optional access account,
   * fenced by the session/route generation, the dialog lifecycle and its pending gate.
   */
  create(): void {
    if (this.destroyRef.destroyed || !this.scope.check() || this.editor?.open) return
    const generation = this.scope.generation()
    const current = () =>
      !this.destroyRef.destroyed && this.scope.check() && generation === this.scope.generation()
    this.editor = this.dialogs.open(StaffEditor, {
      context: {
        staff: null,
        owner: this.destroyRef,
        // The root dialog service does not reach the `/admin` scope; the page hands it over.
        locale: this.i18n.language,
        onSaved: () => {
          if (!current()) return
          this.toast.success(this.t("directory.created"))
          // Confirmed success only: one fresh read of the page this consumer is showing.
          if (current()) this.load(this.query(), true)
          // T3: the frame owns the module totals now, so this page only reports the confirmed
          // write. It never reads a one-row count itself and a standalone page does nothing here.
          if (current()) this.metrics?.requestStaffTotalsRefresh()
        }
      },
      showCloseButton: false,
      disableClose: true,
      contentClass: "sm:max-w-lg max-h-[90dvh] overflow-y-auto"
    })
  }

  /** Copy of this page in the active locale, placeholders resolved. */
  t(key: HrDirectoryMessageKey, params?: MessageParams): string {
    return hrDirectoryMessage(this.i18n.language(), key, params)
  }

  ngOnInit(): void {
    const ready = this.scope.check()
    if (ready) {
      this.captureOwner()
      const filters = staffReturnFilters(
        this.browser ? this.location.getState() : undefined,
        this.navigationOwner()
      )
      this.requested.update(query => ({ ...query, ...filters }))
      this.searchDraft.set(filters.search ?? "")
      this.active.set(filters.isActive ?? null)
    }
    this.queries
      .pipe(
        switchMap(request => {
          if (!request) return EMPTY
          const { query, force } = request
          const revision = this.revision,
            generation = this.scope.generation()
          return this.staff.observeStaff(query, force).pipe(
            takeUntil(this.scope.cancelled$),
            tap(response => {
              if (!this.current(generation, revision)) return
              if (!response.success) {
                if (!this.staff.selectStaff(query).error) this.admissionError.set(response.error)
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
                    ...query,
                    offset: Math.floor((page.total - 1) / page.limit) * page.limit,
                    limit: page.limit
                  },
                  true
                )
              })
            }),
            catchError(() => {
              if (this.current(generation, revision))
                this.admissionError.set(new FieldOperationsError("UNKNOWN", "Staff read failed"))
              return EMPTY
            })
          )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
    this.searches
      .pipe(debounceTime(250), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ text, generation }) => {
        if (!this.current(generation)) return
        const search = text.trim()
        if (search === (this.requested().search ?? "")) return
        this.recoveryUsed = false
        this.load({ ...this.query(), offset: 0, search: search || undefined })
      })
    if (ready) this.load(this.requested())
  }

  private captureOwner(): void {
    const session = this.injector.get(AuthStore).session()
    this.navigationOwner.set(
      session && session.expiresAt !== null && session.expiresAt > Date.now()
        ? { userId: session.id, sessionDeadline: session.expiresAt }
        : null
    )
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

  search(value: string): void {
    if (this.destroyRef.destroyed || !this.scope.check()) return
    this.searchDraft.set(value)
    this.searches.next({ text: value, generation: this.scope.generation() })
  }

  /** The shared filter row emits `""` for its "all" option; the query keeps `isActive` absent. */
  filterActive(value: string | null | undefined): void {
    if (
      this.destroyRef.destroyed ||
      !this.scope.check() ||
      !["", "all", "true", "false"].includes(value ?? "")
    )
      return
    const active = value === "true" ? true : value === "false" ? false : null
    if (active === this.active()) return
    this.active.set(active)
    this.recoveryUsed = false
    this.load({ ...this.query(), offset: 0, isActive: active ?? undefined })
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
    this.load({ ...this.query(), offset: (page - 1) * this.query().limit })
  }
}
