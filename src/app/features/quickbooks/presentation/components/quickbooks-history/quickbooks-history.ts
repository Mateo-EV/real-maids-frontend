import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  output,
  signal
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { NgIcon, provideIcons } from "@ng-icons/core"
import {
  lucideChevronLeft,
  lucideChevronRight,
  lucideRefreshCw,
  lucideRotateCcw
} from "@ng-icons/lucide"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmCardImports } from "@spartan-ng/helm/card"
import { HlmEmptyImports } from "@spartan-ng/helm/empty"
import { map, mergeMap, Subject, switchMap, take } from "rxjs"
import {
  ListQuickbooksEventsUseCase,
  ListQuickbooksSynchronizationsUseCase,
  RetryQuickbooksSynchronizationUseCase
} from "../../../application/use-cases/quickbooks-history.use-cases"
import { QuickbooksErrorCode } from "../../../domain/errors/quickbooks.error"
import {
  IntegrationEventSummary,
  SynchronizationSummary
} from "../../../domain/models/quickbooks.models"

/** Page the two registries ask for; the metadata the document returns is the one adopted. */
const PAGE_SIZE = 2

/** The document's failed state; only a record holding it offers the explicit retry. */
const FAILED_SYNCHRONIZATION = "ERROR"

/** One message per closed error code: a failed page stays visible instead of disappearing. */
const readMessages: Record<QuickbooksErrorCode, string> = {
  UNAUTHENTICATED: "Tu sesión no está disponible. Iniciá sesión de nuevo para ver el historial.",
  FORBIDDEN: "No tenés permiso para ver el historial de QuickBooks.",
  NETWORK: "No se pudo contactar al servicio de QuickBooks. Volvé a intentar.",
  UNCONFIGURED: "El historial no está disponible en este momento. Volvé a intentar.",
  NOT_FOUND: "El servicio no encontró el historial de la integración.",
  VALIDATION: "La consulta del historial no es válida.",
  INTEGRATION_REJECTED: "QuickBooks rechazó la consulta del historial.",
  INVALID_RESPONSE: "El servicio devolvió una respuesta inesperada para el historial.",
  UNEXPECTED: "Ocurrió un error inesperado al consultar el historial."
}

const retryMessages: Record<QuickbooksErrorCode, string> = {
  UNAUTHENTICATED: "Tu sesión no está disponible. Iniciá sesión de nuevo para reintentar.",
  FORBIDDEN: "No tenés permiso para reintentar esta sincronización.",
  NETWORK: "No se pudo contactar al servicio de QuickBooks. Volvé a intentar.",
  UNCONFIGURED: "El reintento no está disponible en este momento. Volvé a intentar.",
  NOT_FOUND: "La sincronización ya no está disponible.",
  VALIDATION: "La solicitud de reintento no es válida.",
  INTEGRATION_REJECTED: "La sincronización ya está resuelta en QuickBooks.",
  INVALID_RESPONSE: "El servicio devolvió una respuesta inesperada para el reintento.",
  UNEXPECTED: "Ocurrió un error inesperado al reintentar la sincronización."
}

const rangeText = (offset: number, count: number, total: number): string =>
  count === 0 ? "" : `Mostrando ${offset + 1}–${offset + count} de ${total}`

/**
 * T6 history (S3 «ver historial con errores y reintento explícito»). Two independent paged
 * registries read the feature's own memory document: the synchronization summaries and the
 * integration events keep distinct contracts and are never merged into one list. Paging and the
 * read retry are reads, so they can never invoice, consult a payment, synchronize or retry.
 * The single write is the explicit retry of one failed synchronization, offered only on a record
 * the document reports as failed; it advances that same record and the page is read again instead
 * of being patched. Nothing pages, retries or writes by itself.
 */
@Component({
  selector: "app-quickbooks-history",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmBadgeImports, HlmButtonImports, HlmCardImports, HlmEmptyImports, NgIcon],
  providers: [
    provideIcons({ lucideChevronLeft, lucideChevronRight, lucideRefreshCw, lucideRotateCcw })
  ],
  templateUrl: "./quickbooks-history.html"
})
export class QuickbooksHistoryPanel implements OnInit {
  private readonly listSynchronizations = inject(ListQuickbooksSynchronizationsUseCase)
  private readonly listEvents = inject(ListQuickbooksEventsUseCase)
  private readonly retrySynchronization = inject(RetryQuickbooksSynchronizationUseCase)
  private readonly destroyRef = inject(DestroyRef)
  /** One stream per registry, so a new page cancels the read it replaces without touching the other. */
  private readonly synchronizationReads = new Subject<{ offset: number; limit: number }>()
  private readonly eventReads = new Subject<{ offset: number; limit: number }>()
  private readonly retries = new Subject<SynchronizationSummary>()

  /** A confirmed retry changes the record the customer section projects, so the page re-reads it. */
  readonly synchronizationRetried = output<void>()

  readonly synchronizations = signal<readonly SynchronizationSummary[] | undefined>(undefined)
  readonly synchronizationsTotal = signal(0)
  readonly synchronizationsOffset = signal(0)
  readonly synchronizationsLimit = signal(PAGE_SIZE)
  readonly synchronizationsLoading = signal(false)
  readonly synchronizationsError = signal("")

  readonly events = signal<readonly IntegrationEventSummary[] | undefined>(undefined)
  readonly eventsTotal = signal(0)
  readonly eventsOffset = signal(0)
  readonly eventsLimit = signal(PAGE_SIZE)
  readonly eventsLoading = signal(false)
  readonly eventsError = signal("")

  /** The single in-flight retry; null while nothing is pending. */
  readonly pendingId = signal<string | null>(null)
  readonly confirmedId = signal<string | null>(null)
  readonly retryFailure = signal<{ id: string; message: string } | null>(null)

  readonly pending = computed(() => this.pendingId() !== null)
  readonly synchronizationsRange = computed(() =>
    rangeText(
      this.synchronizationsOffset(),
      this.synchronizations()?.length ?? 0,
      this.synchronizationsTotal()
    )
  )
  readonly eventsRange = computed(() =>
    rangeText(this.eventsOffset(), this.events()?.length ?? 0, this.eventsTotal())
  )
  readonly hasPreviousSynchronizations = computed(() => this.synchronizationsOffset() > 0)
  readonly hasNextSynchronizations = computed(
    () =>
      this.synchronizationsOffset() + (this.synchronizations()?.length ?? 0) <
      this.synchronizationsTotal()
  )
  readonly hasPreviousEvents = computed(() => this.eventsOffset() > 0)
  readonly hasNextEvents = computed(
    () => this.eventsOffset() + (this.events()?.length ?? 0) < this.eventsTotal()
  )

  constructor() {
    this.synchronizationReads
      .pipe(
        switchMap(query =>
          this.listSynchronizations.execute(query).pipe(
            take(1),
            map(result => ({ query, result }))
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ result }) => {
        if (this.destroyRef.destroyed) return
        this.synchronizationsLoading.set(false)
        result.either(
          page => {
            // The effective offset and size the document returned are the ones adopted.
            this.synchronizations.set(page.items)
            this.synchronizationsTotal.set(page.total)
            this.synchronizationsOffset.set(page.offset)
            this.synchronizationsLimit.set(page.limit)
            this.synchronizationsError.set("")
          },
          // A failed page keeps the verified rows and makes the failure visible and retryable.
          error => this.synchronizationsError.set(readMessages[error.code])
        )
      })

    this.eventReads
      .pipe(
        switchMap(query =>
          this.listEvents.execute(query).pipe(
            take(1),
            map(result => ({ query, result }))
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ result }) => {
        if (this.destroyRef.destroyed) return
        this.eventsLoading.set(false)
        result.either(
          page => {
            this.events.set(page.items)
            this.eventsTotal.set(page.total)
            this.eventsOffset.set(page.offset)
            this.eventsLimit.set(page.limit)
            this.eventsError.set("")
          },
          error => this.eventsError.set(readMessages[error.code])
        )
      })

    this.retries
      .pipe(
        mergeMap(record =>
          this.retrySynchronization.execute({ synchronizationId: record.id }).pipe(
            take(1),
            map(result => ({ record, result }))
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ record, result }) => {
        if (this.destroyRef.destroyed) return
        this.pendingId.set(null)
        result.either(
          () => {
            // The document owns both registries, so both current pages are read again.
            this.confirmedId.set(record.id)
            this.retryFailure.set(null)
            this.readSynchronizations(this.synchronizationsOffset())
            this.readEvents(this.eventsOffset())
            this.synchronizationRetried.emit()
          },
          // A refusal keeps the verified page and leaves the record available for an explicit retry.
          error => {
            this.confirmedId.set(null)
            this.retryFailure.set({ id: record.id, message: retryMessages[error.code] })
          }
        )
      })
  }

  ngOnInit(): void {
    this.readSynchronizations(0)
    this.readEvents(0)
  }

  nextSynchronizations(): void {
    if (!this.hasNextSynchronizations()) return
    this.readSynchronizations(this.synchronizationsOffset() + this.synchronizationsLimit())
  }

  previousSynchronizations(): void {
    this.readSynchronizations(
      Math.max(0, this.synchronizationsOffset() - this.synchronizationsLimit())
    )
  }

  reloadSynchronizations(): void {
    this.readSynchronizations(this.synchronizationsOffset())
  }

  nextEvents(): void {
    if (!this.hasNextEvents()) return
    this.readEvents(this.eventsOffset() + this.eventsLimit())
  }

  previousEvents(): void {
    this.readEvents(Math.max(0, this.eventsOffset() - this.eventsLimit()))
  }

  reloadEvents(): void {
    this.readEvents(this.eventsOffset())
  }

  /** Explicit retry of one failed record; a pending retry or a destroyed view dispatches nothing. */
  retry(record: SynchronizationSummary): void {
    if (this.destroyRef.destroyed || this.pending() || !this.isFailed(record)) return
    this.confirmedId.set(null)
    this.retryFailure.set(null)
    this.pendingId.set(record.id)
    this.retries.next(record)
  }

  isFailed(record: SynchronizationSummary): boolean {
    return record.status === FAILED_SYNCHRONIZATION
  }

  stateLabel(record: SynchronizationSummary): string {
    if (record.status === "SINCRONIZADO") return "Sincronizado"
    if (record.status === FAILED_SYNCHRONIZATION) return "Con error"
    // Any other supplied state is printed as it arrives instead of being guessed.
    return record.status
  }

  stateVariant(record: SynchronizationSummary): "secondary" | "destructive" | "outline" {
    if (record.status === "SINCRONIZADO") return "secondary"
    if (record.status === FAILED_SYNCHRONIZATION) return "destructive"
    return "outline"
  }

  resultVariant(result: string): "secondary" | "destructive" | "outline" {
    if (result === "EXITOSO") return "secondary"
    if (result === "ERROR") return "destructive"
    return "outline"
  }

  isPending(record: SynchronizationSummary): boolean {
    return this.pendingId() === record.id
  }

  isConfirmed(record: SynchronizationSummary): boolean {
    return this.confirmedId() === record.id
  }

  failureFor(record: SynchronizationSummary): string {
    const failure = this.retryFailure()
    return failure?.id === record.id ? failure.message : ""
  }

  private readSynchronizations(offset: number): void {
    if (this.destroyRef.destroyed || this.pending()) return
    this.synchronizationsLoading.set(true)
    this.synchronizationReads.next({ offset, limit: PAGE_SIZE })
  }

  private readEvents(offset: number): void {
    if (this.destroyRef.destroyed) return
    this.eventsLoading.set(true)
    this.eventReads.next({ offset, limit: PAGE_SIZE })
  }
}
