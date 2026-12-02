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
import { lucideRefreshCw } from "@ng-icons/lucide"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmCardImports } from "@spartan-ng/helm/card"
import { HlmEmptyImports } from "@spartan-ng/helm/empty"
import { map, mergeMap, Subject, take } from "rxjs"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { QuickbooksCustomerRow } from "../../../application/ports/quickbooks-customers.port"
import {
  ListQuickbooksCustomersUseCase,
  SynchronizeQuickbooksCustomerUseCase
} from "../../../application/use-cases/quickbooks-synchronization.use-cases"
import { SynchronizationSummary } from "../../../domain/models/quickbooks.models"
import {
  QuickbooksPanelsMessageKey,
  quickbooksCustomerSyncErrorKey,
  quickbooksPanelsMessage
} from "../../i18n/quickbooks-panels.messages"

/**
 * T3 customer synchronization (S3 «sincronizar clientes»). The panel lists the synthetic
 * customers of the feature's own document with the synchronization record each one holds and
 * dispatches one explicit action per record: nothing synchronizes on entry, retries by itself
 * or replays a pending write. The row state and its metadata are always the supplied projection,
 * never an inferred status or a fabricated backend field. The app-owned copy comes from this
 * feature's own es/en catalog, inherited from the `LocaleScope` of the `/admin` shell, and the
 * failure is stored as a key so a confirmed language change re-renders it.
 */
@Component({
  selector: "app-quickbooks-customers",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmBadgeImports, HlmButtonImports, HlmCardImports, HlmEmptyImports, NgIcon],
  providers: [provideIcons({ lucideRefreshCw })],
  templateUrl: "./quickbooks-customers.html"
})
export class QuickbooksCustomersPanel implements OnInit {
  private readonly listCustomers = inject(ListQuickbooksCustomersUseCase)
  private readonly synchronizeCustomer = inject(SynchronizeQuickbooksCustomerUseCase)
  private readonly destroyRef = inject(DestroyRef)
  /** Copy of this panel in the locale `/admin` applies; inherited from the shell's scope. */
  private readonly i18n = inject(LocaleScope)
  /** The only subscription owner: every synchronization flows through this stream. */
  private readonly actions = new Subject<QuickbooksCustomerRow>()

  readonly rows = signal<readonly QuickbooksCustomerRow[]>([])
  readonly pendingId = signal<number | null>(null)
  readonly confirmed = signal<{ id: number; summary: SynchronizationSummary } | null>(null)
  private readonly failureKey = signal<{
    id: number
    key: QuickbooksPanelsMessageKey
  } | null>(null)

  /** One synchronization at a time, so a duplicate activation can never dispatch. */
  readonly busy = computed(() => this.pendingId() !== null)

  constructor() {
    this.actions
      .pipe(
        mergeMap(row =>
          this.synchronizeCustomer.execute({ customerId: row.id }).pipe(
            take(1),
            map(result => ({ row, result }))
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ row, result }) => {
        if (this.destroyRef.destroyed) return
        this.pendingId.set(null)
        result.either(
          summary => {
            // The source owns the stored record, so the list is read again instead of patched.
            this.rows.set(this.listCustomers.execute())
            this.confirmed.set({ id: row.id, summary })
            this.failureKey.set(null)
          },
          error => {
            this.confirmed.set(null)
            this.failureKey.set({ id: row.id, key: quickbooksCustomerSyncErrorKey(error.code) })
          }
        )
      })
  }

  ngOnInit(): void {
    this.rows.set(this.listCustomers.execute())
  }

  /**
   * Reads the directory again after another section confirmed a change to the shared document, so
   * this list never keeps a state the source no longer holds. A pending synchronization is left
   * alone because its own confirmation already re-reads. This is a read, never a write.
   */
  reload(): void {
    if (this.destroyRef.destroyed || this.busy()) return
    this.rows.set(this.listCustomers.execute())
  }

  /** Copy of this panel in the active locale; the template reads it, so a change re-renders. */
  t(key: QuickbooksPanelsMessageKey, params?: MessageParams): string {
    return quickbooksPanelsMessage(this.i18n.language(), key, params)
  }

  /** Explicit user action; a pending synchronization or a destroyed view dispatches nothing. */
  synchronize(row: QuickbooksCustomerRow): void {
    if (this.destroyRef.destroyed || this.busy()) return
    this.confirmed.set(null)
    this.failureKey.set(null)
    this.pendingId.set(row.id)
    this.actions.next(row)
  }

  stateLabel(row: QuickbooksCustomerRow): string {
    const status = row.synchronization?.status
    if (!status) return this.t("customers.stateNotSynchronized")
    if (status === "SINCRONIZADO") return this.t("customers.stateSynchronized")
    if (status === "ERROR") return this.t("customers.stateError")
    // Any other supplied state is printed as it arrives instead of being guessed.
    return status
  }

  stateVariant(row: QuickbooksCustomerRow): "secondary" | "destructive" | "outline" {
    const status = row.synchronization?.status
    if (status === "SINCRONIZADO") return "secondary"
    if (status === "ERROR") return "destructive"
    return "outline"
  }

  isPending(row: QuickbooksCustomerRow): boolean {
    return this.pendingId() === row.id
  }

  confirmation(row: QuickbooksCustomerRow): SynchronizationSummary | null {
    const confirmed = this.confirmed()
    return confirmed?.id === row.id ? confirmed.summary : null
  }

  failureFor(row: QuickbooksCustomerRow): string {
    const failure = this.failureKey()
    return failure?.id === row.id ? this.t(failure.key) : ""
  }
}
