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
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import {
  ListQuickbooksEventsUseCase,
  ListQuickbooksSynchronizationsUseCase,
  RetryQuickbooksSynchronizationUseCase
} from "../../../application/use-cases/quickbooks-history.use-cases"
import {
  IntegrationEventSummary,
  SynchronizationSummary
} from "../../../domain/models/quickbooks.models"
import {
  QuickbooksPanelsMessageKey,
  quickbooksHistoryReadErrorKey,
  quickbooksHistoryRetryErrorKey,
  quickbooksPanelsMessage
} from "../../i18n/quickbooks-panels.messages"

/** Page the two registries ask for; the metadata the document returns is the one adopted. */
const PAGE_SIZE = 2

/** The document's failed state; only a record holding it offers the explicit retry. */
const FAILED_SYNCHRONIZATION = "ERROR"

/**
 * T6 history (S3 «ver historial con errores y reintento explícito»). Two independent paged
 * registries read the feature's own memory document: the synchronization summaries and the
 * integration events keep distinct contracts and are never merged into one list. Paging and the
 * read retry are reads, so they can never invoice, consult a payment, synchronize or retry.
 * The single write is the explicit retry of one failed synchronization, offered only on a record
 * the document reports as failed; it advances that same record and the page is read again instead
 * of being patched. Nothing pages, retries or writes by itself. The app-owned copy lives in this
 * feature's own es/en catalog, inherited from the `LocaleScope` of the `/admin` shell: both
 * failures are stored as keys, so a confirmed language change re-renders them.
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
  /** Copy of this panel in the locale `/admin` applies; inherited from the shell's scope. */
  private readonly i18n = inject(LocaleScope)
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
  private readonly synchronizationsFailureKey = signal<QuickbooksPanelsMessageKey | null>(null)

  readonly events = signal<readonly IntegrationEventSummary[] | undefined>(undefined)
  readonly eventsTotal = signal(0)
  readonly eventsOffset = signal(0)
  readonly eventsLimit = signal(PAGE_SIZE)
  readonly eventsLoading = signal(false)
  private readonly eventsFailureKey = signal<QuickbooksPanelsMessageKey | null>(null)

  /** The single in-flight retry; null while nothing is pending. */
  readonly pendingId = signal<string | null>(null)
  readonly confirmedId = signal<string | null>(null)
  private readonly retryFailureKey = signal<{
    id: string
    key: QuickbooksPanelsMessageKey
  } | null>(null)

  readonly pending = computed(() => this.pendingId() !== null)
  /** Read failures are resolved in the active locale, so they follow a confirmed language change. */
  readonly synchronizationsError = computed(() => this.text(this.synchronizationsFailureKey()))
  readonly eventsError = computed(() => this.text(this.eventsFailureKey()))
  readonly synchronizationsRange = computed(() =>
    this.rangeText(
      this.synchronizationsOffset(),
      this.synchronizations()?.length ?? 0,
      this.synchronizationsTotal()
    )
  )
  readonly eventsRange = computed(() =>
    this.rangeText(this.eventsOffset(), this.events()?.length ?? 0, this.eventsTotal())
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
            this.synchronizationsFailureKey.set(null)
          },
          // A failed page keeps the verified rows and makes the failure visible and retryable.
          error => this.synchronizationsFailureKey.set(quickbooksHistoryReadErrorKey(error.code))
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
            this.eventsFailureKey.set(null)
          },
          error => this.eventsFailureKey.set(quickbooksHistoryReadErrorKey(error.code))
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
            this.retryFailureKey.set(null)
            this.readSynchronizations(this.synchronizationsOffset())
            this.readEvents(this.eventsOffset())
            this.synchronizationRetried.emit()
          },
          // A refusal keeps the verified page and leaves the record available for an explicit retry.
          error => {
            this.confirmedId.set(null)
            this.retryFailureKey.set({
              id: record.id,
              key: quickbooksHistoryRetryErrorKey(error.code)
            })
          }
        )
      })
  }

  ngOnInit(): void {
    this.readSynchronizations(0)
    this.readEvents(0)
  }

  /** Copy of this panel in the active locale; the template reads it, so a change re-renders. */
  t(key: QuickbooksPanelsMessageKey, params?: MessageParams): string {
    return quickbooksPanelsMessage(this.i18n.language(), key, params)
  }

  /** A stored failure rendered in the active locale, or the empty string when there is none. */
  private text(failure: QuickbooksPanelsMessageKey | null): string {
    return failure === null ? "" : this.t(failure)
  }

  /** The supplied range, rendered in the active locale; an empty page prints no range. */
  private rangeText(offset: number, count: number, total: number): string {
    return count === 0
      ? ""
      : this.t("history.range", { start: offset + 1, end: offset + count, total })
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
    this.retryFailureKey.set(null)
    this.pendingId.set(record.id)
    this.retries.next(record)
  }

  isFailed(record: SynchronizationSummary): boolean {
    return record.status === FAILED_SYNCHRONIZATION
  }

  stateLabel(record: SynchronizationSummary): string {
    if (record.status === "SINCRONIZADO") return this.t("history.stateSynchronized")
    if (record.status === FAILED_SYNCHRONIZATION) return this.t("history.stateError")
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
    const failure = this.retryFailureKey()
    return failure?.id === record.id ? this.t(failure.key) : ""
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
