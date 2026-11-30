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
import {
  ConnectQuickbooksUseCase,
  DisconnectQuickbooksUseCase,
  GetQuickbooksStatusUseCase
} from "../../../application/use-cases/quickbooks-connection.use-cases"
import { QuickbooksErrorCode } from "../../../domain/errors/quickbooks.error"
import { QuickbooksStatus } from "../../../domain/models/quickbooks.models"
import { QuickbooksCustomersPanel } from "../../components/quickbooks-customers/quickbooks-customers"
import { QuickbooksHistoryPanel } from "../../components/quickbooks-history/quickbooks-history"
import { QuickbooksOrdersPanel } from "../../components/quickbooks-orders/quickbooks-orders"

type ConnectionAction = "connect" | "disconnect"

/** One message per closed error code; a refusal is a visible outcome, never an empty screen. */
const readMessages: Record<QuickbooksErrorCode, string> = {
  UNAUTHENTICATED: "Tu sesión no está disponible. Iniciá sesión de nuevo para ver la conexión.",
  FORBIDDEN: "No tenés permiso para ver la conexión con QuickBooks.",
  NETWORK: "No se pudo contactar al servicio de QuickBooks. Volvé a intentar.",
  UNCONFIGURED: "La conexión con QuickBooks no está disponible en este momento. Volvé a intentar.",
  NOT_FOUND: "El servicio no encontró la conexión de la empresa.",
  VALIDATION: "La consulta del estado de la conexión no es válida.",
  INTEGRATION_REJECTED: "QuickBooks rechazó la consulta del estado de la conexión.",
  INVALID_RESPONSE: "El servicio devolvió una respuesta inesperada para la conexión.",
  UNEXPECTED: "Ocurrió un error inesperado al consultar la conexión."
}

const actionMessage = (action: ConnectionAction, code: QuickbooksErrorCode): string => {
  if (code === "UNAUTHENTICATED") return "Tu sesión no está disponible. Iniciá sesión de nuevo."
  if (code === "FORBIDDEN")
    return action === "connect"
      ? "No tenés permiso para conectar QuickBooks."
      : "No tenés permiso para desconectar QuickBooks."
  if (code === "NETWORK") return "No se pudo contactar al servicio de QuickBooks. Volvé a intentar."
  return action === "connect"
    ? "No se pudo conectar con QuickBooks. Volvé a intentar."
    : "No se pudo desconectar QuickBooks. Volvé a intentar."
}

/**
 * T2 connection card (S1–S3). The screen reads the connection once on entry and every other
 * dispatch is an explicit user action: `Actualizar estado`, `Conectar QuickBooks` and
 * `Desconectar QuickBooks`. Nothing is retried, redirected or re-read automatically, no
 * authorization destination is rendered, and a failed read keeps the verified state instead of
 * pretending the connection is gone. An active connection also renders the T3 customer
 * synchronization section, the T4/T5 order section and the T6 history section; a disconnected
 * document offers none of them. A retry confirmed in the history changes the record the customer
 * section projects, so that section is read again instead of keeping a state the source dropped.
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
  /** The single subscription owners: every read and every action flows through them. */
  private readonly reads = new Subject<void>()
  private readonly actions = new Subject<ConnectionAction>()

  readonly status = signal<QuickbooksStatus | undefined>(undefined)
  readonly loading = signal(false)
  readonly refreshing = signal(false)
  readonly readError = signal("")
  readonly pending = signal<ConnectionAction | null>(null)
  readonly actionError = signal("")

  readonly verified = computed(() => this.status() !== undefined)
  readonly connected = computed(() => this.status()?.isConnected === true)
  readonly busy = computed(() => this.pending() !== null)
  readonly stateLabel = computed(() => (this.connected() ? "Conectado" : "Desconectado"))
  readonly pendingLabel = computed(() =>
    this.pending() === "connect" ? "Conectando con QuickBooks…" : "Desconectando de QuickBooks…"
  )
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
            this.readError.set("")
          },
          error => {
            // A failed revalidation keeps the verified connection and makes the failure visible.
            this.readError.set(readMessages[error.code])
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
            this.actionError.set("")
          },
          // The previous state stays verified and the action stays available for an explicit retry.
          error => this.actionError.set(actionMessage(action, error.code))
        )
      })
  }

  ngOnInit(): void {
    this.refresh()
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
    this.actionError.set("")
    this.pending.set(action)
    this.actions.next(action)
  }
}
