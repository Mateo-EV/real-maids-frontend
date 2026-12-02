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
import { lucideFileText, lucideReceipt, lucideRefreshCw } from "@ng-icons/lucide"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmCardImports } from "@spartan-ng/helm/card"
import { HlmEmptyImports } from "@spartan-ng/helm/empty"
import { HlmSeparatorImports } from "@spartan-ng/helm/separator"
import { map, mergeMap, Observable, of, Subject, take } from "rxjs"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { Result } from "@/app/shared/utils/result"
import { QuickbooksOrderRow } from "../../../application/ports/quickbooks-orders.port"
import {
  GetQuickbooksOrderInvoiceUseCase,
  InvoiceQuickbooksOrderUseCase,
  ListQuickbooksOrdersUseCase,
  RefreshQuickbooksOrderPaymentUseCase
} from "../../../application/use-cases/quickbooks-orders.use-cases"
import { QuickbooksError } from "../../../domain/errors/quickbooks.error"
import { QuickbooksInvoice } from "../../../domain/models/quickbooks.models"
import {
  QuickbooksOrderIntent,
  QuickbooksPanelsMessageKey,
  quickbooksOrderErrorKey,
  quickbooksPanelsMessage
} from "../../i18n/quickbooks-panels.messages"

type OrderAction = QuickbooksOrderIntent

/** One explicit intent per activation: invoice an order, read its invoice or consult its payments. */
type OrderIntent = { kind: OrderAction; orderId: number }

/** What one intent settles: the issuance (only for `invoice`) and the invoice read. */
interface SettledIntent {
  intent: OrderIntent
  issued: Result<QuickbooksInvoice, QuickbooksError> | null
  invoice: Result<QuickbooksInvoice, QuickbooksError> | null
}

/**
 * T4 order invoicing and T5 payment consultation (S3 «facturar órdenes» / «consultar pagos»).
 * The panel lists the synthetic orders of the feature's own document, invoices one eligible order
 * through the confirmed domain operation and shows the invoice from the confirmed read projection.
 * Every amount, calendar date, status, payment reference and customer reference is printed exactly
 * as supplied: the browser copies no figure and computes no subtotal, tax, total, balance or
 * payment sum. The payment action is an explicit consultation of the stored state — never a
 * charge, a collection or a payment — and it is labelled as what it is. Nothing invoices, reads,
 * refreshes or retries by itself, and an order that already holds an invoice offers only the read
 * of that invoice, so the document can never store a duplicate. The app-owned copy lives in this
 * feature's own es/en catalog, inherited from the `LocaleScope` of the `/admin` shell: the failures
 * are stored as keys and resolved when rendered, so a confirmed language change follows them.
 */
@Component({
  selector: "app-quickbooks-orders",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HlmBadgeImports,
    HlmButtonImports,
    HlmCardImports,
    HlmEmptyImports,
    HlmSeparatorImports,
    NgIcon
  ],
  providers: [provideIcons({ lucideFileText, lucideReceipt, lucideRefreshCw })],
  templateUrl: "./quickbooks-orders.html"
})
export class QuickbooksOrdersPanel implements OnInit {
  private readonly listOrders = inject(ListQuickbooksOrdersUseCase)
  private readonly invoiceOrder = inject(InvoiceQuickbooksOrderUseCase)
  private readonly getOrderInvoice = inject(GetQuickbooksOrderInvoiceUseCase)
  private readonly requestPaymentRefresh = inject(RefreshQuickbooksOrderPaymentUseCase)
  private readonly destroyRef = inject(DestroyRef)
  /** Copy of this panel in the locale `/admin` applies; inherited from the shell's scope. */
  private readonly i18n = inject(LocaleScope)
  /** The only subscription owner: every issuance, invoice read and payment consultation flows
   * through it, so at most one operation is in flight. */
  private readonly intents = new Subject<OrderIntent>()

  readonly rows = signal<readonly QuickbooksOrderRow[]>([])
  readonly confirmed = signal<number | null>(null)
  private readonly failureKey = signal<{ id: number; key: QuickbooksPanelsMessageKey } | null>(null)
  readonly invoice = signal<QuickbooksInvoice | null>(null)
  readonly paymentConfirmed = signal(false)
  private readonly paymentFailureKey = signal<QuickbooksPanelsMessageKey | null>(null)
  /** The single in-flight intent; null while nothing is pending. */
  private readonly pendingIntent = signal<OrderIntent | null>(null)

  /** One operation at a time, so a duplicate activation can never dispatch. */
  readonly busy = computed(() => this.pendingIntent() !== null)
  readonly paymentPending = computed(() => this.pendingIntent()?.kind === "payment")
  /** A stored payment failure resolved in the active locale, or empty when there is none. */
  readonly paymentError = computed(() => {
    const key = this.paymentFailureKey()
    return key === null ? "" : this.t(key)
  })
  /** The issuance instant is printed as supplied UTC metadata, never shifted by a local zone. */
  readonly issuedText = computed(() => this.invoice()?.issuedAt.toISOString() ?? "")
  /** The payments the service supplied for the invoice on screen; never a computed sum. */
  readonly paymentRows = computed(() =>
    (this.invoice()?.payments ?? []).map(payment => ({
      id: payment.id,
      amount: payment.amount,
      reference: payment.externalReference ?? this.t("orders.paymentReferenceMissing"),
      paidText: payment.paidAt.toISOString()
    }))
  )

  constructor() {
    this.intents
      .pipe(
        mergeMap((intent): Observable<SettledIntent> => {
          if (intent.kind === "payment") {
            return this.requestPaymentRefresh.execute({ orderId: intent.orderId }).pipe(
              take(1),
              map(invoice => ({ intent, issued: null, invoice }))
            )
          }
          if (intent.kind === "read") {
            return this.getOrderInvoice.execute({ orderId: intent.orderId }).pipe(
              take(1),
              map(invoice => ({ intent, issued: null, invoice }))
            )
          }
          return this.invoiceOrder.execute({ orderId: intent.orderId }).pipe(
            take(1),
            mergeMap(issued =>
              issued.success
                ? this.getOrderInvoice.execute({ orderId: intent.orderId }).pipe(
                    take(1),
                    map(invoice => ({ intent, issued, invoice }))
                  )
                : of({ intent, issued, invoice: null })
            )
          )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(settled => {
        if (this.destroyRef.destroyed) return
        this.pendingIntent.set(null)
        const { intent, issued, invoice } = settled

        if (intent.kind === "payment") {
          if (!invoice) return
          invoice.either(
            stored => {
              // The refreshed projection replaces the previous one; nothing is merged or derived.
              this.invoice.set(stored)
              this.paymentConfirmed.set(true)
              this.paymentFailureKey.set(null)
            },
            // A failed consultation keeps the verified state and leaves an explicit retry.
            error => {
              this.paymentConfirmed.set(false)
              this.paymentFailureKey.set(quickbooksOrderErrorKey("payment", error.code))
            }
          )
          return
        }

        if (issued && !issued.success) {
          this.failureKey.set({
            id: intent.orderId,
            key: quickbooksOrderErrorKey("invoice", issued.error.code)
          })
          return
        }
        if (issued) {
          // The source owns the stored record, so the list is read again instead of patched.
          this.rows.set(this.listOrders.execute())
          this.confirmed.set(intent.orderId)
          this.failureKey.set(null)
        }
        if (!invoice) return

        invoice.either(
          stored => {
            this.invoice.set(stored)
            this.failureKey.set(null)
          },
          // A failed read keeps the invoice that was already verified and offers an explicit retry.
          error =>
            this.failureKey.set({
              id: intent.orderId,
              key: quickbooksOrderErrorKey("read", error.code)
            })
        )
      })
  }

  ngOnInit(): void {
    this.rows.set(this.listOrders.execute())
  }

  /** Copy of this panel in the active locale; the template reads it, so a change re-renders. */
  t(key: QuickbooksPanelsMessageKey, params?: MessageParams): string {
    return quickbooksPanelsMessage(this.i18n.language(), key, params)
  }

  /** Explicit user action on an eligible order; a pending operation or a destroyed view refuses. */
  issueInvoice(row: QuickbooksOrderRow): void {
    this.dispatch({ kind: "invoice", orderId: row.id })
  }

  /** Explicit user action on an order that already holds an invoice in the document. */
  readInvoice(row: QuickbooksOrderRow): void {
    this.dispatch({ kind: "read", orderId: row.id })
  }

  /**
   * Explicit payment consultation of the invoice on screen. It re-reads the payment state the
   * service reports; it never charges, collects, pays or promises a collection.
   */
  refreshPaymentState(): void {
    const stored = this.invoice()
    if (!stored) return
    this.dispatch({ kind: "payment", orderId: stored.orderId })
  }

  isInvoiced(row: QuickbooksOrderRow): boolean {
    return row.invoiceReceiptId !== null
  }

  stateLabel(row: QuickbooksOrderRow): string {
    return this.isInvoiced(row) ? this.t("orders.stateInvoiced") : this.t("orders.stateNotInvoiced")
  }

  stateVariant(row: QuickbooksOrderRow): "secondary" | "outline" {
    return this.isInvoiced(row) ? "secondary" : "outline"
  }

  /** The supplied payment state is printed as it arrives; an unknown value stays neutral. */
  paymentVariant(status: string): "secondary" | "outline" {
    return status === "PENDIENTE" || status.startsWith("PAGADO") ? "secondary" : "outline"
  }

  /** Only an issuance or an invoice read is announced on the record; a payment refresh is not. */
  isPending(row: QuickbooksOrderRow): boolean {
    const pending = this.pendingIntent()
    return pending !== null && pending.kind !== "payment" && pending.orderId === row.id
  }

  confirmation(row: QuickbooksOrderRow): boolean {
    return this.confirmed() === row.id
  }

  failureFor(row: QuickbooksOrderRow): string {
    const failure = this.failureKey()
    return failure?.id === row.id ? this.t(failure.key) : ""
  }

  private dispatch(intent: OrderIntent): void {
    if (this.destroyRef.destroyed || this.busy()) return
    this.confirmed.set(null)
    this.failureKey.set(null)
    this.paymentConfirmed.set(false)
    this.paymentFailureKey.set(null)
    this.pendingIntent.set(intent)
    this.intents.next(intent)
  }
}
