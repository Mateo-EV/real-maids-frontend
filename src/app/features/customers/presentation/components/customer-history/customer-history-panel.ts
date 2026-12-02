import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { Observable, Subscription, takeUntil } from "rxjs"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { BadgeTone } from "@/app/shared/ui/badge-tone.directive"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { HlmEmptyImports } from "@spartan-ng/helm/empty"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import { PaginationResponse } from "@/app/shared/pagination/pagination.response"
import {
  CrmCustomerRelationsMessageKey,
  crmCustomerRelationsMessage
} from "../../i18n/crm-customer-relations.messages"
import { CustomerHistoryStore } from "../../state/customer-history.store"

/** A finite, disclosure-owned reader. Data and freshness stay in the root owner/limit entry. */
@Component({
  selector: "app-customer-history-panel",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HlmButtonImports,
    HlmAlertImports,
    HlmBadgeImports,
    BadgeTone,
    HlmEmptyImports,
    HlmSpinnerImports
  ],
  templateUrl: "./customer-history-panel.html"
})
export class CustomerHistoryPanel implements OnInit {
  readonly customerId = input.required<number>()
  readonly ownerChanged$ = input.required<Observable<void>>()
  private readonly store = inject(CustomerHistoryStore)
  /** Copy of this panel in the locale `/admin` applies; inherited from the shell's scope. */
  readonly i18n = inject(LocaleScope)
  private readonly destroyRef = inject(DestroyRef)
  private read: Subscription | undefined
  private ended = false
  private owner = 0
  private generation = 0
  private readonly scope = createSessionReadScope(() => this.stop())
  readonly history = computed(() => this.store.selectHistory(this.customerId(), 20))
  /**
   * An authoritative absence, not a failure. A `403` or a malformed module still fails the whole
   * result with one safe retryable error; a missing customer cannot be fixed by repeating the GET.
   */
  readonly notFound = computed(() => this.history().error?.code === "CUSTOMER_NOT_FOUND")
  /** A definitive absence suppresses sections: rendering records for an absent customer would lie. */
  readonly sections = computed(() => (this.notFound() ? null : this.history().data))

  ngOnInit(): void {
    this.owner = this.customerId()
    this.ownerChanged$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.stop())
    if (!this.scope.check()) return
    this.generation = this.scope.generation()
    this.load()
  }
  /** Resolved copy of this panel; the template reads it, so a locale change re-renders. */
  t(key: CrmCustomerRelationsMessageKey, params?: MessageParams): string {
    return crmCustomerRelationsMessage(this.i18n.language(), key, params)
  }
  stop(): void {
    this.ended = true
    this.read?.unsubscribe()
  }
  load(force = false): void {
    if (
      this.ended ||
      this.destroyRef.destroyed ||
      this.owner !== this.customerId() ||
      !this.scope.check() ||
      this.generation !== this.scope.generation()
    )
      return
    this.read?.unsubscribe()
    this.read = this.store
      .loadHistory(this.owner, 20, force)
      .pipe(
        takeUntil(this.ownerChanged$()),
        takeUntil(this.scope.cancelled$),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
  }
  /**
   * Range of one module section from the supplied page metadata. Only the numbers come from the
   * server; the surrounding wording is app-owned copy, so the connector follows the locale.
   */
  rangeLabel(page: PaginationResponse<unknown>): string {
    return this.t("history.records", {
      start: page.items.length ? page.offset + 1 : 0,
      end: page.items.length ? page.offset + page.items.length : 0,
      total: page.total
    })
  }
}
