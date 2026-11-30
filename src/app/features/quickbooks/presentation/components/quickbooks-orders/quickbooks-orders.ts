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
import { lucideFileText, lucideReceipt } from "@ng-icons/lucide"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmCardImports } from "@spartan-ng/helm/card"
import { HlmEmptyImports } from "@spartan-ng/helm/empty"
import { HlmSeparatorImports } from "@spartan-ng/helm/separator"
import { map, mergeMap, Observable, of, Subject, take } from "rxjs"
import { Result } from "@/app/shared/utils/result"
import { QuickbooksOrderRow } from "../../../application/ports/quickbooks-orders.port"
import {
  GetQuickbooksOrderInvoiceUseCase,
  InvoiceQuickbooksOrderUseCase,
  ListQuickbooksOrdersUseCase
} from "../../../application/use-cases/quickbooks-orders.use-cases"
import { QuickbooksError, QuickbooksErrorCode } from "../../../domain/errors/quickbooks.error"
import { QuickbooksInvoice } from "../../../domain/models/quickbooks.models"

type OrderAction = "invoice" | "read"

/** One explicit intent per activation: invoice an eligible order or read an existing invoice. */
type OrderIntent = { kind: OrderAction; row: QuickbooksOrderRow }

/** What one intent settles: the issuance (only for `invoice`) and the invoice read. */
interface SettledIntent {
  intent: OrderIntent
  issued: Result<QuickbooksInvoice, QuickbooksError> | null
  invoice: Result<QuickbooksInvoice, QuickbooksError> | null
}

/** One message per closed error code and action; a refusal is visible, never an empty screen. */
const failureMessage = (action: OrderAction, code: QuickbooksErrorCode): string => {
  if (code === "UNAUTHENTICATED") return "Tu sesión no está disponible. Iniciá sesión de nuevo."
  if (code === "FORBIDDEN")
    return action === "invoice"
      ? "No tenés permiso para facturar órdenes en QuickBooks."
      : "No tenés permiso para ver la factura de esta orden."
  if (code === "NETWORK") return "No se pudo contactar al servicio de QuickBooks. Volvé a intentar."
  if (action === "read") return "No se pudo leer la factura de la orden. Volvé a intentar."
  if (code === "INTEGRATION_REJECTED")
    return "QuickBooks rechazó la facturación de esta orden. Volvé a intentar."
  if (code === "VALIDATION") return "La solicitud de facturación no es válida."
  if (code === "NOT_FOUND") return "La orden ya no está disponible para facturar."
  if (code === "UNCONFIGURED")
    return "La facturación no está disponible en este momento. Volvé a intentar."
  return "Ocurrió un error inesperado al facturar la orden."
}

/**
 * T4 order invoicing (S3 «facturar órdenes»). The panel lists the synthetic orders of the
 * feature's own document, invoices one eligible order through the confirmed domain operation and
 * shows the invoice from the confirmed read projection. Every amount, calendar date, status and
 * customer reference is printed exactly as supplied: the browser copies no figure and computes no
 * subtotal, tax, total or balance. Nothing invoices, reads or retries by itself, and an order that
 * already holds an invoice offers only the read of that invoice, so the document can never store a
 * duplicate.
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
  providers: [provideIcons({ lucideFileText, lucideReceipt })],
  templateUrl: "./quickbooks-orders.html"
})
export class QuickbooksOrdersPanel implements OnInit {
  private readonly listOrders = inject(ListQuickbooksOrdersUseCase)
  private readonly invoiceOrder = inject(InvoiceQuickbooksOrderUseCase)
  private readonly getOrderInvoice = inject(GetQuickbooksOrderInvoiceUseCase)
  private readonly destroyRef = inject(DestroyRef)
  /** The only subscription owner: every issuance and every invoice read flows through it. */
  private readonly intents = new Subject<OrderIntent>()

  readonly rows = signal<readonly QuickbooksOrderRow[]>([])
  readonly pendingOrderId = signal<number | null>(null)
  readonly confirmed = signal<number | null>(null)
  readonly failure = signal<{ id: number; message: string } | null>(null)
  readonly invoice = signal<QuickbooksInvoice | null>(null)

  /** One operation at a time, so a duplicate activation can never dispatch. */
  readonly busy = computed(() => this.pendingOrderId() !== null)
  /** The issuance instant is printed as supplied UTC metadata, never shifted by a local zone. */
  readonly issuedText = computed(() => this.invoice()?.issuedAt.toISOString() ?? "")

  constructor() {
    this.intents
      .pipe(
        mergeMap((intent): Observable<SettledIntent> => {
          if (intent.kind === "read") {
            return this.getOrderInvoice.execute({ orderId: intent.row.id }).pipe(
              take(1),
              map(invoice => ({ intent, issued: null, invoice }))
            )
          }
          return this.invoiceOrder.execute({ orderId: intent.row.id }).pipe(
            take(1),
            mergeMap(issued =>
              issued.success
                ? this.getOrderInvoice.execute({ orderId: intent.row.id }).pipe(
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
        this.pendingOrderId.set(null)
        const { intent, issued, invoice } = settled

        if (issued && !issued.success) {
          this.failure.set({
            id: intent.row.id,
            message: failureMessage("invoice", issued.error.code)
          })
          return
        }
        if (issued) {
          // The source owns the stored record, so the list is read again instead of patched.
          this.rows.set(this.listOrders.execute())
          this.confirmed.set(intent.row.id)
          this.failure.set(null)
        }
        if (!invoice) return

        invoice.either(
          stored => {
            this.invoice.set(stored)
            this.failure.set(null)
          },
          // A failed read keeps the invoice that was already verified and offers an explicit retry.
          error =>
            this.failure.set({ id: intent.row.id, message: failureMessage("read", error.code) })
        )
      })
  }

  ngOnInit(): void {
    this.rows.set(this.listOrders.execute())
  }

  /** Explicit user action on an eligible order; a pending operation or a destroyed view refuses. */
  issueInvoice(row: QuickbooksOrderRow): void {
    this.dispatch({ kind: "invoice", row })
  }

  /** Explicit user action on an order that already holds an invoice in the document. */
  readInvoice(row: QuickbooksOrderRow): void {
    this.dispatch({ kind: "read", row })
  }

  isInvoiced(row: QuickbooksOrderRow): boolean {
    return row.invoiceReceiptId !== null
  }

  stateLabel(row: QuickbooksOrderRow): string {
    return this.isInvoiced(row) ? "Facturada" : "Sin facturar"
  }

  stateVariant(row: QuickbooksOrderRow): "secondary" | "outline" {
    return this.isInvoiced(row) ? "secondary" : "outline"
  }

  /** The supplied payment state is printed as it arrives; an unknown value stays neutral. */
  paymentVariant(status: string): "secondary" | "outline" {
    return status === "PENDIENTE" || status.startsWith("PAGADO") ? "secondary" : "outline"
  }

  isPending(row: QuickbooksOrderRow): boolean {
    return this.pendingOrderId() === row.id
  }

  confirmation(row: QuickbooksOrderRow): boolean {
    return this.confirmed() === row.id
  }

  failureFor(row: QuickbooksOrderRow): string {
    const failure = this.failure()
    return failure?.id === row.id ? failure.message : ""
  }

  private dispatch(intent: OrderIntent): void {
    if (this.destroyRef.destroyed || this.busy()) return
    this.confirmed.set(null)
    this.failure.set(null)
    this.pendingOrderId.set(intent.row.id)
    this.intents.next(intent)
  }
}
