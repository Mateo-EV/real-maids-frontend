import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  Signal,
  signal
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { RouterOutlet } from "@angular/router"
import { Observable, finalize, take, takeUntil } from "rxjs"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmCardImports } from "@spartan-ng/helm/card"
import { NgIcon, provideIcons } from "@ng-icons/core"
import {
  lucideClipboardList,
  lucideClock,
  lucideCalendarDays,
  lucideActivity
} from "@ng-icons/lucide"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { OperationsSectionNavigation } from "../../components/operations-section-navigation/operations-section-navigation"
import {
  operationsShellMessage,
  OperationsShellMessageKey
} from "../../i18n/operations-shell.messages"
import { ServiceRequestsStore } from "../../state/service-requests.store"
import { ServiceOrdersStore } from "../../state/service-orders.store"

/** Persistent M04/M05 summary: tab navigation never remounts or re-reads these KPIs (T5/S7). */
interface MetricEntry {
  readonly result?: { readonly total: number }
  readonly loading: boolean
  readonly refreshing: boolean
  readonly error?: unknown
}
interface MetricCard {
  readonly labelKey: OperationsShellMessageKey
  readonly tone: string
  readonly icon: string
  readonly state: Signal<MetricEntry>
  readonly observe: (force: boolean) => Observable<unknown>
}
/** Identity of one card; the reactive state and its read are attached per shell instance. */
type MetricDefinition = Pick<MetricCard, "labelKey" | "tone" | "icon">
const REQUEST_METRIC: MetricDefinition = {
  labelKey: "metrics.requestsPending",
  tone: "navy",
  icon: "lucideClipboardList"
}
const ORDER_METRICS: readonly (MetricDefinition & { readonly status: string })[] = [
  { labelKey: "metrics.ordersToSchedule", tone: "amber", icon: "lucideClock", status: "PENDIENTE" },
  {
    labelKey: "metrics.ordersScheduled",
    tone: "green",
    icon: "lucideCalendarDays",
    status: "PROGRAMADA"
  },
  {
    labelKey: "metrics.ordersInProgress",
    tone: "blue",
    icon: "lucideActivity",
    status: "EN_PROCESO"
  }
]
@Component({
  selector: "app-operations-shell",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, OperationsSectionNavigation, HlmCardImports, HlmButtonImports, NgIcon],
  providers: [
    provideIcons({ lucideClipboardList, lucideClock, lucideCalendarDays, lucideActivity })
  ],
  templateUrl: "./operations-shell.html"
})
export class OperationsShell implements OnInit {
  private readonly requests = inject(ServiceRequestsStore)
  private readonly orders = inject(ServiceOrdersStore)
  private readonly destroyRef = inject(DestroyRef)
  /** Inherited from the `/admin` shell: this shell never installs its own scope. */
  private readonly i18n = inject(LocaleScope)
  private readonly scope = createSessionReadScope(() => undefined)
  private readonly requestQuery = { offset: 0, limit: 1, status: "registrada" }
  /** A card keeps offering its retry while that retry is still in flight. */
  private readonly retrying = signal<ReadonlySet<number>>(new Set<number>())

  readonly cards: readonly (MetricCard & { retrying: Signal<boolean> })[] = [
    {
      ...REQUEST_METRIC,
      state: computed(() => this.requests.selectRequests(this.requestQuery)),
      observe: (force: boolean) => this.requests.observeRequests(this.requestQuery, force)
    },
    ...ORDER_METRICS.map(({ labelKey, tone, icon, status }) => {
      const query = { offset: 0, limit: 1, status }
      return {
        labelKey,
        tone,
        icon,
        state: computed(() => this.orders.selectOrders(query)),
        observe: (force: boolean) => this.orders.observeOrders(query, force)
      }
    })
  ].map((card, index) => ({
    ...card,
    retrying: computed(() => this.retrying().has(index))
  }))

  /** Copy of this frame in the locale the admin shell applies; the totals never go through it. */
  t(key: OperationsShellMessageKey, params?: { readonly label: string }): string {
    return operationsShellMessage(this.i18n.language(), key, params)
  }

  private read(read: (force: boolean) => Observable<unknown>, force = false): void {
    if (this.destroyRef.destroyed || !this.scope.check()) return
    read(force)
      .pipe(takeUntil(this.scope.cancelled$), takeUntilDestroyed(this.destroyRef))
      .subscribe()
  }

  /**
   * One forced read per attempt. `observe` keeps the observation open for further revalidations,
   * so the attempt takes its first settlement: that clears the in-flight flag and releases the
   * extra pinned observer instead of leaving the button disabled forever.
   */
  retry(index: number): void {
    if (this.destroyRef.destroyed || !this.scope.check()) return
    this.retrying.update(current => new Set(current).add(index))
    this.cards[index]
      .observe(true)
      .pipe(
        take(1),
        finalize(() =>
          this.retrying.update(current => {
            const next = new Set(current)
            next.delete(index)
            return next
          })
        ),
        takeUntil(this.scope.cancelled$),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
  }

  ngOnInit(): void {
    this.scope.check()
    // Caller-owned observers share existing root reads and confirmed-write revalidation.
    for (const card of this.cards) this.read(card.observe)
  }
}
