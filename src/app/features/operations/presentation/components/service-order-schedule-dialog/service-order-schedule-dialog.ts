import { Component, computed, DestroyRef, inject, Signal, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { form, FormField, FormRoot, submit, validate } from "@angular/forms/signals"
import { firstValueFrom, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmFieldImports } from "@spartan-ng/helm/field"
import { HlmInputImports } from "@spartan-ng/helm/input"
import { HlmNativeSelectImports } from "@spartan-ng/helm/native-select"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { customerDialogLifecycle } from "@/app/features/customers/presentation/components/customer-editor/customer-dialog-lifecycle"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { GetActiveReschedulingReasonsUseCase } from "../../../application/use-cases/service-order-read.use-cases"
import { ReschedulingReasonSummary } from "../../../domain/models/operations-read.models"
import {
  OperationsOrderDialogsMessageKey,
  operationsOrderDialogsMessage,
  operationsOrderWriteErrorKey
} from "../../i18n/operations-order-dialogs.messages"
import { ServiceOrdersStore } from "../../state/service-orders.store"
import {
  ServiceOrderWriteDialogContext,
  orderCivilDate,
  orderClock
} from "../service-order-write-dialog-context"

@Component({
  selector: "app-service-order-schedule-dialog",
  imports: [
    FormField,
    FormRoot,
    HlmDialogImports,
    HlmButtonImports,
    HlmFieldImports,
    HlmInputImports,
    HlmNativeSelectImports,
    HlmAlertImports,
    HlmSpinnerImports
  ],
  templateUrl: "./service-order-schedule-dialog.html"
})
export class ServiceOrderScheduleDialog {
  readonly context = injectBrnDialogContext<ServiceOrderWriteDialogContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly store = inject(ServiceOrdersStore)
  private readonly reasonsUseCase = inject(GetActiveReschedulingReasonsUseCase)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  readonly reasons = signal<readonly ReschedulingReasonSummary[]>([])
  readonly reasonsLoading = signal(false)
  /** Reason-read failure as a copy key; the message is resolved in the template. */
  readonly reasonsErrorKey = signal<OperationsOrderDialogsMessageKey | null>(null)
  readonly reasonsVerified = signal(false)
  /** Write failure as a copy key; the message is resolved in the template, never stored frozen. */
  readonly errorKey = signal<OperationsOrderDialogsMessageKey | null>(null)
  readonly model = signal({
    date: this.context.order.schedule?.date ?? "",
    startTime: this.context.order.schedule?.startTime ?? "",
    endTime: this.context.order.schedule?.endTime ?? "",
    reasonId: ""
  })
  readonly profile = form(this.model, path => {
    // Validators return only their kind: the copy is resolved in the template, so a confirmed
    // locale change re-renders a message already on screen instead of freezing it.
    validate(path.date, ({ value }) => (orderCivilDate(value()) ? undefined : { kind: "date" }))
    validate(path.startTime, ({ value }) => (orderClock(value()) ? undefined : { kind: "clock" }))
    validate(path.endTime, ({ value }) =>
      !value() || orderClock(value()) ? undefined : { kind: "endClock" }
    )
  })
  readonly missingReason = computed(
    () =>
      !!this.model().reasonId &&
      !this.reasons().some(reason => String(reason.id) === this.model().reasonId)
  )
  readonly pending = computed(() => this.profile().submitting() || this.store.writing())
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.errorKey.set(operationsOrderWriteErrorKey("UNAUTHENTICATED"))
  )
  constructor() {
    queueMicrotask(() => {
      if (this.current()) void this.loadReasons()
    })
  }
  /** Copy of this dialog in the locale the opening page applies, placeholders resolved. */
  t(key: OperationsOrderDialogsMessageKey, params?: MessageParams): string {
    return operationsOrderDialogsMessage(this.locale(), key, params)
  }
  /** Validation copy for `kind`, resolved at render time in the applied locale. */
  validationCopy(kind: string): string {
    switch (kind) {
      case "date":
        return this.t("schedule.validationDate")
      case "endClock":
        return this.t("schedule.validationEnd")
      default:
        return this.t("schedule.validationStart")
    }
  }
  private current(): boolean {
    return (
      !this.context.owner.destroyed &&
      this.context.current() &&
      this.lifecycle.current() &&
      this.dialog.open
    )
  }
  async loadReasons(): Promise<void> {
    if (!this.current() || this.reasonsLoading() || this.pending()) return
    this.reasonsLoading.set(true)
    this.reasonsVerified.set(false)
    this.reasonsErrorKey.set(null)
    try {
      const result = await firstValueFrom(
        this.reasonsUseCase
          .execute()
          .pipe(
            takeUntil(this.context.ownerChanged$),
            takeUntil(this.lifecycle.cancelled$),
            takeUntilDestroyed(this.destroyRef),
            takeUntilDestroyed(this.context.owner)
          ),
        { defaultValue: undefined }
      )
      if (!this.current()) return
      if (result?.success) {
        this.reasons.set(result.data)
        this.reasonsVerified.set(true)
      } else this.reasonsErrorKey.set("schedule.reasonsError")
    } catch {
      if (this.current()) this.reasonsErrorKey.set("schedule.reasonsError")
    } finally {
      if (this.current()) this.reasonsLoading.set(false)
    }
  }
  save(): Promise<boolean> {
    if (!this.current() || this.pending()) return Promise.resolve(false)
    this.errorKey.set(null)
    return submit(this.profile, async () => {
      const value = this.model()
      const reasonId = value.reasonId === "" ? null : Number(value.reasonId)
      if (
        reasonId !== null &&
        (!this.reasonsVerified() ||
          this.reasonsLoading() ||
          this.reasonsErrorKey() ||
          !this.reasons().some(reason => reason.id === reasonId))
      ) {
        this.errorKey.set("schedule.reasonInvalid")
        return
      }
      if (!this.current() || this.store.writing()) return
      try {
        const result = await firstValueFrom(
          this.store
            .scheduleOrder(
              this.context.order.id,
              {
                date: value.date,
                startTime: value.startTime,
                endTime: value.endTime || null,
                reasonId
              },
              this.context.order.customerId
            )
            .pipe(
              takeUntil(this.context.ownerChanged$),
              takeUntil(this.lifecycle.cancelled$),
              takeUntilDestroyed(this.destroyRef),
              takeUntilDestroyed(this.context.owner)
            ),
          { defaultValue: undefined }
        )
        if (!this.current() || !result) return
        // T2/S7: the documented agenda marker travels with the typed failure, so the refusal states
        // the rule the server applied instead of the generic availability sentence.
        if (!result.success)
          this.errorKey.set(
            operationsOrderWriteErrorKey(result.error.code, result.error.agendaRefusal)
          )
        else {
          this.context.onSaved()
          if (this.current()) this.dialog.close()
        }
      } catch {
        if (this.current()) this.errorKey.set(operationsOrderWriteErrorKey("UNKNOWN"))
      }
    })
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.pending() && this.dialog.open) this.dialog.close()
  }
}
