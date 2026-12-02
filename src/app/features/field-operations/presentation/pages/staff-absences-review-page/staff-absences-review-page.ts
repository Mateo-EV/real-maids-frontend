import { Component, computed, DestroyRef, inject, OnInit, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { Dialog, DialogConfig, DEFAULT_DIALOG_CONFIG } from "@angular/cdk/dialog"
import { BrnDialogRef, BrnDialogService } from "@spartan-ng/brain/dialog"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { HotToastService } from "@ngxpert/hot-toast"
import { catchError, EMPTY, of, Subject, switchMap, takeUntil, tap, timer } from "rxjs"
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
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { FieldOperationsError } from "../../../domain/errors/field-operations.error"
import {
  StaffAbsence,
  staffAbsenceStatuses,
  StaffAbsenceDecision,
  StaffAbsenceStatus
} from "../../../domain/models/staff-absence"
import { StaffAbsenceQuery } from "../../../domain/params/field-operations.params"
import {
  StaffAbsenceDecisionContext,
  StaffAbsenceDecisionDialog
} from "../../components/staff-absence-decision-dialog/staff-absence-decision-dialog"
import { StaffAbsencesStore } from "../../state/staff-absences.store"
import { FieldStaffStore } from "../../state/field-staff.store"
import {
  CatalogCombobox,
  CatalogComboboxOption
} from "@/app/shared/components/catalog-combobox/catalog-combobox"
import {
  CatalogFilterDate,
  CatalogFilterSelect,
  CatalogFilters
} from "@/app/shared/components/catalog-filters/catalog-filters"
import { CatalogFrame } from "@/app/shared/components/catalog-frame/catalog-frame"
import { TablePagination } from "@/app/shared/components/table-pagination/table-pagination"
import { BadgeTone } from "@/app/shared/ui/badge-tone.directive"
import { PaginationParams } from "@/app/shared/pagination/pagination.params"
import { PaginationResponse } from "@/app/shared/pagination/pagination.response"
import {
  HrAbsenceReviewMessageKey,
  hrAbsenceReviewActionKey,
  hrAbsenceReviewMessage,
  hrAbsenceReviewStatusKey
} from "../../i18n/hr-absence-review.messages"

type Query = Required<PaginationParams> & StaffAbsenceQuery
type Page = PaginationResponse<StaffAbsence>
/** Blank means "no filter": the adapter only ever receives the four documented filter keys. */
interface FilterValues {
  status: string
  staffId: string
  from: string
  until: string
}
const noFilters: FilterValues = { status: "", staffId: "", from: "", until: "" }
/**
 * One searched employee page. `activo` is never sent: an absence may belong to a record that was
 * deactivated afterwards, so the picker offers both states instead of inventing a narrower catalog.
 */
const staffPage = { offset: 0, limit: 20 } as const
/** The only way to drop a chosen employee; its authored label comes from the flow catalog. */
const anyStaffValue = ""
const searchDebounceMs = 250
/** A real calendar day, because the transport refuses to serialize anything else. */
const calendarDay = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split("-").map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1]
}
/** One picker read: the debounce window, the forced reload flag and the server search text. */
interface PickerRequest {
  readonly search: string
  readonly force: boolean
  readonly delay: number
}
/** The two day-range problems the page refuses to dispatch, kept as keys so they re-render. */
type RangeProblemKey = Extract<HrAbsenceReviewMessageKey, "range.invalid" | "range.reversed">
/** The latched denial, presented as the read's own error so one message explains the screen. */
const forbiddenRead = () => new FieldOperationsError("FORBIDDEN", "Absence read denied")

/**
 * M06/RF07/HU07/P07 (S2–S7, S9–S11) — `/admin/staff/absences`, the HR queue.
 *
 * HR reads the same documented listing as the employee but with the `estado`/`idPersonal`/`desde`/
 * `hasta` filters, and resolves what the supplied state allows: approve or reject a pending request,
 * and withdraw an approved one. The frontend never encodes that table as an authority — the backend
 * validates every
 * move, including the "resolve the conflicting services first" rule that blocks an approval (S5) and
 * the overlap/duplicate rejection of a request (S11).
 *
 * The mandatory reason is visible here because HR is one of the two authorized readers (S7, S9); it
 * is printed as plain text and never serialized into the URL, a log or a toast. Conflicts and
 * refusals keep project-owned copy, never the backend's own text.
 *
 * One absence detail is read only when it is explicitly opened, through the root store, so the queue
 * performs no N+1 lookup. Reads reuse the 30000 ms success-only freshness, ref-counted flights,
 * verified same-key data and the session/SSR fencing of that store; this page owns its filters, its
 * page state, its dialog and its cancellation.
 *
 * The filters are the other modules' treatment: one shared `CatalogFilters` row with the closed
 * `estado` select and the two inclusive calendar days, plus the employee picker over a searched
 * page of the staff directory. They are page state, never URL state, so no absence datum reaches the
 * address bar; each accepted change restarts at the first page while the effective size survives.
 * A reversed or malformed day range is explained instead of dispatched, because the transport would
 * classify it as `INVALID_DATA`.
 */
@Component({
  selector: "app-staff-absences-review-page",
  providers: [
    HlmDialogService,
    BrnDialogService,
    Dialog,
    {
      // Route-local: an explicit owner/away/session guard owns dismissal, never the router.
      provide: DEFAULT_DIALOG_CONFIG,
      useFactory: () => ({
        ...new DialogConfig(),
        ...inject(DEFAULT_DIALOG_CONFIG, { optional: true, skipSelf: true }),
        closeOnNavigation: false
      })
    }
  ],
  imports: [
    CatalogCombobox,
    CatalogFilters,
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
    HlmSpinner
  ],
  templateUrl: "./staff-absences-review-page.html"
})
export class StaffAbsencesReviewPage implements OnInit {
  private readonly store = inject(StaffAbsencesStore)
  private readonly staff = inject(FieldStaffStore)
  private readonly destroyRef = inject(DestroyRef)
  private readonly dialogs = inject(HlmDialogService)
  private readonly toast = inject(HotToastService)
  /**
   * The `/admin` scope `AdminShell` installs; this page inherits it and never installs its own. The
   * authored copy is resolved from the flow catalog on every read, so a confirmed language change
   * re-renders the page without remounting it or re-reading anything.
   */
  private readonly i18n = inject(LocaleScope)
  readonly language = this.i18n.language
  private dialog: BrnDialogRef | undefined
  private dialogIdentity: object | undefined
  private readonly ownerChanged = new Subject<void>()
  private readonly queries = new Subject<{ query: Query; force: boolean } | null>()
  private readonly detailRequests = new Subject<{ id: number; force: boolean } | null>()
  private readonly requested = signal<Query>({ offset: 0, limit: 20 })
  /** Only the controls are local; the verified page stays in the root store. */
  private readonly filters = signal<FilterValues>(noFilters)
  /** Captured employee label so a chosen record never disappears from its own filter. */
  private readonly selectedStaff = signal<{ id: number; label: string } | null>(null)
  /** One observed picker key at a time, so typing cannot fill the pinned registry. */
  private readonly staffQuery = signal<{ offset: number; limit: number; search?: string }>(
    staffPage
  )
  private readonly staffReads = new Subject<PickerRequest | null>()
  /** Explains a day range the page refuses to dispatch; the draft stays in the controls. */
  private readonly rangeProblemKey = signal<RangeProblemKey | null>(null)
  readonly detailId = signal<number | null>(null)
  private readonly detailFailed = signal(false)
  private readonly admissionError = signal("")
  /**
   * A denial is authoritative for the queue: once the server answers `FORBIDDEN` the verified rows,
   * their reasons, the totals and an open detail stop rendering until an authorized read succeeds.
   * The detail family keeps its own denial flag for the same reason, one record at a time. Transient
   * failures keep the verified same-key data with a visible stale notice.
   */
  private readonly deniedAccess = signal(false)
  private readonly detailDeniedAccess = signal(false)
  private revision = 0
  private recoveryUsed = false
  private readonly scope = createSessionReadScope(() => {
    this.stopDialog()
    this.revision++
    this.queries.next(null)
    this.detailRequests.next(null)
    this.staffReads.next(null)
    this.detailId.set(null)
    this.detailFailed.set(false)
    this.admissionError.set("")
    this.filters.set(noFilters)
    this.selectedStaff.set(null)
    this.staffQuery.set(staffPage)
    this.rangeProblemKey.set(null)
    this.requested.set({ offset: 0, limit: 20 })
    const generation = this.scope.generation()
    queueMicrotask(() => {
      if (!this.current(generation)) return
      this.recoveryUsed = false
      this.staffReads.next({ search: "", force: false, delay: 0 })
      this.load({ offset: 0, limit: 20 })
    })
  })

  readonly statuses = staffAbsenceStatuses
  readonly list = computed(() => this.store.selectAbsences(this.requested()))
  readonly result = computed(() => (this.denied() ? undefined : this.list().result))
  readonly rows = computed(() => this.result()?.items ?? [])
  // Returned metadata drives the controls without changing the observed key or fetching again.
  readonly query = computed<Query>(() => {
    const page = this.result()
    return page ? { ...this.requested(), offset: page.offset, limit: page.limit } : this.requested()
  })
  readonly staffEntry = computed(() => this.staff.selectStaff(this.staffQuery()))
  private readonly loadedStaff = computed<readonly CatalogComboboxOption[]>(() =>
    (this.staffEntry().result?.items ?? []).map(item => ({
      value: String(item.id),
      label: item.isActive ? item.name : this.t("filters.staffInactive", { name: item.name })
    }))
  )
  /** Verified page options plus the retained identity; the clear entry exists only once set. */
  readonly staffOptions = computed<readonly CatalogComboboxOption[]>(() => {
    const loaded = this.loadedStaff()
    const selected = this.selectedStaff()
    const retained =
      selected && !loaded.some(option => option.value === String(selected.id))
        ? [
            {
              value: String(selected.id),
              label: this.t("filters.staffUnavailable", { name: selected.label })
            }
          ]
        : []
    const anyStaff: CatalogComboboxOption = {
      value: anyStaffValue,
      label: this.t("filters.staffAny")
    }
    return [...(selected ? [anyStaff] : []), ...retained, ...loaded]
  })
  readonly staffLabel = computed(() => {
    const selected = this.selectedStaff()
    if (!selected) return ""
    const value = String(selected.id)
    return this.staffOptions().find(option => option.value === value)?.label ?? selected.label
  })
  readonly staffError = computed(() =>
    this.staffEntry().error ? this.t("filters.staffLoadError") : ""
  )
  readonly filterSelects = computed<readonly CatalogFilterSelect[]>(() => [
    {
      id: "absence-status-filter",
      label: this.t("filters.status"),
      allLabel: this.t("filters.all"),
      value: this.filters().status,
      options: staffAbsenceStatuses.map(status => ({
        value: status,
        label: this.statusLabel(status)
      }))
    }
  ])
  readonly filterDates = computed<readonly CatalogFilterDate[]>(() => [
    { id: "absence-filter-from", label: this.t("filters.from"), value: this.filters().from },
    { id: "absence-filter-until", label: this.t("filters.until"), value: this.filters().until }
  ])
  /** The refused day-range explanation, resolved in the active locale from its own key. */
  readonly rangeError = computed(() => {
    const key = this.rangeProblemKey()
    return key ? this.t(key) : ""
  })
  readonly currentPage = computed(() => Math.floor(this.query().offset / this.query().limit) + 1)
  readonly pageCount = computed(() =>
    Math.max(1, Math.ceil((this.result()?.total ?? 0) / this.query().limit))
  )
  readonly rangeStart = computed(() => (this.rows().length ? this.result()!.offset + 1 : 0))
  readonly rangeEnd = computed(() =>
    this.rows().length ? this.result()!.offset + this.rows().length : 0
  )
  /**
   * The queue latch is the primary fact: once denied, only a successful authorized read clears it, so
   * a later transient failure — or any retained entry of another query — cannot present the denial
   * as staleness and bring protected rows back.
   */
  readonly denied = computed(() => this.deniedAccess() || this.list().error?.code === "FORBIDDEN")
  readonly error = computed(() => (this.denied() ? forbiddenRead() : this.list().error))
  readonly errorMessage = computed(() => {
    switch (this.error()?.code) {
      case "FORBIDDEN":
        return this.t("read.forbidden")
      case "UNAUTHENTICATED":
        return this.t("read.session")
      case "UNCONFIGURED":
        return this.t("read.unconfigured")
      default:
        return this.t("read.listFailed")
    }
  })
  readonly detail = computed(() => {
    const id = this.detailId()
    return id === null ? undefined : this.store.selectAbsence(id)
  })
  /** A denied detail — or a denied queue — never renders the record it was showing. */
  readonly detailDenied = computed(
    () => this.detailDeniedAccess() || this.detail()?.error?.code === "FORBIDDEN"
  )
  readonly detailRecord = computed(() =>
    this.denied() || this.detailDenied() ? undefined : this.detail()?.result
  )
  readonly detailLoading = computed(() => this.detail()?.loading ?? false)
  readonly detailErrorMessage = computed(() => {
    if (this.detailDenied()) return this.t("read.detailDenied")
    const error = this.detail()?.error
    if (!error) return this.detailFailed() ? this.t("read.detailFailed") : ""
    return error.code === "NOT_FOUND" ? this.t("read.detailMissing") : this.t("read.detailFailed")
  })

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.stopDialog()
      this.ownerChanged.complete()
    })
  }

  ngOnInit(): void {
    this.queries
      .pipe(
        switchMap(request => {
          if (!request) return EMPTY
          const { query, force } = request
          const revision = this.revision
          const generation = this.scope.generation()
          return this.store.observeAbsences(query, force).pipe(
            takeUntil(this.scope.cancelled$),
            tap(response => {
              if (!this.current(generation, revision)) return
              if (!response.success) {
                if (response.error.code === "FORBIDDEN") {
                  this.deny()
                  return
                }
                if (!this.store.selectAbsences(query).error)
                  this.admissionError.set(this.t("read.listFailed"))
                return
              }
              this.deniedAccess.set(false)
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
                    ...this.query(),
                    offset: Math.floor((page.total - 1) / page.limit) * page.limit,
                    limit: page.limit
                  },
                  true
                )
              })
            }),
            catchError(() => {
              if (this.current(generation, revision))
                this.admissionError.set(this.t("read.listFailed"))
              return EMPTY
            })
          )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
    this.detailRequests
      .pipe(
        switchMap(request =>
          request === null
            ? EMPTY
            : this.store.observeAbsence(request.id, request.force).pipe(
                tap(response => {
                  if (!this.current(this.scope.generation())) return
                  this.detailFailed.set(false)
                  if (!response.success && response.error.code === "FORBIDDEN") {
                    // The denial owns this record: drop it and any overlay that was showing it.
                    this.detailDeniedAccess.set(true)
                    this.stopDialog()
                    return
                  }
                  if (response.success) this.detailDeniedAccess.set(false)
                }),
                catchError(() => {
                  if (this.current(this.scope.generation())) this.detailFailed.set(true)
                  return EMPTY
                })
              )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
    // One picker query is observed per employee search: a new term supersedes the previous read, so
    // typing cannot exhaust the bounded registry that keeps the current view alive.
    this.staffReads
      .pipe(
        switchMap(request => {
          if (!request) return EMPTY
          const generation = this.scope.generation()
          return (request.delay ? timer(request.delay) : of(0)).pipe(
            switchMap(() => {
              if (!this.current(generation)) return EMPTY
              const query = {
                offset: staffPage.offset,
                limit: staffPage.limit,
                ...(request.search ? { search: request.search } : {})
              }
              this.staffQuery.set(query)
              return this.staff
                .observeStaff(query, request.force)
                .pipe(takeUntil(this.scope.cancelled$))
            })
          )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
    if (this.scope.check()) {
      this.load(this.requested())
      this.staffReads.next({ search: "", force: false, delay: 0 })
    }
  }

  /**
   * An explicit retry re-reads the accepted query — filters included — with the effective size the
   * last verified page reported, so paging never loses the reviewer's filters.
   */
  retry(): void {
    this.recoveryUsed = false
    this.load(this.buildQuery(this.query().offset, this.query().limit), true)
  }

  /** The closed status set of the wire; the unfiltered entry is the only blank value. */
  setSelect(id: string, value: string): void {
    if (this.destroyRef.destroyed || !this.scope.check()) return
    if (id !== "absence-status-filter") return
    const next = value === "all" ? "" : value
    if (next !== "" && !staffAbsenceStatuses.includes(next as StaffAbsenceStatus)) return
    if (next === this.filters().status) return
    this.changeFilters({ status: next })
  }

  /** Native `YYYY-MM-DD` calendar days, never a clock, a timezone or a browser-derived "today". */
  setDate(id: string, value: string): void {
    if (this.destroyRef.destroyed || !this.scope.check()) return
    if (id !== "absence-filter-from" && id !== "absence-filter-until") return
    const field = id === "absence-filter-from" ? "from" : "until"
    if (value === this.filters()[field]) return
    this.changeFilters({ [field]: value })
  }

  /**
   * Only a verified option value reaches the query, the captured label is a real server name, and
   * the cleared entry is the only way to drop an already-chosen employee.
   */
  setStaff(value: string): void {
    if (this.destroyRef.destroyed || !this.scope.check()) return
    if (value === this.filters().staffId) return
    if (!value) {
      this.selectedStaff.set(null)
      return this.changeFilters({ staffId: "" })
    }
    const staffId = Number(value)
    if (!Number.isSafeInteger(staffId) || staffId <= 0 || staffId > 2147483647) return
    const loaded = this.loadedStaff().find(option => option.value === value)
    const retained = this.selectedStaff()
    const label =
      loaded?.label ?? (retained && String(retained.id) === value ? retained.label : undefined)
    if (label === undefined) return
    this.selectedStaff.set({ id: staffId, label })
    this.changeFilters({ staffId: value })
  }

  /** Debounced server search: it never applies, clears or re-reads the queue filter. */
  searchStaff(value: string): void {
    this.queueStaffRead({ search: value.trim(), force: false, delay: searchDebounceMs })
  }

  /** One forced read of the query the picker currently observes, nothing else. */
  reloadStaff(): void {
    this.queueStaffRead({ search: this.staffQuery().search ?? "", force: true, delay: 0 })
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
    this.load(this.buildQuery((page - 1) * this.query().limit, this.query().limit))
  }

  /** S5/S6: the moves the supplied state allows; the backend still validates every one of them. */
  decisions(absence: StaffAbsence): readonly StaffAbsenceDecision[] {
    switch (absence.status) {
      case "PENDIENTE":
        return ["APROBADA", "RECHAZADA"]
      case "APROBADA":
        return ["RETIRADA"]
      default:
        return []
    }
  }

  /** The authored copy of one resolved value; the state code is never translated. */
  t(key: HrAbsenceReviewMessageKey, params?: Record<string, string | number>): string {
    return hrAbsenceReviewMessage(this.language(), key, params)
  }

  statusLabel(status: StaffAbsenceStatus): string {
    return this.t(hrAbsenceReviewStatusKey(status))
  }

  actionLabel(decision: StaffAbsenceDecision): string {
    return this.t(hrAbsenceReviewActionKey(decision))
  }

  /** One absence detail is read only on an explicit request; closing releases the observation. */
  openDetail(id: number): void {
    if (this.destroyRef.destroyed || !this.scope.check() || this.denied()) return
    this.detailFailed.set(false)
    // A latched detail denial also reads from the server: a retained entry cannot clear it.
    const force = this.detailDeniedAccess()
    this.detailDeniedAccess.set(false)
    this.detailId.set(id)
    this.detailRequests.next({ id, force })
  }

  closeDetail(): void {
    this.detailId.set(null)
    this.detailFailed.set(false)
    this.detailDeniedAccess.set(false)
    this.detailRequests.next(null)
  }

  retryDetail(): void {
    const id = this.detailId()
    if (id === null || this.detail()?.loading || this.detail()?.refreshing) return
    this.detailFailed.set(false)
    this.detailRequests.next({ id, force: true })
  }

  decide(absence: StaffAbsence, target: StaffAbsenceDecision): void {
    if (this.destroyRef.destroyed || !this.scope.check() || this.denied() || this.dialog?.open)
      return
    if (!this.decisions(absence).includes(target)) return
    const generation = this.scope.generation()
    const identity = {}
    this.dialogIdentity = identity
    const current = () =>
      !this.destroyRef.destroyed &&
      this.dialogIdentity === identity &&
      this.current(generation) &&
      !!this.dialog?.open
    const context: StaffAbsenceDecisionContext = {
      absence: {
        id: absence.id,
        staffName: absence.staffName,
        startDate: absence.startDate,
        endDate: absence.endDate,
        days: absence.days,
        status: absence.status
      },
      target,
      actor: "hr",
      locale: this.language,
      owner: this.destroyRef,
      ownerChanged$: this.ownerChanged.asObservable(),
      current,
      onChanged: () => {
        if (!current()) return
        // The toast is emitted by the page, so it re-reads the catalog instead of freezing it.
        this.toast.success(
          this.t(
            target === "APROBADA"
              ? "toast.approved"
              : target === "RECHAZADA"
                ? "toast.rejected"
                : "toast.withdrawn"
          )
        )
        // Confirmed success alone; the store already expired the queue and this detail, and their
        // active observations re-read them exactly once. No duplicate reload is added here.
      }
    }
    this.dialog = this.dialogs.open(StaffAbsenceDecisionDialog, {
      context,
      disableClose: true,
      showCloseButton: false,
      contentClass: "sm:max-w-lg max-h-[90dvh] overflow-y-auto"
    })
  }

  /** Queue denial: nothing protected survives, including an open detail and its overlay. */
  private deny(): void {
    this.deniedAccess.set(true)
    this.admissionError.set("")
    this.closeDetail()
    this.stopDialog()
  }

  private stopDialog(): void {
    const dialog = this.dialog
    this.dialog = undefined
    this.dialogIdentity = undefined
    this.ownerChanged.next()
    if (this.destroyRef.destroyed) dialog?.forceClose()
    else dialog?.close()
  }

  private queueStaffRead(request: PickerRequest): void {
    if (this.destroyRef.destroyed || !this.scope.check()) return
    this.staffReads.next(request)
  }

  /**
   * The filter draft is set first, so a refused range stays visible and correctable in its own
   * controls. Nothing is dispatched until the four values are a query the transport accepts.
   */
  private changeFilters(patch: Partial<FilterValues>): void {
    const filters = { ...this.filters(), ...patch }
    this.filters.set(filters)
    const problem = this.rangeProblem(filters)
    this.rangeProblemKey.set(problem)
    if (problem) return
    this.recoveryUsed = false
    // A filter change restarts at the first page and keeps the effective page size.
    this.load(this.buildQuery(0, this.query().limit, filters))
  }

  private rangeProblem(filters: FilterValues): RangeProblemKey | null {
    if (
      (filters.from !== "" && !calendarDay(filters.from)) ||
      (filters.until !== "" && !calendarDay(filters.until))
    )
      return "range.invalid"
    if (filters.from !== "" && filters.until !== "" && filters.from > filters.until)
      return "range.reversed"
    return null
  }

  /** Only documented, validated keys are ever serialized; blank means "not sent". */
  private buildQuery(offset: number, limit: number, filters = this.filters()): Query {
    const query: Query = { offset, limit }
    if (
      filters.status !== "" &&
      staffAbsenceStatuses.includes(filters.status as StaffAbsenceStatus)
    )
      query.status = filters.status as StaffAbsenceStatus
    const staffId = filters.staffId === "" ? 0 : Number(filters.staffId)
    if (Number.isSafeInteger(staffId) && staffId > 0 && staffId <= 2147483647)
      query.staffId = staffId
    if (filters.from !== "") query.from = filters.from
    if (filters.until !== "") query.until = filters.until
    return query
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
    this.admissionError.set("")
    this.requested.set(query)
    // While the queue denial is latched every read is a real server read, so a cached entry can never
    // stand in for the authorization that has to clear it.
    this.queries.next({ query, force: force || this.deniedAccess() })
  }
}
