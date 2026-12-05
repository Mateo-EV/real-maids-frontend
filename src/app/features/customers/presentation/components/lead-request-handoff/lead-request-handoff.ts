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
import { catchError, EMPTY, Observable, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { AppLocale } from "@/app/core/i18n/locale"
import { MessageParams } from "@/app/core/i18n/messages"
import { serviceTypeLabel } from "@/app/shared/i18n/service-type-label"
import { ServiceRequestPrefill } from "@/app/features/operations/presentation/components/service-request-editor/service-request-editor"
import {
  CrmLeadRequestHandoffMessageKey,
  crmLeadRequestHandoffLocale,
  crmLeadRequestHandoffMessage
} from "../../i18n/crm-lead-request-handoff.messages"
import { CustomersStore } from "../../state/customers.store"
import { customerDialogLifecycle } from "../customer-editor/customer-dialog-lifecycle"

/**
 * Guided step between a verified prospect and the existing request editor (T4c, S3).
 *
 * It carries only what the operator already has in memory: the prospect identity, the client the
 * backend reported as really linked, and the structured capture of the public quote. Nothing here is
 * authorization: the client is re-read through the existing customer detail read, and the request
 * editor re-verifies the same owner and its active properties before any dispatch. The capture values
 * are seeds the operator can change, never a payload that is sent on its own.
 */
export interface LeadRequestHandoffContext {
  readonly leadId: number
  readonly leadName: string
  readonly customerId: number
  /** Structured capture of the public form: display plus optional editable seeds. */
  readonly capture: {
    readonly serviceTypeId: number | null
    readonly serviceTypeName: string | null
    readonly preferredDay: string | null
  }
  readonly owner: DestroyRef
  readonly ownerChanged$: Observable<void>
  readonly current: () => boolean
  /**
   * Reactive language of the opening page. The overlay attaches this dialog from the root injector,
   * outside the `/admin` shell scope, so the opener hands its own reader over.
   */
  readonly language?: () => AppLocale | undefined
  /** Continue into the existing create-only request editor, which owns the property choice. */
  readonly onContinue: (prefill: ServiceRequestPrefill) => void
  /** Create a property for this same verified customer before continuing. */
  readonly onAddProperty: (customer: { readonly id: number; readonly name: string }) => void
}

@Component({
  selector: "app-lead-request-handoff",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmDialogImports, HlmButtonImports, HlmAlertImports, HlmSpinnerImports],
  templateUrl: "./lead-request-handoff.html"
})
export class LeadRequestHandoff implements OnInit {
  readonly context = injectBrnDialogContext<LeadRequestHandoffContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly customers = inject(CustomersStore)
  /** Copy locale: the handed-over language, otherwise the authored Spanish source. */
  readonly language = computed(() => crmLeadRequestHandoffLocale(this.context.language))
  t(key: CrmLeadRequestHandoffMessageKey, params?: MessageParams): string {
    return crmLeadRequestHandoffMessage(this.language(), key, params)
  }
  /** Admission faults of the shared read are surfaced without replacing the verified projection. */
  private readonly admissionError = signal(false)
  private readonly entry = computed(() => this.customers.selectCustomer(this.context.customerId))
  /**
   * A linked client is verified here through the existing customer detail read: same identity, active
   * and still fresh. A plain method — not a cached projection — because the freshness deadline moves
   * with the clock, and the guided actions must read it at the moment they are used. An expired entry
   * stays visible but is never accepted as authority, so no customer is guessed.
   */
  verified(): boolean {
    const entry = this.entry(),
      customer = entry.result
    return (
      !!customer &&
      customer.id === this.context.customerId &&
      customer.isActive &&
      !entry.loading &&
      !entry.refreshing &&
      !entry.error &&
      !this.admissionError() &&
      entry.expires > Date.now()
    )
  }
  /** Reached the customer but it is not active: requests need a verified active owner. */
  readonly inactive = computed(() => {
    const customer = this.entry().result
    return !!customer && customer.id === this.context.customerId && !customer.isActive
  })
  readonly failed = computed(() => !!this.entry().error || this.admissionError())
  readonly busy = computed(() => this.entry().loading || this.entry().refreshing)
  /** Display of the verified projection only: an unverified owner is never given a name. */
  customerName(): string {
    const customer = this.entry().result
    return this.verified() && customer ? customer.name : ""
  }
  readonly seeds = computed(() => {
    const capture = this.context.capture
    // The label is resolved once: an absent/blank supplied name contributes no row, exactly as before,
    // and a nonblank one is printed literally by the shared contract.
    const serviceType = capture.serviceTypeName
      ? serviceTypeLabel(capture.serviceTypeName, this.language())
      : null
    return [
      ...(serviceType ? [[this.t("handoff.seeds.serviceType"), serviceType] as const] : []),
      ...(capture.preferredDay
        ? [[this.t("handoff.seeds.preferredDay"), capture.preferredDay] as const]
        : [])
    ]
  })

  /**
   * One guide step is read-only, so the unchanged dialog lifecycle can leave idle dismissal to Cancel
   * (button, Escape, backdrop) while a session transition still fences it.
   */
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.admissionError.set(true)
  )

  ngOnInit(): void {
    this.load()
  }

  private current(): boolean {
    return (
      !this.destroyRef.destroyed &&
      !this.context.owner.destroyed &&
      this.context.current() &&
      this.lifecycle.current() &&
      this.dialog.open
    )
  }

  /** Caller-owned observation of the shared customer entry: its cache/TTL/session own freshness. */
  private load(force = false): void {
    const id = this.context.customerId
    if (!this.current()) return
    this.admissionError.set(false)
    this.customers
      .observeCustomer(id, force)
      .pipe(
        takeUntil(this.context.ownerChanged$),
        takeUntil(this.lifecycle.cancelled$),
        takeUntilDestroyed(this.destroyRef),
        takeUntilDestroyed(this.context.owner),
        catchError(() => {
          if (this.current() && this.context.customerId === id) this.admissionError.set(true)
          return EMPTY
        })
      )
      .subscribe(result => {
        if (!this.current() || this.context.customerId !== id) return
        if (!result.success && !this.entry().error) this.admissionError.set(true)
      })
  }

  retry(): void {
    if (!this.current() || this.busy()) return
    this.load(true)
  }

  /** The seeded capture values are optional candidates; the editor validates them again. */
  continueToRequest(): void {
    if (!this.current() || !this.verified()) return
    const capture = this.context.capture
    this.context.onContinue({
      customerId: this.context.customerId,
      ...(capture.serviceTypeId === null ? {} : { serviceTypeId: capture.serviceTypeId }),
      ...(capture.preferredDay === null ? {} : { desiredDate: capture.preferredDay })
    })
  }

  addProperty(): void {
    if (!this.current() || !this.verified()) return
    this.context.onAddProperty({ id: this.context.customerId, name: this.customerName() })
  }

  cancel(): void {
    if (!this.destroyRef.destroyed && this.dialog.open) this.dialog.close()
  }
}
