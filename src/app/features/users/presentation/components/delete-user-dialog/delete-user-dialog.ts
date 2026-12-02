import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Signal,
  signal
} from "@angular/core"
import { firstValueFrom } from "rxjs"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { connectUserDialogDismissal } from "../user-dialog-dismissal"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { User } from "../../../domain/entities/user.entity"
import { UserStore } from "../../state/user.store"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import {
  IamUserDialogsMessageKey,
  iamUserDeleteErrorKey,
  iamUserDialogsMessage
} from "../../i18n/iam-user-dialogs.messages"

export interface DeleteUserContext {
  user: User
  onDeleted: () => void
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
  selector: "app-delete-user-dialog",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmDialogImports, HlmButtonImports, HlmAlertImports, HlmSpinnerImports],
  template: `
    <hlm-dialog-header>
      <h2 hlmDialogTitle>{{ t("delete.title") }}</h2>
      <p hlmDialogDescription>{{ t("delete.description") }}</p>
    </hlm-dialog-header>
    <div class="my-3 rounded-lg border bg-muted p-3">
      <p class="break-words font-semibold">{{ context.user.name }} · #USR-{{ context.user.id }}</p>
      <p class="text-sm break-all">{{ context.user.email }}</p>
    </div>
    <p class="text-sm">{{ t("delete.question") }}</p>
    @if (errorText()) {
      <div hlmAlert variant="destructive" role="alert" class="my-4">
        <p hlmAlertTitle>{{ t("delete.errorTitle") }}</p>
        <p hlmAlertDescription>{{ errorText() }}</p>
      </div>
    }
    <hlm-dialog-footer class="mt-4 border-t pt-3">
      <button
        id="cancel-delete-user"
        hlmBtn
        variant="outline"
        type="button"
        [disabled]="submitting()"
        (click)="cancel()"
      >
        {{ t("delete.cancel") }}
      </button>
      <button
        hlmBtn
        variant="destructive"
        type="button"
        [disabled]="submitting()"
        [attr.aria-busy]="submitting()"
        (click)="confirm()"
      >
        @if (submitting()) {
          <hlm-spinner [aria-label]="t('delete.busy')" />
        }
        {{ submitting() ? t("delete.pending") : t("delete.confirm") }}
      </button>
    </hlm-dialog-footer>
  `
})
export class DeleteUserDialog {
  readonly context = injectBrnDialogContext<DeleteUserContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly users = inject(UserStore)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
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
        this.users.deleteUserById(this.context.user.id).pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: undefined }
      )
      if (this.destroyRef.destroyed || !result) return
      if (result.success) {
        this.context.onDeleted()
        this.dialog.close()
      } else this.setError(iamUserDeleteErrorKey(result.error.code))
    } catch {
      if (!this.destroyRef.destroyed) this.setError("delete.errorFailed")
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
