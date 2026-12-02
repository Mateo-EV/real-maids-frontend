import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
  viewChild
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { NgIcon, provideIcons } from "@ng-icons/core"
import { lucidePlugZap, lucideRefreshCw, lucideUnplug } from "@ng-icons/lucide"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmCardImports } from "@spartan-ng/helm/card"
import { map, mergeMap, Subject, switchMap, take } from "rxjs"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import {
  ConnectQuickbooksUseCase,
  DisconnectQuickbooksUseCase,
  GetQuickbooksStatusUseCase
} from "../../../application/use-cases/quickbooks-connection.use-cases"
import { QuickbooksStatus } from "../../../domain/models/quickbooks.models"
import {
  QuickbooksConnectionMessageKey,
  quickbooksActionErrorKey,
  quickbooksConnectionMessage,
  quickbooksReadErrorKey
} from "../../i18n/quickbooks-connection.messages"
import { QuickbooksCustomersPanel } from "../../components/quickbooks-customers/quickbooks-customers"
import { QuickbooksHistoryPanel } from "../../components/quickbooks-history/quickbooks-history"
import { QuickbooksOrdersPanel } from "../../components/quickbooks-orders/quickbooks-orders"

type ConnectionAction = "connect" | "disconnect"

/**
 * T2 connection card (S1–S3). The screen reads the connection once on entry and every other
 * dispatch is an explicit user action: `Actualizar estado`, `Conectar QuickBooks` and
 * `Desconectar QuickBooks`. Nothing is retried, redirected or re-read automatically, no
 * authorization destination is rendered, and a failed read keeps the verified state instead of
 * pretending the connection is gone. An active connection also renders the T3 customer
 * synchronization section, the T4/T5 order section and the T6 history section; a disconnected
 * document offers none of them. A retry confirmed in the history changes the record the customer
 * section projects, so that section is read again instead of keeping a state the source dropped.
 *
 * The app-owned copy lives in this feature's own es/en catalog and is inherited from the
 * `LocaleScope` that `AdminShell` installs: the failures are stored as keys and resolved in the
 * template, so a confirmed language change re-renders them instead of freezing the previous locale.
 * Credentials, links, payloads, permissions, status semantics and server effects are untouched.
 */
@Component({
  selector: "app-quickbooks-connection-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HlmBadgeImports,
    HlmButtonImports,
    HlmCardImports,
    NgIcon,
    QuickbooksCustomersPanel,
    QuickbooksHistoryPanel,
    QuickbooksOrdersPanel
  ],
  providers: [provideIcons({ lucidePlugZap, lucideRefreshCw, lucideUnplug })],
  templateUrl: "./quickbooks-connection-page.html"
})
export class QuickbooksConnectionPage implements OnInit {
  private readonly getStatus = inject(GetQuickbooksStatusUseCase)
  private readonly connectQuickbooks = inject(ConnectQuickbooksUseCase)
  private readonly disconnectQuickbooks = inject(DisconnectQuickbooksUseCase)
  private readonly destroyRef = inject(DestroyRef)
  /** Copy of this screen in the locale `/admin` applies; inherited from the shell's scope. */
  private readonly i18n = inject(LocaleScope)
  /** The single subscription owners: every read and every action flows through them. */
  private readonly reads = new Subject<void>()
  private readonly actions = new Subject<ConnectionAction>()

  readonly status = signal<QuickbooksStatus | undefined>(undefined)
  readonly loading = signal(false)
  readonly refreshing = signal(false)
  private readonly readFailure = signal<QuickbooksConnectionMessageKey | null>(null)
  readonly pending = signal<ConnectionAction | null>(null)
  private readonly actionFailure = signal<QuickbooksConnectionMessageKey | null>(null)

  readonly verified = computed(() => this.status() !== undefined)
  readonly connected = computed(() => this.status()?.isConnected === true)
  readonly busy = computed(() => this.pending() !== null)
  readonly stateLabel = computed(() =>
    this.t(this.connected() ? "state.connected" : "state.disconnected")
  )
  readonly pendingLabel = computed(() =>
    this.t(this.pending() === "connect" ? "page.pendingConnect" : "page.pendingDisconnect")
  )
  /** Read and action failures are resolved from their key, so they follow the active locale. */
  readonly readError = computed(() => this.text(this.readFailure()))
  readonly actionError = computed(() => this.text(this.actionFailure()))
  /** Instants are printed as supplied UTC metadata, never shifted by a local zone. */
  readonly lastConnectedText = computed(() => this.status()?.lastConnectedAt?.toISOString() ?? "")
  readonly lastSynchronizedText = computed(
    () => this.status()?.lastSynchronizedAt?.toISOString() ?? ""
  )
  readonly accessExpiresText = computed(() => this.status()?.accessExpiresAt?.toISOString() ?? "")
  private readonly customersPanel = viewChild(QuickbooksCustomersPanel)

  constructor() {
    this.reads
      .pipe(
        switchMap(() => this.getStatus.execute()),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(result => {
        this.loading.set(false)
        this.refreshing.set(false)
        result.either(
          status => {
            this.status.set(status)
            this.readFailure.set(null)
          },
          error => {
            // A failed revalidation keeps the verified connection and makes the failure visible.
            this.readFailure.set(quickbooksReadErrorKey(error.code))
          }
        )
      })

    this.actions
      .pipe(
        mergeMap(action =>
          (action === "connect"
            ? this.connectQuickbooks.execute()
            : this.disconnectQuickbooks.execute()
          ).pipe(
            take(1),
            map(result => ({ action, result }))
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ action, result }) => {
        if (this.destroyRef.destroyed) return
        this.pending.set(null)
        result.either(
          status => {
            this.status.set(status)
            this.actionFailure.set(null)
          },
          // The previous state stays verified and the action stays available for an explicit retry.
          error => this.actionFailure.set(quickbooksActionErrorKey(action, error.code))
        )
      })
  }

  ngOnInit(): void {
    this.refresh()
  }

  /** Copy of this screen in the active locale; the template reads it, so a change re-renders. */
  t(key: QuickbooksConnectionMessageKey, params?: MessageParams): string {
    return quickbooksConnectionMessage(this.i18n.language(), key, params)
  }

  /** A stored failure rendered in the active locale, or the empty string when there is none. */
  private text(failure: QuickbooksConnectionMessageKey | null): string {
    return failure === null ? "" : this.t(failure)
  }

  /** Reads the connection again; only an explicit user action reaches this. */
  refresh(): void {
    if (this.destroyRef.destroyed || this.busy()) return
    this.loading.set(!this.verified())
    this.refreshing.set(this.verified())
    this.reads.next()
  }

  connect(): void {
    this.dispatch("connect")
  }

  /**
   * The history section confirmed a retry of a record the customer section also projects, so that
   * section is read again. It is a read of the shared document, never another write.
   */
  reloadCustomers(): void {
    this.customersPanel()?.reload()
  }

  disconnect(): void {
    this.dispatch("disconnect")
  }

  private dispatch(action: ConnectionAction): void {
    // A duplicate activation never dispatches: the pending action is the only one in flight.
    if (this.destroyRef.destroyed || this.busy()) return
    this.actionFailure.set(null)
    this.pending.set(action)
    this.actions.next(action)
  }
}
