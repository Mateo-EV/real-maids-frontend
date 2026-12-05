import { isPlatformBrowser } from "@angular/common"
import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  PLATFORM_ID,
  signal,
  viewChild
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { form, FormField, FormRoot, submit, validate } from "@angular/forms/signals"
import { ActivatedRoute, Router, RouterLink } from "@angular/router"
import { HotToastService } from "@ngxpert/hot-toast"
import {
  catchError,
  distinctUntilChanged,
  EMPTY,
  firstValueFrom,
  map,
  merge,
  of,
  Subject,
  switchMap,
  take,
  takeUntil,
  tap,
  timer
} from "rxjs"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmFieldImports } from "@spartan-ng/helm/field"
import { HlmSelectImports } from "@spartan-ng/helm/select"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import { FieldStaffQuery } from "@/app/features/field-operations/domain/params/field-operations.params"
import { FieldStaffStore } from "@/app/features/field-operations/presentation/state/field-staff.store"
import {
  CatalogCombobox,
  CatalogComboboxOption
} from "@/app/shared/components/catalog-combobox/catalog-combobox"
import { CatalogFrame } from "@/app/shared/components/catalog-frame/catalog-frame"
import { Result } from "@/app/shared/utils/result"
import { GetAssignmentsAvailabilityUseCase } from "../../../application/use-cases/get-assignments-availability.use-case"
import { OperationsError } from "../../../domain/errors/operations.error"
import { AssignmentsAvailability } from "../../../domain/models/operations-read.models"
import { ServiceOrderDetail } from "../../../domain/models/operations-read.models"
import { AgendaBoard } from "../../components/agenda-board/agenda-board"
import { orderPositiveId } from "../../components/service-order-write-dialog-context"
import { AgendaWindow, civilWeekday } from "../../navigation/agenda-layout"
import {
  serviceOrderPageContext,
  serviceOrderPagingParams,
  serviceOrderRouteId
} from "../../navigation/service-order-page-context"
import {
  OperationsOrderDialogsMessageKey,
  OperationsOrderWriteErrorCopy,
  operationsOrderDialogsMessage,
  operationsOrderWriteErrorCopy
} from "../../i18n/operations-order-dialogs.messages"
import { AGENDA_WEEKDAY_KEYS, operationsAgendaMessage } from "../../i18n/operations-agenda.messages"
import { AgendaStore } from "../../state/agenda.store"
import { ServiceOrdersStore } from "../../state/service-orders.store"

/** One draft member: the supplied identity plus the role this draft would send. */
interface DraftMember {
  staffId: number
  name: string
  role: string
  previousRole: string
}

/** Picker selection captured from a verified page, re-verified on add. */
interface StaffChoice {
  readonly query: FieldStaffQuery
  readonly staffId: number
  readonly name: string
}

interface ProbeState {
  readonly key: string
  readonly loading: boolean
  readonly failed: boolean
  /** The answer named another civil day than the scheduled one: never treated as valid. */
  readonly mismatch: boolean
  readonly result?: AssignmentsAvailability
}

/** `PersonalResponse.disponibilidad.dia` literal values, Monday-first like `civilWeekday`. */
const staffWeekdays = [
  "LUNES",
  "MARTES",
  "MIERCOLES",
  "JUEVES",
  "VIERNES",
  "SABADO",
  "DOMINGO"
] as const
const staffPageSize = 20
const searchDebounceMs = 250

@Component({
  selector: "app-service-order-team-page",
  providers: [AgendaStore],
  imports: [
    RouterLink,
    FormField,
    FormRoot,
    AgendaBoard,
    CatalogCombobox,
    CatalogFrame,
    HlmAlertImports,
    HlmButtonImports,
    HlmFieldImports,
    HlmSelectImports,
    HlmSpinnerImports
  ],
  templateUrl: "./service-order-team-page.html"
})
export class ServiceOrderTeamPage {
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly destroyRef = inject(DestroyRef)
  private readonly orders = inject(ServiceOrdersStore)
  private readonly staff = inject(FieldStaffStore)
  private readonly availability = inject(GetAssignmentsAvailabilityUseCase)
  readonly agenda = inject(AgendaStore)
  private readonly i18n = inject(LocaleScope)
  private readonly toast = inject(HotToastService, { optional: true })

  private readonly ownerChanged = new Subject<void>()
  private readonly restarts = new Subject<void>()
  private readonly reads = new Subject<{ query: FieldStaffQuery; force: boolean; delay: number }>()
  private readonly hoursReads = new Subject<{ staffId: number; force: boolean }>()
  private readonly agendaReads = new Subject<{ staffId: number; date: string; force: boolean }>()
  private readonly probes = new Subject<boolean>()
  private seeded = false
  private readonly scope = createSessionReadScope(() => this.stopOwner(true))

  readonly id = signal<number | null>(null)
  readonly ownerActive = signal(false)
  readonly ownerRevision = signal(0)
  readonly choice = signal<StaffChoice | null>(null)
  readonly focusedStaffId = signal<number | null>(null)
  readonly probe = signal<ProbeState | undefined>(undefined)
  /**
   * The visible failure of the save point: a heading that names the detected reason plus its body.
   * One signal instead of a bare key, because S1/S7 requires the reason to be readable, not only
   * the sentence the previous generic title accompanied.
   */
  readonly notice = signal<OperationsOrderWriteErrorCopy | null>(null)
  private readonly noticeRef = viewChild<ElementRef<HTMLElement>>("orderTeamNotice")
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID))
  private readonly revealPending = signal(false)
  readonly pageParams = signal(this.route.snapshot.queryParamMap)
  readonly staffQuery = signal<FieldStaffQuery>({
    offset: 0,
    limit: staffPageSize,
    isActive: true
  })
  readonly model = signal({ confirmed: false, assignments: [] as DraftMember[] })

  /** Copy of this page in the locale `/admin` applies, placeholders resolved at render time. */
  t(key: OperationsOrderDialogsMessageKey, params?: MessageParams): string {
    return operationsOrderDialogsMessage(this.i18n.language(), key, params)
  }

  readonly views = computed(() => [{ id: this.id(), revision: this.ownerRevision() }])
  readonly detail = computed(() => {
    const id = this.id()
    return id === null || !this.ownerActive() ? undefined : this.orders.selectOrder(id)
  })
  readonly selected = computed(() => {
    const result = this.detail()?.result
    return result?.order.id === this.id() ? result : undefined
  })
  readonly order = computed(() => this.selected()?.order)
  readonly error = computed(() => this.detail()?.error)
  /** S6: the availability window is the order's own current schedule, never a free range. */
  readonly scheduleDate = computed(() => {
    const order = this.order()
    return order ? (order.schedule?.date ?? null) : null
  })
  readonly isChange = computed(() => (this.order()?.assignedStaff.length ?? 0) > 0)
  readonly pending = computed(() => this.profile().submitting() || this.orders.writing())
  readonly backContext = computed(() =>
    serviceOrderPagingParams(serviceOrderPageContext(this.pageParams()))
  )

  readonly profile = form(this.model, path => {
    validate(path.assignments, ({ value }) => {
      const items = value()
      return items.length <= 20 &&
        new Set(items.map(item => item.staffId)).size === items.length &&
        items.every(
          item =>
            orderPositiveId(item.staffId) && (item.role === "RESPONSABLE" || item.role === "APOYO")
        ) &&
        (!items.length || items.filter(item => item.role === "RESPONSABLE").length === 1)
        ? undefined
        : { kind: "team" }
    })
    validate(path.confirmed, ({ value }) => (value() ? undefined : { kind: "confirmation" }))
  })

  // ── Staff picker: one active query key, in-panel search and paging (S1, L10) ──────────────
  readonly staffEntry = computed(() => this.staff.selectStaff(this.staffQuery()))
  readonly staffOptions = computed<readonly CatalogComboboxOption[]>(() => {
    const page = this.staffEntry()
    return (page.result?.items ?? [])
      .filter(person => person.isActive)
      .map(person => ({ value: String(person.id), label: `${person.name} · ${person.document}` }))
  })
  readonly staffPage = computed(() => {
    const query = this.staffQuery(),
      total = this.staffEntry().result?.total ?? 0
    return Math.floor((query.offset ?? 0) / (query.limit ?? staffPageSize)) + 1
  })
  readonly staffPageCount = computed(() => {
    const limit = this.staffQuery().limit ?? staffPageSize,
      total = this.staffEntry().result?.total ?? 0
    return Math.max(1, Math.ceil(total / limit))
  })
  readonly staffChoiceLabel = computed(() => this.choice()?.name ?? "")

  // ── Candidate calendar: verified hours plus the services of the scheduled day (S3) ────────
  readonly focusedMember = computed(() => {
    const id = this.focusedStaffId()
    return id === null ? undefined : this.model().assignments.find(item => item.staffId === id)
  })
  readonly hoursEntry = computed(() => {
    const id = this.focusedStaffId()
    return id === null ? undefined : this.staff.selectStaffById(id)
  })
  readonly hoursSlots = computed(() => this.hoursEntry()?.result?.availability ?? [])
  readonly weeklyHours = computed(() =>
    staffWeekdays.map((_weekday, index) => ({
      key: AGENDA_WEEKDAY_KEYS[index],
      slots: this.hoursSlots().filter(slot => slot.weekday === staffWeekdays[index])
    }))
  )
  /** Weekday label of the supplied slot list, resolved in the applied locale. */
  weekdayText(key: (typeof AGENDA_WEEKDAY_KEYS)[number]): string {
    return operationsAgendaMessage(this.i18n.language(), key)
  }
  /** Only the scheduled civil day's slots reach the board, as literal clock texts. */
  readonly calendarWindows = computed<readonly AgendaWindow[]>(() => {
    const date = this.scheduleDate()
    if (!date) return []
    const weekday = staffWeekdays[civilWeekday(date)]
    return this.hoursSlots()
      .filter(slot => slot.weekday === weekday)
      .map(slot => ({ date, startTime: slot.startTime, endTime: slot.endTime }))
  })
  readonly agendaEntries = computed(() => this.agenda.result() ?? [])
  readonly calendarBusy = computed(() => this.agenda.loading() || this.agenda.refreshing())
  readonly calendarFailed = computed(() => !!this.agenda.error())

  // ── Absence gate: only the documented blocking flag, never a reason (S4, L13) ────────────
  /** Identity of the probe this page needs: order, scheduled civil day and the draft set. */
  readonly probeKey = computed(() => {
    const id = this.id(),
      date = this.scheduleDate(),
      staffIds = this.model().assignments.map(item => item.staffId)
    if (id === null || !date || !staffIds.length) return undefined
    return `${id}|${date}|${[...staffIds].sort((left, right) => left - right).join(",")}`
  })
  readonly verifiedProbe = computed(() => {
    const probe = this.probe(),
      key = this.probeKey()
    return probe && key !== undefined && probe.key === key && !probe.loading && !probe.failed
      ? probe
      : undefined
  })
  readonly blockedMembers = computed(() => {
    const verified = this.verifiedProbe()
    if (!verified?.result) return []
    const blocked = new Set(
      verified.result.candidates
        .filter(candidate => candidate.blockedByApprovedAbsence)
        .map(candidate => candidate.staffId)
    )
    return this.model().assignments.filter(item => blocked.has(item.staffId))
  })
  readonly focusedBlocked = computed(() => {
    const id = this.focusedStaffId(),
      verified = this.verifiedProbe()
    if (id === null || !verified?.result) return false
    return verified.result.candidates.some(
      candidate => candidate.staffId === id && candidate.blockedByApprovedAbsence
    )
  })

  /** Difference against the supplied original team, stated only at the action moment (S2). */
  readonly diff = computed(() => {
    const original = this.order()?.assignedStaff ?? [],
      draft = this.model().assignments
    const originalIds = new Set(original.map(item => item.staffId)),
      draftIds = new Set(draft.map(item => item.staffId))
    return {
      added: draft.filter(item => !originalIds.has(item.staffId)).map(item => item.name),
      removed: original.filter(item => !draftIds.has(item.staffId)).map(item => item.name),
      roleChanged: draft
        .filter(item => {
          const previous = original.find(entry => entry.staffId === item.staffId)
          return previous !== undefined && previous.role !== item.role
        })
        .map(item => item.name)
    }
  })
  readonly hasDiff = computed(() => {
    const diff = this.diff()
    return !!diff.added.length || !!diff.removed.length || !!diff.roleChanged.length
  })
  readonly staffFailed = computed(() => !!this.staffEntry().error)
  readonly staffLoading = computed(() => this.staffEntry().loading || this.staffEntry().refreshing)
  readonly hoursFailed = computed(() => !!this.hoursEntry()?.error)
  readonly hoursLoading = computed(
    () => !!this.hoursEntry()?.loading || !!this.hoursEntry()?.refreshing
  )

  constructor() {
    // S1/S7 — a refused save must be perceivable where it happened: the notice is focused (it is a
    // non-interactive `tabindex="-1"` region, so nothing is removed from the tab order) and brought
    // into view. The effect waits for the region to exist, so the alert is set before its markup and
    // the draft, the confirmation and the keyboard path survive untouched.
    effect(() => {
      const element = this.noticeRef()?.nativeElement
      if (!element || !this.revealPending()) return
      this.revealPending.set(false)
      if (this.destroyRef.destroyed || !this.browser) return
      element.focus({ preventScroll: true })
      if (typeof element.scrollIntoView === "function") element.scrollIntoView({ block: "nearest" })
    })
    this.destroyRef.onDestroy(() => {
      this.stopOwner(false)
      this.ownerChanged.complete()
      this.restarts.complete()
    })
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.pageParams.set(params))
    // One staff query at a time: a new search supersedes the previous read instead of filling
    // the pinned registry that keeps the visible page alive.
    this.reads
      .pipe(
        switchMap(request => {
          if (!this.current()) return EMPTY
          return (request.delay ? timer(request.delay) : of(0)).pipe(
            switchMap(() => {
              if (!this.current()) return EMPTY
              this.staffQuery.set(request.query)
              return this.staff
                .observeStaff(request.query, request.force)
                .pipe(takeUntil(this.scope.cancelled$))
            })
          )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
    this.hoursReads
      .pipe(
        switchMap(request => {
          if (!this.current() || !orderPositiveId(request.staffId)) return EMPTY
          return this.staff.readStaffById(request.staffId, request.force).pipe(
            catchError(() => EMPTY),
            takeUntil(this.scope.cancelled$)
          )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
    this.agendaReads
      .pipe(
        switchMap(request => {
          if (!this.current()) return EMPTY
          return this.agenda
            .loadAgenda({
              from: request.date,
              until: request.date,
              staffId: request.staffId
            })
            .pipe(takeUntil(this.scope.cancelled$))
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
    this.probes
      .pipe(
        switchMap(force => {
          if (!this.current()) return EMPTY
          const id = this.id(),
            date = this.scheduleDate(),
            key = this.probeKey(),
            staffIds = this.model().assignments.map(item => item.staffId)
          if (id === null || !date || !key || !staffIds.length) {
            this.probe.set(undefined)
            return EMPTY
          }
          const existing = this.probe()
          // No spurious query: the exact key already verified is not read again.
          if (!force && existing?.key === key && !existing.failed && !existing.loading) return EMPTY
          this.probe.set({ key, loading: true, failed: false, mismatch: false })
          return this.availability.execute(id, { staffIds }).pipe(
            take(1),
            catchError(() =>
              of(
                Result.failure<OperationsError>(
                  new OperationsError("UNKNOWN", "No se pudo verificar la ausencia del equipo.")
                )
              )
            ),
            tap(result => {
              if (!this.current() || this.probe()?.key !== key) return
              if (!result.success) {
                this.probe.set({ key, loading: false, failed: true, mismatch: false })
                return
              }
              // The answer must name this order and its own civil day; a mismatched answer is
              // never a verified clearance.
              if (result.data.orderId !== id || result.data.date !== date) {
                this.probe.set({ key, loading: false, failed: false, mismatch: true })
                return
              }
              this.probe.set({
                key,
                loading: false,
                failed: false,
                mismatch: false,
                result: result.data
              })
            })
          )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
    merge(
      this.route.paramMap.pipe(
        map(params => serviceOrderRouteId(params)),
        distinctUntilChanged()
      ),
      this.restarts.pipe(map(() => this.id()))
    )
      .pipe(
        switchMap(id => {
          // switchMap releases the previous observation before replacement data can be selected.
          this.stopOwner(false)
          this.id.set(id)
          if (id === null || !this.scope.check()) return EMPTY
          this.ownerActive.set(true)
          this.reads.next({ query: this.staffQuery(), force: false, delay: 0 })
          const revision = this.ownerRevision()
          return this.orders.observeOrder(id, false).pipe(
            tap(result => {
              if (!this.current(id, revision)) return
              if (result.success) this.onOrder(result.data)
            }),
            catchError(() => EMPTY),
            takeUntil(this.ownerChanged),
            takeUntil(this.scope.cancelled$)
          )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
  }

  /** Seeds the draft from the supplied team once per owner, keeping unrecognized roles blank. */
  private onOrder(detail: ServiceOrderDetail): void {
    const orderId = detail.order.id,
      date = detail.order.schedule?.date
    if (!this.seeded) {
      this.seeded = true
      const assignments = detail.order.assignedStaff.map(item => ({
        staffId: item.staffId,
        name: item.name,
        role:
          item.role === "RESPONSABLE" || item.role === "responsable"
            ? "RESPONSABLE"
            : item.role === "APOYO" || item.role === "apoyo"
              ? "APOYO"
              : "",
        previousRole: item.role
      }))
      this.model.update(value => ({ ...value, assignments }))
      this.probes.next(false)
      return
    }
    // A refreshed schedule moves the window: the previous answer no longer describes it.
    const staffIds = this.model().assignments.map(item => item.staffId)
    const key = `${orderId}|${date}|${[...staffIds].sort((left, right) => left - right).join(",")}`
    if (date && staffIds.length && this.probe()?.key !== key) this.probes.next(false)
    if (date && this.focusedStaffId() !== null)
      this.agendaReads.next({ staffId: this.focusedStaffId()!, date, force: false })
  }

  // ── Picker actions ───────────────────────────────────────────────────────────────────────
  searchStaff(value: string): void {
    if (!this.current()) return
    this.reads.next({
      query: {
        offset: 0,
        limit: this.staffQuery().limit ?? staffPageSize,
        isActive: true,
        search: value.trim() || undefined
      },
      force: false,
      delay: searchDebounceMs
    })
  }
  reloadStaff(): void {
    if (!this.current()) return
    this.reads.next({ query: this.staffQuery(), force: true, delay: 0 })
  }
  changeStaffPage(page: number): void {
    if (!this.current() || !Number.isSafeInteger(page) || page < 1) return
    this.reads.next({
      query: {
        ...this.staffQuery(),
        offset: (page - 1) * (this.staffQuery().limit ?? staffPageSize)
      },
      force: false,
      delay: 0
    })
  }
  selectStaff(value: string): void {
    if (!this.current() || this.pending()) return
    const person = this.staffOptions().find(option => option.value === value)
    const staffId = Number(value)
    if (!person || !orderPositiveId(staffId)) return
    this.choice.set({
      query: { ...this.staffQuery() },
      staffId,
      name: person.label.split(" · ")[0]
    })
  }
  add(): void {
    const choice = this.choice(),
      query = this.staffQuery()
    if (!choice || !this.current() || this.pending()) return
    // The chosen identity must still be on the verified page it was chosen from.
    const entry = this.staff.selectStaff(choice.query)
    const person = entry.result?.items.find(item => item.id === choice.staffId && item.isActive)
    if (
      !person ||
      entry.error ||
      entry.loading ||
      query.offset !== choice.query.offset ||
      query.limit !== choice.query.limit ||
      (query.search ?? "") !== (choice.query.search ?? "")
    )
      return
    if (this.model().assignments.length >= 20) return
    if (this.model().assignments.some(item => item.staffId === choice.staffId)) return
    this.model.update(value => ({
      ...value,
      confirmed: false,
      assignments: [
        ...value.assignments,
        { staffId: choice.staffId, name: person.name, role: "", previousRole: "" }
      ]
    }))
    this.choice.set(null)
    this.probes.next(false)
  }
  remove(staffId: number): void {
    if (!this.current() || this.pending()) return
    this.model.update(value => ({
      ...value,
      confirmed: false,
      assignments: value.assignments.filter(item => item.staffId !== staffId)
    }))
    if (this.focusedStaffId() === staffId) this.focusedStaffId.set(null)
    this.notice.set(null)
    this.probes.next(false)
  }
  /** Explicit focus: the only moment the calendar and the recorded hours are read. */
  focus(staffId: number): void {
    if (!this.current() || this.pending()) return
    const date = this.scheduleDate()
    if (!date || !this.model().assignments.some(item => item.staffId === staffId)) return
    this.focusedStaffId.set(staffId)
    this.hoursReads.next({ staffId, force: false })
    this.agendaReads.next({ staffId, date, force: false })
  }
  retryAgenda(): void {
    const staffId = this.focusedStaffId(),
      date = this.scheduleDate()
    if (staffId === null || !date || !this.current()) return
    this.agendaReads.next({ staffId, date, force: true })
  }
  retryHours(): void {
    const staffId = this.focusedStaffId()
    if (staffId === null || !this.current()) return
    this.hoursReads.next({ staffId, force: true })
  }
  retryProbe(): void {
    if (this.current()) this.probes.next(true)
  }
  /** One explicit role choice from the composed Helm select; nothing is inferred. */
  setRole(staffId: number, role: unknown): void {
    if (!this.current() || this.pending()) return
    if (role !== "RESPONSABLE" && role !== "APOYO") return
    this.model.update(value => ({
      ...value,
      confirmed: false,
      assignments: value.assignments.map(item =>
        item.staffId === staffId ? { ...item, role } : item
      )
    }))
  }
  unconfirm(): void {
    this.model.update(value => ({ ...value, confirmed: false }))
  }
  validationCopy(kind: string): string {
    return kind === "confirmation"
      ? this.t("assign.validationConfirm")
      : this.t("team.validationTeam")
  }

  /** S6/S7: one write, gated by the verified absence flags of this schedule and this team. */
  save(): void {
    if (!this.current() || this.pending()) return
    this.notice.set(null)
    void submit(this.profile, async () => {
      const selected = this.selected(),
        schedule = selected?.order.schedule
      if (!selected || !schedule || !this.current() || this.orders.writing()) return
      if (!this.model().confirmed) return
      const draft = this.model().assignments
      if (draft.length) {
        const verified = this.verifiedProbe(),
          key = this.probeKey()
        if (!verified?.result || key === undefined || verified.mismatch) {
          this.showFailure(
            this.probe()?.mismatch
              ? {
                  title: "assign.absenceStaleTitle",
                  body: "assign.absenceStale"
                }
              : { title: "assign.probeRequiredTitle", body: "assign.probeRequired" }
          )
          return
        }
        if (verified.result.date !== schedule.date) {
          this.showFailure({ title: "assign.absenceStaleTitle", body: "assign.absenceStale" })
          return
        }
        if (this.blockedMembers().length) {
          this.showFailure({ title: "assign.blockedSaveTitle", body: "assign.blockedSave" })
          return
        }
      }
      try {
        const result = await firstValueFrom(
          this.orders
            .replaceAssignments(
              selected.order.id,
              {
                assignments: draft.map(item => ({ staffId: item.staffId, role: item.role }))
              },
              selected.order.customerId
            )
            .pipe(
              takeUntil(this.ownerChanged),
              takeUntil(this.scope.cancelled$),
              takeUntilDestroyed(this.destroyRef)
            ),
          { defaultValue: undefined }
        )
        if (!result || !this.current()) return
        if (!result.success) {
          // A documented agenda marker keeps its own reason; an unmarked refusal keeps an
          // explicit "server rejected" heading with the actionable fallback, and only an
          // unconfirmed outcome keeps the uncertain sentence.
          this.showFailure(
            operationsOrderWriteErrorCopy(result.error.code, result.error.agendaRefusal)
          )
          return
        }
        this.toast?.success(this.t(this.isChange() ? "assign.toastChange" : "assign.toastFirst"))
        if (!this.current()) return
        // No optimistic state: confirmed success alone navigates back to the refreshed detail.
        const context = this.backContext()
        await this.router.navigate(["/admin/operations/orders", selected.order.id], {
          queryParams: { page: context.page, size: context.size }
        })
      } catch {
        if (this.current()) this.showFailure(operationsOrderWriteErrorCopy("UNKNOWN"))
      }
    })
  }

  /**
   * One visible failure, revealed where the save happened: the reason becomes a heading, the body
   * keeps the actionable sentence, and neither the draft nor the confirmation is touched.
   */
  private showFailure(copy: OperationsOrderWriteErrorCopy): void {
    this.notice.set(copy)
    this.revealPending.set(true)
  }

  /** Leaving is the page's cancel: nothing is sent and the detail is shown as it was read. */
  cancel(): void {
    if (this.destroyRef.destroyed || this.pending()) return
    const id = this.id()
    if (id === null) return
    const context = this.backContext()
    void this.router.navigate(["/admin/operations/orders", id], {
      queryParams: { page: context.page, size: context.size }
    })
  }

  private current(id: number | null = this.id(), revision?: number): boolean {
    return (
      !this.destroyRef.destroyed &&
      id !== null &&
      id === this.id() &&
      (revision === undefined || revision === this.ownerRevision()) &&
      this.ownerActive() &&
      this.scope.check()
    )
  }

  /** Releases everything this owner owns; a replaced session asks for a restart once settled. */
  private stopOwner(restart = false): void {
    this.ownerActive.set(false)
    this.ownerRevision.update(revision => revision + 1)
    this.ownerChanged.next()
    this.seeded = false
    this.choice.set(null)
    this.focusedStaffId.set(null)
    this.probe.set(undefined)
    this.notice.set(null)
    this.revealPending.set(false)
    this.model.set({ confirmed: false, assignments: [] })
    this.staffQuery.set({ offset: 0, limit: staffPageSize, isActive: true })
    // A replaced session owns nothing: the new session re-reads only what this page needs.
    if (restart && !this.destroyRef.destroyed)
      queueMicrotask(() => {
        if (!this.destroyRef.destroyed) this.restarts.next()
      })
  }
}
