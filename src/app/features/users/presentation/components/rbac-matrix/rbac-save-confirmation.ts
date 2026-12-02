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
import { iamRbacMessage, IamRbacMessageKey } from "../../i18n/iam-rbac.messages"
import { PermissionAssignment } from "../../../domain/entities/permission.entity"
import { RbacStore } from "../../state/rbac.store"
import { connectUserDialogDismissal } from "../user-dialog-dismissal"
export interface RbacSaveContext {
  owner: DestroyRef
  role: { id: number; name: string }
  ids: number[]
  changes: { code: string; module: string; granted: boolean }[]
  onSaved: (assignment: PermissionAssignment) => void
  /**
   * T6c/S1: the reactive locale of the matrix that opens this dialog. `HlmDialogService` creates the
   * dialog from the root injector, where the `/admin` locale scope is not reachable, so the opener
   * hands its own language over. A caller that passes nothing keeps the authored Spanish, because
   * the root scope reports no verified session.
   */
  locale?: Signal<AppLocale>
}
@Component({
  selector: "app-rbac-save-confirmation",
  imports: [HlmDialogImports, HlmButtonImports, HlmAlertImports, HlmSpinnerImports],
  template: `
    <hlm-dialog-header
      ><h2 hlmDialogTitle>{{ t("common.savePermissions") }}</h2>
      <p hlmDialogDescription>
        {{ t("save.description") }}
      </p></hlm-dialog-header
    >
    <p class="my-4 font-semibold">{{ context.role.name }} · #{{ context.role.id }}</p>
    <ul class="flex flex-col gap-2 text-sm">
      @for (change of context.changes; track change.code) {
        <li>
          {{ change.granted ? t("common.grant") : t("common.revoke") }} · {{ change.module }} ·
          {{ change.code }}
        </li>
      }
    </ul>
    @if (context.ids.length === 0) {
      <p>{{ t("save.noPermissions") }}</p>
    }
    @if (error()) {
      <div hlmAlert variant="destructive" role="alert" class="my-4">
        <p hlmAlertTitle>{{ t("common.saveErrorTitle") }}</p>
        <p hlmAlertDescription>{{ error() }}</p>
      </div>
    }
    <hlm-dialog-footer class="mt-4"
      ><button
        id="cancel-role-permissions"
        hlmBtn
        variant="outline"
        type="button"
        [disabled]="submitting()"
        (click)="cancel()"
      >
        {{ t("common.cancel") }}
      </button>
      <button
        hlmBtn
        type="button"
        [disabled]="submitting()"
        [attr.aria-busy]="submitting()"
        (click)="confirm()"
      >
        @if (submitting()) {
          <hlm-spinner [aria-label]="t('common.savingPermissions')" />
        }
        {{ t("common.confirmSave") }}
      </button></hlm-dialog-footer
    >
  `
})
export class RbacSaveConfirmation {
  readonly context = injectBrnDialogContext<RbacSaveContext>()
  private readonly ref = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly store = inject(RbacStore)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  private readonly ids = [...this.context.ids]
  readonly submitting = signal(false)
  /**
   * Stored as a key, so a confirmed locale change re-renders the failure instead of freezing the
   * copy of the locale that was active when it happened.
   */
  private readonly errorKey = signal<IamRbacMessageKey | null>(null)
  readonly error = computed(() => (this.errorKey() ? this.t(this.errorKey()!) : ""))
  constructor() {
    connectUserDialogDismissal(this.destroyRef, () => this.cancel())
  }
  /** Copy of this dialog in the locale the opening matrix applies, placeholders resolved. */
  t(key: IamRbacMessageKey, params?: MessageParams): string {
    return iamRbacMessage(this.locale(), key, params)
  }
  async confirm(): Promise<void> {
    if (this.destroyRef.destroyed || this.context.owner.destroyed || this.submitting()) return
    this.submitting.set(true)
    this.errorKey.set(null)
    try {
      const result = await firstValueFrom(
        this.store
          .savePermissionIds(this.context.role.id, this.ids)
          .pipe(takeUntilDestroyed(this.destroyRef), takeUntilDestroyed(this.context.owner)),
        { defaultValue: undefined }
      )
      if (!result || this.destroyRef.destroyed || this.context.owner.destroyed) return
      if (result.success && result.data.roleId === this.context.role.id) {
        this.context.onSaved(result.data)
        this.ref.close()
      } else
        this.errorKey.set(
          !result.success && result.error.code === "FORBIDDEN"
            ? "save.forbidden"
            : "save.failedDraft"
        )
    } catch {
      if (!this.destroyRef.destroyed) this.errorKey.set("save.failed")
    } finally {
      this.submitting.set(false)
    }
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.submitting() && this.ref.open) this.ref.close()
  }
}
