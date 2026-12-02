import { Component, computed, DestroyRef, inject, Signal, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { firstValueFrom } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { User } from "../../../domain/entities/user.entity"
import { UserSession } from "../../../domain/entities/user-session.entity"
import { UserSessionsStore } from "../../state/user-sessions.store"
import {
  iamSessionRevokeErrorKey,
  IamSessionsMessageKey,
  iamSessionsMessage
} from "../../i18n/iam-sessions.messages"
import { connectUserDialogDismissal } from "../user-dialog-dismissal"

export interface RevokeSessionContext {
  user: Pick<User, "id" | "name">
  session: UserSession
  onRevoked: () => void
  /**
   * T6d/S1: the reactive locale of the sessions consumer. `HlmDialogService` creates this dialog
   * from the root injector, so the `/admin` scope the shell installs is not reachable from here;
   * the consumer hands over the language it renders. Optional on purpose: a consumer that passes no
   * locale keeps the previous behaviour, because the root scope reports no verified session and
   * therefore resolves the Spanish source.
   */
  locale?: Signal<AppLocale>
}

@Component({
  selector: "app-revoke-session-dialog",
  imports: [HlmDialogImports, HlmButtonImports, HlmAlertImports, HlmSpinnerImports],
  template: `
    <hlm-dialog-header>
      <h2 hlmDialogTitle>{{ t("dialog.title") }}</h2>
      <p hlmDialogDescription>{{ t("dialog.description") }}</p>
    </hlm-dialog-header>
    <div class="my-4 rounded-lg border bg-muted p-3">
      <p class="font-semibold break-words">{{ context.user.name }} · #USR-{{ context.user.id }}</p>
      <p class="mt-1 text-sm break-words">{{ context.session.device }}</p>
      <p class="mt-1 text-xs">IP: {{ context.session.ip }}</p>
    </div>
    <p class="text-sm">{{ t("dialog.question") }}</p>
    @if (error()) {
      <div hlmAlert variant="destructive" class="my-3" role="alert">
        <h3 hlmAlertTitle>{{ t("dialog.errorTitle") }}</h3>
        <p hlmAlertDescription>{{ error() }}</p>
      </div>
    }
    <hlm-dialog-footer class="mt-4 border-t pt-3">
      <button hlmBtn variant="outline" type="button" [disabled]="submitting()" (click)="cancel()">
        {{ t("dialog.cancel") }}
      </button>
      <button
        hlmBtn
        type="button"
        [disabled]="submitting() || context.session.isCurrent"
        [attr.aria-busy]="submitting()"
        (click)="confirm()"
      >
        @if (submitting()) {
          <hlm-spinner [aria-label]="t('dialog.busy')" />
        }
        {{ submitting() ? t("dialog.pending") : t("dialog.confirm") }}
      </button>
    </hlm-dialog-footer>
  `
})
export class RevokeSessionDialog {
  readonly context = injectBrnDialogContext<RevokeSessionContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly sessions = inject(UserSessionsStore)
  private readonly localeScope = inject(LocaleScope)
  readonly submitting = signal(false)
  /**
   * The failure is stored as a key, never as frozen copy, so a confirmed locale change
   * re-renders the alert that is already on screen.
   */
  readonly errorKey = signal<IamSessionsMessageKey | null>(null)

  /** Locale the consumer handed over, or the scope this dialog was created in. */
  private readonly locale = computed(() => (this.context.locale ?? this.localeScope.language)())

  /** Resolved copy of the stored failure in the locale applied right now. */
  readonly error = computed(() => {
    const key = this.errorKey()
    return key ? this.t(key) : ""
  })

  constructor() {
    connectUserDialogDismissal(this.destroyRef, () => this.cancel())
  }

  /** Copy of this dialog in the locale the sessions consumer renders, placeholders resolved. */
  t(key: IamSessionsMessageKey, params?: MessageParams): string {
    return iamSessionsMessage(this.locale(), key, params)
  }

  async confirm(): Promise<void> {
    if (this.destroyRef.destroyed || this.submitting() || this.context.session.isCurrent) return
    this.submitting.set(true)
    this.errorKey.set(null)
    try {
      const result = await firstValueFrom(
        this.sessions
          .revokeSession(this.context.user.id, this.context.session.id)
          .pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: undefined }
      )
      if (this.destroyRef.destroyed || !result) return
      if (result.success) {
        this.context.onRevoked()
        this.dialog.close()
      } else this.errorKey.set(iamSessionRevokeErrorKey(result.error.code))
    } catch {
      if (!this.destroyRef.destroyed) this.errorKey.set("dialog.errorUnexpected")
    } finally {
      this.submitting.set(false)
    }
  }

  cancel(): void {
    if (!this.destroyRef.destroyed && !this.submitting() && this.dialog.open) this.dialog.close()
  }
}
