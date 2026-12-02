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
import {
  RbacGrant,
  RbacMatrix,
  RBAC_MODULES,
  RBAC_ACTIONS
} from "../../../domain/models/rbac-matrix"
import { RbacStore } from "../../state/rbac.store"
import { connectUserDialogDismissal } from "../user-dialog-dismissal"

export interface RolePermissionsContext {
  owner: DestroyRef
  role: { id: number; name: string }
  grants: RbacGrant[]
  changes: (RbacGrant & { granted: boolean })[]
  onSaved: (matrix: RbacMatrix) => void
  /**
   * T6c/S1: the reactive locale of a consumer that can reach the `/admin` scope. This dialog is
   * created by the root `HlmDialogService`, so the scope is not reachable from its own injector; a
   * caller that passes nothing keeps the authored Spanish.
   */
  locale?: Signal<AppLocale>
}

@Component({
  selector: "app-role-permissions-confirmation",
  imports: [HlmDialogImports, HlmButtonImports, HlmAlertImports, HlmSpinnerImports],
  template: `
    <hlm-dialog-header>
      <h2 hlmDialogTitle>{{ t("common.savePermissions") }}</h2>
      <p hlmDialogDescription>{{ t("confirm.description") }}</p>
    </hlm-dialog-header>
    <p class="my-4 font-semibold">{{ context.role.name }} · #{{ context.role.id }}</p>
    <ul class="flex flex-col gap-2 text-sm">
      @for (change of context.changes; track change.module + ":" + change.action) {
        <li>
          {{ change.granted ? t("common.grant") : t("common.revoke") }} ·
          {{ moduleLabel(change.module) }} ·
          {{ actionLabel(change.action) }}
        </li>
      } @empty {
        <li>{{ t("confirm.empty") }}</li>
      }
    </ul>
    @if (error()) {
      <div hlmAlert variant="destructive" role="alert" class="my-4">
        <p hlmAlertTitle>{{ t("common.saveErrorTitle") }}</p>
        <p hlmAlertDescription>{{ error() }}</p>
      </div>
    }
    <hlm-dialog-footer class="mt-4 border-t pt-3">
      <button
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
        {{
          submitting()
            ? t("common.saving")
            : error()
              ? t("common.retrySave")
              : t("common.confirmSave")
        }}
      </button>
    </hlm-dialog-footer>
  `
})
export class RolePermissionsConfirmation {
  readonly context = injectBrnDialogContext<RolePermissionsContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly store = inject(RbacStore)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  private readonly grants = this.context.grants.map(g => ({ ...g }))
  readonly submitting = signal(false)
  /**
   * Stored as a key, so a confirmed locale change re-renders the failure instead of freezing the
   * copy of the locale that was active when it happened.
   */
  private readonly errorKey = signal<IamRbacMessageKey | null>(null)
  readonly error = computed(() => (this.errorKey() ? this.t(this.errorKey()!) : ""))
  readonly moduleLabel = (id: string) => RBAC_MODULES.find(m => m.id === id)?.label
  readonly actionLabel = (id: string) => RBAC_ACTIONS.find(a => a.id === id)?.label
  constructor() {
    connectUserDialogDismissal(this.destroyRef, () => this.cancel())
  }
  /** Copy of this dialog in the locale the opener applies, placeholders resolved. */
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
          .savePermissions(this.context.role.id, this.grants)
          .pipe(takeUntilDestroyed(this.destroyRef), takeUntilDestroyed(this.context.owner)),
        { defaultValue: undefined }
      )
      if (!result || this.destroyRef.destroyed || this.context.owner.destroyed) return
      if (result.success) {
        this.context.onSaved(result.data)
        this.dialog.close()
      } else
        this.errorKey.set(
          result.error.code === "ROLE_NOT_FOUND" ? "confirm.roleNotFound" : "confirm.failed"
        )
    } catch {
      if (!this.destroyRef.destroyed) this.errorKey.set("confirm.failed")
    } finally {
      this.submitting.set(false)
    }
  }
  cancel(): void {
    if (!this.destroyRef.destroyed && !this.submitting() && this.dialog.open) this.dialog.close()
  }
}
