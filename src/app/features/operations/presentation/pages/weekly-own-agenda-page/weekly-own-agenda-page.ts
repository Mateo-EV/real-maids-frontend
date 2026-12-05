import { isPlatformBrowser } from "@angular/common"
import { Component, computed, DestroyRef, inject, PLATFORM_ID, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { ActivatedRoute, Router } from "@angular/router"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import {
  CatalogFilterDate,
  CatalogFilters
} from "@/app/shared/components/catalog-filters/catalog-filters"
import { CatalogFrame } from "@/app/shared/components/catalog-frame/catalog-frame"
import { AgendaBoard } from "../../components/agenda-board/agenda-board"
import { AgendaText, operationsAgendaMessage } from "../../i18n/operations-agenda.messages"
import { agendaQuery, agendaRange, civilToday } from "../../navigation/agenda-calendar"
import { AgendaQuery } from "../../../domain/params/operations.params"
import { AgendaStore } from "../../state/agenda.store"
import { OwnAgendaRouteConfig, ownAgendaRouteConfig } from "./own-agenda-route"

interface WeeklyModel {
  /** Civil `YYYY-MM-DD` the week is derived from; blank dispatches nothing. */
  date: string
}

/**
 * T3/S3–S5 — the weekly agenda of a private portal.
 *
 * One view, mounted by `/portal/agenda` and `/staff/agenda`, drawing the calendar Operations already
 * uses (`AgendaBoard` over `agendaWeekWindow`) instead of a second one. The reference date is the
 * only control: it moves the Monday→Sunday week that contains it, and the closed week opens on the
 * browser's own civil day (a Sunday closes its own week). Nothing here reads an operational timezone,
 * the server's clock or a business range, and no calendar library is added.
 *
 * The route data decides the read (`own` for the customer's server-resolved window, `operations` for
 * the existing caller-scoped one) and the detail the cards open, so both experiences share this file
 * and neither can open the other's page. The store stays page-provided and finite: one read per
 * dispatched window, verified data retained per window, and session/destruction fencing.
 */
@Component({
  selector: "app-weekly-own-agenda-page",
  providers: [AgendaStore],
  imports: [
    AgendaBoard,
    CatalogFilters,
    CatalogFrame,
    HlmAlertImports,
    HlmButtonImports,
    HlmSpinnerImports
  ],
  templateUrl: "./weekly-own-agenda-page.html"
})
export class WeeklyOwnAgendaPage {
  readonly store = inject(AgendaStore)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly destroyRef = inject(DestroyRef)
  private readonly i18n = inject(LocaleScope)
  /** Authored copy of the active locale; supplied backend values never resolve through it. */
  readonly t: AgendaText = (key, params) =>
    operationsAgendaMessage(this.i18n.language(), key, params)
  /** SSR and prerender never read a clock the browser would render differently. */
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID))
  /** The audience/destination this mount was routed with; `undefined` means "do nothing". */
  private readonly config: OwnAgendaRouteConfig | undefined = ownAgendaRouteConfig(
    this.route.snapshot.data
  )
  readonly model = signal<WeeklyModel>(this.initialModel())
  /**
   * Set by an authoritative denial and cleared only by a successful authorized read of this page.
   * The store keeps verified same-key data for every failure, which is right for a transient error
   * and wrong for a `403`: this private week must not keep showing records the server refused.
   */
  private readonly denied = signal(false)
  /** Verified entries the board may draw; nothing verified survives an authoritative denial. */
  readonly entries = computed(() => (this.denied() ? undefined : this.store.result()))
  private readonly scope = createSessionReadScope(() => {
    // A replaced session owns nothing: the reference date returns to the current week, the previous
    // session's denial is dropped and the window is only re-queried once the new session admits reads.
    this.model.set(this.initialModel())
    this.denied.set(false)
    const generation = this.scope.generation()
    queueMicrotask(() => {
      if (!this.current(generation)) return
      this.dispatch()
    })
  })
  /** A blank reference date derives no window: the control never invents a date of its own. */
  readonly range = computed(() => {
    const { date } = this.model()
    return date ? agendaRange(date, "week") : undefined
  })
  readonly busy = computed(() => this.store.loading() || this.store.refreshing())
  /** Verified and empty: stated in words instead of a silent blank board. */
  readonly verifiedEmpty = computed(() => this.entries()?.length === 0)
  /** A denied read is a permission outcome, never an empty agenda or stale data. */
  readonly forbidden = computed(() => this.store.error()?.code === "FORBIDDEN")
  /** Supplied staff of the customer window is withheld: the board claims no absence. */
  readonly assignedStaffVisible = computed(() => this.config?.read !== "own")
  readonly filterDates = computed<readonly CatalogFilterDate[]>(() => [
    { id: "own-agenda-date", label: this.t("date.label"), value: this.model().date }
  ])
  /**
   * The board only draws the window it was given, so a returned entry dated outside `[from, until]`
   * would vanish silently. ISO `YYYY-MM-DD` compares correctly as text.
   */
  readonly outOfRange = computed(() => {
    const range = this.range()
    const result = this.entries()
    if (!range || !result) return 0
    return result.filter(entry => entry.date < range.from || entry.date > range.until).length
  })
  /** Plain-text report of the returned shifts the board cannot draw; empty when none. */
  readonly outOfRangeNote = computed(() => {
    const count = this.outOfRange()
    if (!count) return ""
    return count === 1 ? this.t("agenda.outOfRangeOne") : this.t("agenda.outOfRangeMany", { count })
  })

  constructor() {
    // SSR stops here: the seeded date is blank, so no window exists to read.
    if (this.scope.check() && this.config) this.dispatch()
  }

  setDate(value: string): void {
    if (this.destroyRef.destroyed) return
    this.model.set({ date: value })
    this.dispatch()
  }

  /** S8: the calendar reports the order the user clicked; the page owns the destination. */
  openOrder(orderId: number): void {
    if (this.destroyRef.destroyed || !this.config || !this.scope.check()) return
    if (!Number.isSafeInteger(orderId) || orderId <= 0) return
    void this.router.navigateByUrl(`${this.config.detail}/${orderId}`)
  }

  retry(): void {
    const config = this.config
    const query = this.store.query()
    if (!config || this.destroyRef.destroyed || !query || this.busy()) return
    this.run(query)
  }

  /** The seeded default: the week of today's civil day in the browser, nothing on the server. */
  private initialModel(): WeeklyModel {
    return { date: this.browser ? civilToday() : "" }
  }

  /** A blank reference date derives no window, so it dispatches nothing. */
  private dispatch(): void {
    const config = this.config
    if (!config || this.destroyRef.destroyed || !this.scope.check()) return
    const query = agendaQuery(this.model().date, "week", "")
    if (!query) return
    this.run(query)
  }

  /**
   * One page-owned read of the window. The outcome is observed here, which is what settles the denial
   * latch synchronously: a transient failure or a cancellation leaves it exactly as it was, and only
   * a successful authorized read can clear it.
   */
  private run(query: AgendaQuery): void {
    const config = this.config
    if (!config) return
    const generation = this.scope.generation()
    this.store
      .loadAgenda(query, config.read)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(result => {
        if (this.destroyRef.destroyed || generation !== this.scope.generation()) return
        if (result.success) this.denied.set(false)
        else if (result.error.code === "FORBIDDEN") this.denied.set(true)
      })
  }

  private current(generation: number): boolean {
    return (
      !this.destroyRef.destroyed && this.scope.check() && generation === this.scope.generation()
    )
  }
}
