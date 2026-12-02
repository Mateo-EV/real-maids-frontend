import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { NgIcon, provideIcons } from "@ng-icons/core"
import { lucideChartColumn, lucideFileDown } from "@ng-icons/lucide"
import { HotToastService } from "@ngxpert/hot-toast"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { catchError, EMPTY, map, mergeMap, Subject, switchMap, take, tap } from "rxjs"
import {
  CatalogFilterDate,
  CatalogFilterSelect,
  CatalogFilters
} from "@/app/shared/components/catalog-filters/catalog-filters"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { ReportsMessageKey, reportsMessage } from "../../i18n/reports.messages"
import { CatalogFrame } from "@/app/shared/components/catalog-frame/catalog-frame"
import { HlmTableImports } from "@spartan-ng/helm/table"
import { TablePagination } from "@/app/shared/components/table-pagination/table-pagination"
import { NormalizedPagination } from "@/app/shared/pagination/pagination.params"
import { PaginationResponse } from "@/app/shared/pagination/pagination.response"
import {
  GeneratedReportSummary,
  ReportCsvFile,
  ReportTable,
  reportCellText
} from "../../../domain/models/report.models"
import {
  GenerateReportParams,
  ReportHistoryQuery,
  normalizeGenerateReportParams,
  normalizeReportHistoryQuery,
  normalizeReportPeriod,
  reportRequestKey
} from "../../../domain/params/reports-settings.params"
import { ReportsSettingsErrorCode } from "../../../domain/errors/reports-settings.error"
import { ReportCsvDownload } from "../../../infrastructure/export/report-csv-download"
import { ReportsStore } from "../../state/reports.store"

/** One message key per closed error code: a 403 is a permission error, never an empty screen. */
const errorMessageKeys: Record<ReportsSettingsErrorCode, ReportsMessageKey> = {
  VALIDATION: "error.validation",
  UNAUTHENTICATED: "error.unauthenticated",
  FORBIDDEN: "error.forbidden",
  NETWORK: "error.network",
  NOT_FOUND: "error.notFound",
  CONFLICT: "error.conflict",
  INVALID_RESPONSE: "error.invalidResponse",
  UNEXPECTED: "error.unexpected",
  UNSUPPORTED: "error.unsupported"
}

/** Download-specific copy: a CONFLICT here means another download, never another generation. */
const downloadMessageKeys: Partial<Record<ReportsSettingsErrorCode, ReportsMessageKey>> = {
  CONFLICT: "download.conflict",
  VALIDATION: "download.validation",
  UNSUPPORTED: "download.unsupported",
  INVALID_RESPONSE: "download.invalidResponse",
  UNEXPECTED: "download.unexpected"
}

const downloadMessageKey = (code: ReportsSettingsErrorCode): ReportsMessageKey =>
  downloadMessageKeys[code] ?? errorMessageKeys[code]

/**
 * A failed download is never reported as "nothing was registered": the server can register the
 * record and still fail on the way back, and a same-page retry would then duplicate the history.
 */
const downloadUnknownKey: ReportsMessageKey = "download.noteUnknown"

const downloadRegisteredKey: ReportsMessageKey = "download.noteRegistered"

const initialPage: NormalizedPagination = { offset: 0, limit: 20 }

interface ReadRequest {
  readonly query: ReportHistoryQuery
  readonly force: boolean
}

/**
 * W6 consumer (S4, S5, D3): the report type catalog, the report table and the paged
 * generated-report history of area J.
 *
 * The load-bearing rule is that `GET /api/reportes/{tipo}` generates and is recorded by
 * the backend, so it is a write wearing a GET. `generate()` is therefore the only method
 * that can dispatch it, it is reachable only from the explicit "Generar" button, and:
 *
 * - entering the page reads the catalog and the history and never generates;
 * - choosing a type or typing a period only edits the draft and never generates;
 * - refreshing the history (or retrying a failed read) only reads the history;
 * - while a generation is in flight the action is disabled *and* the root store refuses a
 *   duplicate with `CONFLICT`, so one click is at most one request;
 * - after a confirmed generation exactly one history read is issued so the new record is
 *   visible, and a failure of that read is never turned into a second generation;
 * - a failed generation is only retried by another explicit click.
 *
 * The CSV download (W7) is the same kind of effect, so it is wired the same way: it starts only
 * from the explicit "Descargar CSV" action on the report this screen already shows, never on
 * entry, never on a period change and never on a retry; one confirmed download issues exactly
 * one history read so the new record appears, and a failure reports an unknown outcome instead
 * of inviting a duplicate.
 *
 * There is no polling, no TTL and no read of the store from the template that could
 * subscribe: the component owns one subscription per read stream.
 */
@Component({
  selector: "app-reports-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CatalogFilters,
    CatalogFrame,
    HlmButtonImports,
    HlmTableImports,
    NgIcon,
    TablePagination
  ],
  providers: [provideIcons({ lucideChartColumn, lucideFileDown })],
  templateUrl: "./reports-page.html"
})
export class ReportsPage implements OnInit {
  private readonly store = inject(ReportsStore)
  private readonly destroyRef = inject(DestroyRef)
  private readonly toast = inject(HotToastService)
  private readonly download = inject(ReportCsvDownload)
  /** Inherited from the `/admin` shell: this page never installs its own scope. */
  private readonly i18n = inject(LocaleScope)
  /** The single subscription owners: every read and every explicit action flows through them. */
  private readonly typesReads = new Subject<boolean | null>()
  private readonly historyReads = new Subject<ReadRequest | null>()
  private readonly generations = new Subject<GenerateReportParams>()
  private readonly downloads = new Subject<GenerateReportParams>()
  private revision = 0
  private recoveryUsed = false

  /** The draft request: editing it never dispatches a generation. */
  readonly type = signal("")
  readonly from = signal("")
  readonly to = signal("")
  /** A refused period is a state, so its copy is resolved in the template's locale. */
  readonly periodInvalid = signal(false)

  private readonly requested = signal<NormalizedPagination>(initialPage)
  readonly catalog = computed(() => this.store.selectTypes())
  readonly typesLoading = computed(() => this.catalog().loading)
  readonly typesRefreshing = computed(() => this.catalog().refreshing)
  readonly typesError = computed(() => {
    const code = this.catalog().error?.code
    return code ? this.t(errorMessageKeys[code]) : ""
  })
  readonly typesVerified = computed(() => this.catalog().result !== undefined)
  readonly typeOptions = computed<readonly { value: string; label: string }[]>(() => {
    const loaded = this.catalog().result ?? []
    const chosen = this.type()
    const options = loaded.map(item => ({ value: item.type, label: item.title }))
    // A chosen type the refreshed catalog no longer offers stays visible and unselectable
    // for dispatch, instead of silently becoming another type.
    return chosen && !loaded.some(item => item.type === chosen)
      ? [...options, { value: chosen, label: this.t("fields.typeUnavailable", { type: chosen }) }]
      : options
  })
  readonly typeSelects = computed<readonly CatalogFilterSelect[]>(() => [
    {
      id: "report-type",
      label: this.t("fields.type"),
      allLabel: this.t("fields.typePlaceholder"),
      value: this.type(),
      options: this.typeOptions()
    }
  ])
  readonly periodDates = computed<readonly CatalogFilterDate[]>(() => [
    { id: "report-from", label: this.t("dates.from"), value: this.from() },
    { id: "report-to", label: this.t("dates.to"), value: this.to() }
  ])
  /** The captured request the screen currently describes, or `undefined` without a type. */
  readonly request = computed<GenerateReportParams | undefined>(() =>
    normalizeGenerateReportParams({
      type: this.type(),
      ...(this.from().trim() ? { from: this.from() } : {}),
      ...(this.to().trim() ? { to: this.to() } : {})
    })
  )
  readonly requestKey = computed(() => {
    const request = this.request()
    return request ? reportRequestKey(request) : ""
  })
  private readonly reportEntry = computed(() => this.store.selectReport())
  /** A generated report is shown only while its own type and period are the drafted ones. */
  readonly report = computed<ReportTable | undefined>(() => {
    const entry = this.reportEntry()
    return entry.params && reportRequestKey(entry.params) === this.requestKey()
      ? entry.result
      : undefined
  })
  readonly generating = computed(() => this.store.generating())
  readonly downloading = computed(() => this.store.downloading())
  /** Stored as keys so a confirmed language change re-renders the failure and its note. */
  private readonly downloadErrorKey = signal<ReportsMessageKey | null>(null)
  private readonly downloadNoteKey = signal<ReportsMessageKey | null>(null)
  readonly downloadError = computed(() => {
    const key = this.downloadErrorKey()
    return key ? this.t(key) : ""
  })
  readonly downloadNote = computed(() => {
    const key = this.downloadNoteKey()
    return key ? this.t(key) : ""
  })
  readonly generatingHere = computed(() => {
    const entry = this.reportEntry()
    return (
      this.generating() &&
      entry.params !== undefined &&
      reportRequestKey(entry.params) === this.requestKey()
    )
  })
  readonly generationError = computed(() => {
    const entry = this.reportEntry()
    if (!entry.error || !entry.params) return ""
    return reportRequestKey(entry.params) === this.requestKey()
      ? this.t(errorMessageKeys[entry.error.code])
      : ""
  })
  /** A type must be a verified catalog choice; an unknown type is never sent. */
  readonly typeVerified = computed(() => {
    const chosen = this.type()
    return !!chosen && (this.catalog().result ?? []).some(item => item.type === chosen)
  })
  readonly canGenerate = computed(
    () =>
      this.typeVerified() &&
      !this.periodInvalid() &&
      !this.generating() &&
      this.request() !== undefined
  )
  /**
   * A download needs a report this screen already verified for the drafted request, and it is
   * unavailable while a generation or another download is in flight.
   */
  readonly canDownload = computed(
    () => this.report() !== undefined && !this.generating() && !this.downloading()
  )
  readonly history = computed(() => this.store.selectHistory())
  readonly historyRows = computed(() => this.history().result?.items ?? [])
  readonly historyError = computed(() => {
    const code = this.history().error?.code
    return code ? this.t(errorMessageKeys[code]) : ""
  })
  readonly historyEmpty = computed(
    () => this.history().result !== undefined && this.historyRows().length === 0
  )
  /** Effective server metadata, never a locally assumed page size or offset. */
  readonly effectiveQuery = computed<NormalizedPagination>(() => {
    const page = this.history().result
    return page ? { offset: page.offset, limit: page.limit } : this.requested()
  })
  readonly currentPage = computed(
    () => this.effectiveQuery().offset / this.effectiveQuery().limit + 1
  )
  readonly pageCount = computed(() =>
    Math.max(1, Math.ceil((this.history().result?.total ?? 0) / this.effectiveQuery().limit))
  )
  readonly rangeStart = computed(() =>
    this.historyRows().length ? this.history().result!.offset + 1 : 0
  )
  readonly rangeEnd = computed(() =>
    this.historyRows().length ? this.history().result!.offset + this.historyRows().length : 0
  )
  readonly historyTotal = computed(() => this.history().result?.total)
  readonly busy = computed(() => this.typesLoading() || this.history().loading || this.generating())

  /** Copy of this page in the locale the admin shell applies; server values never go through it. */
  t(key: ReportsMessageKey, params?: { readonly [name: string]: string | number }): string {
    return reportsMessage(this.i18n.language(), key, params)
  }

  constructor() {
    this.historyReads
      .pipe(
        switchMap(request => {
          if (!request) return EMPTY
          const revision = this.revision
          return this.store.observeHistory(request.query, request.force).pipe(
            takeUntilDestroyed(this.destroyRef),
            tap(result => {
              if (!this.current(revision)) return
              result.either(
                page => this.recover(page, revision),
                () => undefined
              )
            }),
            catchError(() => EMPTY)
          )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
    this.typesReads
      .pipe(
        switchMap(force => (force === null ? EMPTY : this.store.observeTypes(force))),
        catchError(() => EMPTY),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
    this.generations
      .pipe(
        mergeMap(request =>
          this.store.generate(request).pipe(
            take(1),
            map(result => ({ request, result }))
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ result }) => {
        if (this.destroyRef.destroyed) return
        result.either(
          table => {
            // Confirmed generation only: one generic toast and exactly one history read.
            this.toast.success(this.t("toast.generated", { title: table.title }))
            this.historyReads.next({ query: this.effectiveQuery(), force: true })
          },
          // A failed generation invalidates nothing and reads nothing: the error stays
          // visible so the user decides whether to ask for a new generation.
          () => undefined
        )
      })
    this.downloads
      .pipe(
        mergeMap(request =>
          this.store.downloadCsv(request).pipe(
            take(1),
            map(result => ({ request, result }))
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ request, result }) => {
        if (this.destroyRef.destroyed) return
        result.either(
          file => {
            // Confirmed download: the backend registered the report, so the history is read once.
            this.historyReads.next({ query: this.effectiveQuery(), force: true })
            this.startDownload(file, request)
          },
          // Unknown outcome on purpose: the server may have registered it anyway. Nothing is
          // read and nothing is retried; the user decides whether to ask again.
          error => {
            this.downloadErrorKey.set(downloadMessageKey(error.code))
            this.downloadNoteKey.set(downloadUnknownKey)
          }
        )
      })
  }

  ngOnInit(): void {
    // One read of each on entry, in this order and never a generation (S5).
    this.typesReads.next(false)
    this.load(initialPage)
  }

  selectType(value: string): void {
    if (this.destroyRef.destroyed) return
    // Editing the draft never dispatches: it only decides which report is being described.
    this.type.set(value)
  }

  setPeriodDate(change: { id: string; value: string }): void {
    if (this.destroyRef.destroyed) return
    if (change.id === "report-from") this.from.set(change.value)
    else if (change.id === "report-to") this.to.set(change.value)
    else return
    const period = normalizeReportPeriod({
      ...(this.from().trim() ? { from: this.from() } : {}),
      ...(this.to().trim() ? { to: this.to() } : {})
    })
    this.periodInvalid.set(!period)
  }

  /** The only path to a generation request in this screen. */
  generate(): void {
    if (this.destroyRef.destroyed || !this.canGenerate()) return
    const request = this.request()
    if (!request) return
    this.downloadErrorKey.set(null)
    this.downloadNoteKey.set(null)
    this.generations.next(request)
  }

  /**
   * The only path to a CSV download in this screen. It needs the report this screen already
   * shows, so entering the page, editing the draft or retrying a read never downloads, and the
   * root store refuses a duplicate while one is in flight.
   */
  downloadCsv(): void {
    if (this.destroyRef.destroyed || !this.canDownload()) return
    const request = this.request()
    if (!request) return
    this.downloadErrorKey.set(null)
    this.downloadNoteKey.set(null)
    this.downloads.next(request)
  }

  retryTypes(): void {
    if (this.destroyRef.destroyed) return
    this.typesReads.next(true)
  }

  retryHistory(): void {
    if (this.destroyRef.destroyed) return
    this.recoveryUsed = false
    this.load(this.requested(), true)
  }

  setPage(page: number): void {
    if (
      this.destroyRef.destroyed ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > this.pageCount() ||
      page === this.currentPage() ||
      this.history().loading
    )
      return
    this.recoveryUsed = false
    // Page navigation keeps the effective server page size and never drops it to a default.
    this.load({
      offset: (page - 1) * this.effectiveQuery().limit,
      limit: this.effectiveQuery().limit
    })
  }

  /** Literal rendering of a supplied cell: `—` marks an explicit null, never a zero. */
  cellText(cell: unknown): string {
    return reportCellText(cell)
  }

  generatedText(value: Date): string {
    return value.toISOString()
  }

  /**
   * One bounded out-of-range recovery per user action: an empty page past the end is
   * corrected once with the effective server size, never looped nor rewritten as the answer.
   */
  private recover(page: PaginationResponse<GeneratedReportSummary>, revision: number): void {
    if (this.recoveryUsed || page.items.length || page.total <= 0 || page.offset < page.total)
      return
    this.recoveryUsed = true
    const offset = Math.floor((page.total - 1) / page.limit) * page.limit
    queueMicrotask(() => {
      if (!this.current(revision)) return
      this.load({ offset, limit: page.limit }, true)
    })
  }

  private current(revision: number): boolean {
    return !this.destroyRef.destroyed && revision === this.revision
  }

  /** Browser half of the confirmed download: bytes to a file, then feedback for that outcome. */
  private startDownload(file: ReportCsvFile, request: GenerateReportParams): void {
    this.download.download(file, request).either(
      () => {
        this.toast.success(this.t("toast.downloadStarted"))
      },
      error => {
        this.downloadErrorKey.set(downloadMessageKey(error.code))
        // The registration did happen: say so instead of implying an unknown outcome.
        this.downloadNoteKey.set(downloadRegisteredKey)
      }
    )
  }

  private load(query: ReportHistoryQuery, force = false): void {
    if (this.destroyRef.destroyed) return
    const normalized = normalizeReportHistoryQuery(query)
    if (!normalized) return
    this.revision++
    this.requested.set(normalized)
    this.historyReads.next({ query: normalized, force })
  }
}
