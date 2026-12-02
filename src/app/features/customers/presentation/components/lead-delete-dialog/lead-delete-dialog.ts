import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { firstValueFrom, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { Lead } from "../../../domain/entities/lead.entity"
import { CustomerErrorCode } from "../../../domain/errors/customer.error"
import { CustomerAcquisitionStore } from "../../state/customer-acquisition.store"
import { customerDialogLifecycle } from "../customer-editor/customer-dialog-lifecycle"
import { AppLocale } from "@/app/core/i18n/locale"
import { MessageParams } from "@/app/core/i18n/messages"
import {
  crmLeadDialogsLocale,
  crmLeadDialogsMessage,
  CrmLeadDialogsMessageKey
} from "../../i18n/crm-lead-dialogs.messages"

export interface LeadDeleteContext {
  lead: Lead
  owner: DestroyRef
  current: () => boolean
  onDeleted: () => void
  /**
   * Reactive language of the opening inbox. The overlay attaches this dialog from the root
   * injector, so the dialog cannot read the `/admin` scope; a caller that passes no reader keeps
   * the authored Spanish.
   */
  language?: () => AppLocale | undefined
}

@Component({
  selector: "app-lead-delete-dialog",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmDialogImports, HlmButtonImports, HlmAlertImports, HlmSpinnerImports],
  templateUrl: "./lead-delete-dialog.html"
})
export class LeadDeleteDialog {
  readonly context = injectBrnDialogContext<LeadDeleteContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly store = inject(CustomerAcquisitionStore)
  readonly submitting = signal(false)
  readonly error = signal("")
  /** Locale of the opener, read on every render so a confirmed change re-renders the dialog. */
  readonly language = computed(() => crmLeadDialogsLocale(this.context.language))

  /** Copy of this confirmation in the locale the opening inbox applies. */
  t(key: CrmLeadDialogsMessageKey, params?: MessageParams): string {
    return crmLeadDialogsMessage(this.language(), key, params)
  }

  /**
   * Refusals stay presentation-safe: the backend message names the conversion, but raw text is
   * never surfaced. A conflict can also mean another aggregate still references it.
   */
  private deleteError(code: CustomerErrorCode): string {
    switch (code) {
      case "LEAD_NOT_FOUND":
      case "NOT_FOUND":
        return this.t("leadWrite.notFound")
      case "CONFLICT":
        return this.t("leadDelete.conflict")
      case "NETWORK":
        return this.t("leadDelete.network")
      case "INVALID_INPUT":
        return this.t("leadWrite.invalidInput")
      case "FORBIDDEN":
        return this.t("leadWrite.forbidden")
      case "UNAUTHENTICATED":
        return this.t("leadWrite.unauthenticated")
      case "UNCONFIGURED":
        return this.t("leadWrite.unconfigured")
      default:
        return this.t("leadWrite.generic")
    }
  }

  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.error.set(this.deleteError("UNAUTHENTICATED"))
  )

  private current(): boolean {
    return (
      !this.context.owner.destroyed &&
      this.context.current() &&
      this.lifecycle.current() &&
      this.dialog.open
    )
  }

  async confirm(): Promise<void> {
    const id = this.context.lead.id
    if (!this.current() || this.submitting() || this.store.writing()) return
    // The captured id is the only wire input; the server remains the deletion authority.
    if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
      this.error.set(this.t("leadDelete.invalidId"))
      return
    }
    this.submitting.set(true)
    this.error.set("")
    try {
      const result = await firstValueFrom(
        this.store
          .deleteLead(id)
          .pipe(
            takeUntil(this.lifecycle.cancelled$),
            takeUntilDestroyed(this.destroyRef),
            takeUntilDestroyed(this.context.owner)
          ),
        { defaultValue: undefined }
      )
      if (!this.current() || !result) return
      if (!result.success) this.error.set(this.deleteError(result.error.code))
      else {
        this.context.onDeleted()
        if (this.current()) this.dialog.close()
      }
    } catch {
      if (this.current()) this.error.set(this.deleteError("UNEXPECTED"))
    } finally {
      if (!this.destroyRef.destroyed) this.submitting.set(false)
    }
  }

  cancel(): void {
    if (!this.destroyRef.destroyed && !this.submitting() && this.dialog.open) this.dialog.close()
  }
}
