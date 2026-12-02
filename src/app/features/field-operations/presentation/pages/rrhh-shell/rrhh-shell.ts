import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  forwardRef,
  inject,
  OnInit,
  Signal,
  signal
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { RouterOutlet } from "@angular/router"
import { finalize, Observable, Subscription, take, takeUntil } from "rxjs"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmCardImports } from "@spartan-ng/helm/card"
import { NgIcon, provideIcons } from "@ng-icons/core"
import {
  lucideCalendarCheck,
  lucideCalendarClock,
  lucideUserCheck,
  lucideUsers
} from "@ng-icons/lucide"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { HrShellMessageKey, hrShellMessage } from "../../i18n/hr-shell.messages"
import { StaffAbsencesStore } from "../../state/staff-absences.store"
import { FieldStaffStore } from "../../state/field-staff.store"
import { RrhhSectionNavigation } from "./rrhh-section-navigation"
import { RRHH_METRICS_REFRESH, RrhhMetricsRefresh } from "./rrhh-metrics-refresh"

/** What a card renders: the root entry of its own key, never a local copy of the value. */
interface MetricView {
  readonly result: { readonly total: number } | undefined
  readonly loading: boolean
  readonly refreshing: boolean
  readonly error: unknown
}
interface MetricCard {
  readonly key: string
  readonly family: "staff" | "absence"
  readonly labelKey: HrShellMessageKey
  readonly tone: "navy" | "green" | "amber" | "blue"
  readonly icon: string
  readonly state: Signal<MetricView>
  readonly observe: (force: boolean) => Observable<unknown>
}
/**
 * The two staff counts keep their documented one-row keys (`isActive` absent/`true`); the two
 * absence counts are the same public listing filtered by the exact closed status. Each is read as
 * the `total` of its own `GET` with `tamanio=1`: no sum, no slice and no derivation from a page.
 */
const staffTotalsQuery = { offset: 0, limit: 1 } as const
const activeStaffTotalsQuery = { offset: 0, limit: 1, isActive: true } as const
const pendingAbsencesQuery = { offset: 0, limit: 1, status: "PENDIENTE" } as const
const approvedAbsencesQuery = { offset: 0, limit: 1, status: "APROBADA" } as const

/**
 * Persistent RRHH frame (T1/S1–S2 and T3/S3): the section tabs and the module totals are siblings of
 * the outlet, so moving between Personal and Ausencias never re-creates the frame and never
 * re-reads a count. The four cards are mounted observations of their own root keys — that is what
 * pins them in the bounded registries — while a per-card retry stays a finite forced read. The
 * absence totals reuse `StaffAbsencesStore` as documented: a `403` drops the verified payload, so a
 * denied card publishes no count; confirmed decisions expire the observed keys and they re-read
 * once through the existing invalidation, never through an extra refresh here.
 *
 * T8/S1: the frame's own copy (section label, card labels and the four card states) comes from
 * `hr-shell.messages` through the `LocaleScope` the `/admin` shell installs. Only the text travels
 * through the catalog: the four queries, their keys, the totals and their metadata are untouched,
 * and a confirmed language change re-renders the copy without a remount or another read.
 */
@Component({
  selector: "app-rrhh-shell",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RrhhSectionNavigation, HlmCardImports, HlmButtonImports, NgIcon],
  providers: [
    provideIcons({ lucideUsers, lucideUserCheck, lucideCalendarClock, lucideCalendarCheck }),
    // The routed consumers reach the moved totals only through this frame.
    { provide: RRHH_METRICS_REFRESH, useExisting: forwardRef(() => RrhhShell) }
  ],
  templateUrl: "./rrhh-shell.html",
  styleUrl: "./rrhh-shell.css"
})
export class RrhhShell implements OnInit, RrhhMetricsRefresh {
  private readonly staff = inject(FieldStaffStore)
  private readonly absences = inject(StaffAbsencesStore)
  private readonly i18n = inject(LocaleScope)
  private readonly destroyRef = inject(DestroyRef)
  /** The four mounted observations; replaced on session changes, never stacked. */
  private view: Subscription | undefined
  /** A card keeps offering its retry while that attempt is still in flight. */
  private readonly retrying = signal<ReadonlySet<number>>(new Set<number>())
  private readonly scope = createSessionReadScope(() => {
    this.view?.unsubscribe()
    this.view = undefined
    const generation = this.scope.generation()
    // Session notifications run inside a transition. Observe again only after it settles.
    queueMicrotask(() => {
      if (this.destroyRef.destroyed || generation !== this.scope.generation()) return
      this.mount()
    })
  })

  private readonly metrics: readonly MetricCard[] = [
    {
      key: "total",
      family: "staff",
      labelKey: "metrics.staff",
      tone: "navy",
      icon: "lucideUsers",
      state: computed(() => this.staff.selectStaff(staffTotalsQuery)),
      observe: (force: boolean) => this.staff.observeStaff(staffTotalsQuery, force)
    },
    {
      key: "active",
      family: "staff",
      labelKey: "metrics.activeStaff",
      tone: "green",
      icon: "lucideUserCheck",
      state: computed(() => this.staff.selectStaff(activeStaffTotalsQuery)),
      observe: (force: boolean) => this.staff.observeStaff(activeStaffTotalsQuery, force)
    },
    {
      key: "pending",
      family: "absence",
      labelKey: "metrics.pendingAbsences",
      tone: "amber",
      icon: "lucideCalendarClock",
      state: computed(() => this.absences.selectAbsences(pendingAbsencesQuery)),
      observe: (force: boolean) => this.absences.observeAbsences(pendingAbsencesQuery, force)
    },
    {
      key: "approved",
      family: "absence",
      labelKey: "metrics.approvedAbsences",
      tone: "blue",
      icon: "lucideCalendarCheck",
      state: computed(() => this.absences.selectAbsences(approvedAbsencesQuery)),
      observe: (force: boolean) => this.absences.observeAbsences(approvedAbsencesQuery, force)
    }
  ]
  readonly cards: readonly (MetricCard & { retrying: Signal<boolean> })[] = this.metrics.map(
    (card, index) => ({ ...card, retrying: computed(() => this.retrying().has(index)) })
  )

  ngOnInit(): void {
    if (!this.scope.check()) return
    this.mount()
  }

  /** Reads `language()`, so a confirmed locale change re-renders the frame's own copy. */
  t(key: HrShellMessageKey, params?: { readonly label: string }): string {
    return hrShellMessage(this.i18n.language(), key, params)
  }

  /**
   * One forced re-read per card for the routed consumer that just confirmed a write moving a staff
   * count. Only the two staff keys: the absence totals already revalidate through their own store.
   */
  requestStaffTotalsRefresh(): void {
    if (this.destroyRef.destroyed || !this.scope.check()) return
    for (const card of this.cards) if (card.family === "staff") this.read(card.observe, true)
  }

  /**
   * One finite forced read per attempt. `observe` keeps an observation open for later
   * revalidations, so the attempt takes its first settlement: that releases the extra pinned
   * observer instead of leaving the button disabled forever.
   */
  retry(index: number): void {
    if (this.destroyRef.destroyed || !this.scope.check() || this.retrying().has(index)) return
    this.retrying.update(current => new Set(current).add(index))
    this.cards[index]
      .observe(true)
      .pipe(
        take(1),
        finalize(() => {
          if (this.destroyRef.destroyed) return
          this.retrying.update(current => {
            const next = new Set(current)
            next.delete(index)
            return next
          })
        }),
        takeUntil(this.scope.cancelled$),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
  }

  /** Each mounted card keeps exactly one lifecycle-owned observation of its own root key. */
  private mount(): void {
    this.view?.unsubscribe()
    this.view = undefined
    if (this.destroyRef.destroyed || !this.scope.check()) return
    const view = new Subscription()
    for (const card of this.cards)
      view.add(
        card
          .observe(false)
          .pipe(takeUntil(this.scope.cancelled$), takeUntilDestroyed(this.destroyRef))
          .subscribe()
      )
    this.view = view
  }

  private read(observe: (force: boolean) => Observable<unknown>, force = false): void {
    if (this.destroyRef.destroyed || !this.scope.check()) return
    observe(force)
      .pipe(take(1), takeUntil(this.scope.cancelled$), takeUntilDestroyed(this.destroyRef))
      .subscribe()
  }
}
