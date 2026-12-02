import { Component, computed, DestroyRef, inject, Signal, signal } from "@angular/core"
import { firstValueFrom } from "rxjs"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { User } from "../../../domain/entities/user.entity"
import { UserStore } from "../../state/user.store"
import { connectUserDialogDismissal } from "../user-dialog-dismissal"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import {
  IamUserDialogsMessageKey,
  iamUserDialogsMessage,
  iamUserStatusErrorKey
} from "../../i18n/iam-user-dialogs.messages"

export interface UserStatusContext {
  user: User
  onChanged: () => void
  /**
   * T6e/S1: the reactive locale of the page that opens this dialog. `HlmDialogService` creates it
   * from the root injector, where the `/admin` scope the shell installs is not reachable, so the
   * consumer hands over the language it renders. Optional on purpose: without it the dialog keeps
   * the previous behaviour, because the root scope reports no verified session and resolves the
   * Spanish source.
   */
  locale?: Signal<AppLocale>
}

@Component({
  selector: "app-user-status-dialog",
  imports: [HlmDialogImports, HlmButtonImports, HlmAlertImports, HlmSpinnerImports],
  template: `
    <hlm-dialog-header>
      <h2 hlmDialogTitle>{{ t(titleKey) }}</h2>
      <p hlmDialogDescription>{{ t("status.description") }}</p>
    </hlm-dialog-header>
    <div class="my-3 rounded-lg border bg-muted p-3">
      <p class="break-words font-semibold">{{ context.user.name }} · #USR-{{ context.user.id }}</p>
      <p class="text-sm break-all">{{ context.user.email }}</p>
      <p class="mt-2 text-sm">
        {{ t(nextActive ? "status.transitionToActive" : "status.transitionToInactive") }}
      </p>
    </div>
    <p class="text-sm">
      {{ t(nextActive ? "status.questionActivate" : "status.questionDeactivate") }}
    </p>
    @if (errorText()) {
      <div hlmAlert variant="destructive" role="alert" class="my-4">
        <p hlmAlertTitle>{{ t("status.errorTitle") }}</p>
        <p hlmAlertDescription>{{ errorText() }}</p>
      </div>
    }
    <hlm-dialog-footer class="mt-4 border-t pt-3">
      <button
        id="cancel-status-user"
        hlmBtn
        variant="outline"
        type="button"
        [disabled]="submitting()"
        (click)="cancel()"
      >
        {{ t("status.cancel") }}
      </button>
      <button
        hlmBtn
        type="button"
        [disabled]="submitting()"
        [attr.aria-busy]="submitting()"
        (click)="confirm()"
      >
        @if (submitting()) {
          <hlm-spinner [aria-label]="t('status.busy')" />
        }
        {{
          submitting()
            ? t("status.pending")
            : errorText()
              ? t(nextActive ? "status.retryActivate" : "status.retryDeactivate")
              : t(nextActive ? "status.confirmActivate" : "status.confirmDeactivate")
        }}
      </button>
    </hlm-dialog-footer>
  `
})
export class UserStatusDialog {
  readonly context = injectBrnDialogContext<UserStatusContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly users = inject(UserStore)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  // Capture the intended direction once; retries confirm the same change, never toggle again.
  readonly nextActive = !this.context.user.isActive
  /** Title key of the captured direction, resolved in the locale the page renders. */
  readonly titleKey: IamUserDialogsMessageKey = this.nextActive
    ? "status.activateTitle"
    : "status.deactivateTitle"
  readonly submitting = signal(false)
  /** Failure as a copy key, so a confirmed locale change re-renders the visible alert. */
  private readonly errorKey = signal<IamUserDialogsMessageKey | null>(null)
  /** Resolved copy of the stored failure, kept in sync for the dialog's existing consumers. */
  readonly error = signal("")

  constructor() {
    connectUserDialogDismissal(this.destroyRef, () => this.cancel())
  }

  /** Copy of this dialog in the locale the page renders, placeholders resolved. */
  t(key: IamUserDialogsMessageKey, params?: MessageParams): string {
    return iamUserDialogsMessage(this.locale(), key, params)
  }

  /** Resolved copy of the stored failure in the locale applied right now. */
  readonly errorText = computed(() => {
    const key = this.errorKey()
    return key ? this.t(key) : ""
  })

  async confirm(): Promise<void> {
    if (this.destroyRef.destroyed || this.submitting()) return
    this.submitting.set(true)
    this.setError(null)
    try {
      const result = await firstValueFrom(
        this.users
          .updateUserStatusById(this.context.user.id, this.nextActive)
          .pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: undefined }
      )
      if (this.destroyRef.destroyed || !result) return
      if (result.success) {
        this.context.onChanged()
        this.dialog.close()
      } else this.setError(iamUserStatusErrorKey(result.error.code))
    } catch {
      if (!this.destroyRef.destroyed) this.setError("status.errorFailed")
    } finally {
      this.submitting.set(false)
    }
  }

  cancel(): void {
    if (!this.destroyRef.destroyed && !this.submitting() && this.dialog.open) this.dialog.close()
  }

  /** Stores the key and its resolved copy; `null` clears both. */
  private setError(key: IamUserDialogsMessageKey | null): void {
    this.errorKey.set(key)
    this.error.set(key ? this.t(key) : "")
  }
}
