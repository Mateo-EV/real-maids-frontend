import { DatePipe } from "@angular/common"
import { Component, DestroyRef, inject, OnInit, Signal, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { defer, finalize } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmDialogImports } from "@spartan-ng/helm/dialog"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { GetAuditLogByIdUseCase } from "../../../application/use-cases/get-audit-log-by-id.use-case"
import { AuditLog } from "../../../domain/entities/audit-log.entity"
import {
  IamAuditMessageKey,
  iamAuditErrorKey,
  iamAuditMessage
} from "../../i18n/iam-audit.messages"
import { connectUserDialogDismissal } from "../user-dialog-dismissal"

export interface AuditDetailContext {
  logId: number
  /**
   * T6b/S1: the reactive locale of the viewer that opens this dialog. `HlmDialogService` creates
   * the dialog from the root injector, so the `/admin` scope the shell installs is not reachable
   * from here; the consumer hands over the language it renders. Optional on purpose: a consumer
   * that passes no locale keeps the previous behaviour, because the root scope reports no verified
   * session and therefore resolves the Spanish source.
   */
  locale?: Signal<AppLocale>
}

@Component({
  selector: "app-audit-detail",
  imports: [DatePipe, HlmDialogImports, HlmButtonImports, HlmAlertImports, HlmSpinnerImports],
  template: `
    <!-- T6b/S1: copy resolved from the handed-over locale; stored values stay literal. -->
    <hlm-dialog-header>
      <h2 hlmDialogTitle>{{ t("detail.title", { id: context.logId }) }}</h2>
      <p hlmDialogDescription>{{ t("detail.description") }}</p>
    </hlm-dialog-header>
    @if (loading()) {
      <div class="flex items-center gap-3 py-6" role="status">
        <hlm-spinner />{{ t("detail.loading") }}
      </div>
    } @else if (errorKey()) {
      <div hlmAlert variant="destructive" class="my-4" role="alert">
        <h3 hlmAlertTitle>{{ t("detail.errorTitle") }}</h3>
        <p hlmAlertDescription>{{ t(errorKey()!) }}</p>
      </div>
      <button hlmBtn variant="outline" type="button" (click)="retry()">
        {{ t("common.retry") }}
      </button>
    } @else if (log(); as record) {
      <dl class="my-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
        <dt class="text-muted-foreground">{{ t("common.date") }}</dt>
        <dd class="font-mono break-words">
          {{ record.date | date: "yyyy-MM-dd HH:mm:ss" : "UTC" }}
        </dd>
        <dt class="text-muted-foreground">{{ t("detail.actor") }}</dt>
        <dd class="break-words">
          {{ record.actor ?? t("common.unavailable") }}
          @if (record.userId !== null) {
            · #USR-{{ record.userId }}
          }
        </dd>
        <dt class="text-muted-foreground">{{ t("detail.actorEmail") }}</dt>
        <dd class="break-words">{{ record.actorEmail ?? t("common.unavailable") }}</dd>
        <dt class="text-muted-foreground">{{ t("common.action") }}</dt>
        <dd class="font-mono break-words">{{ record.action }}</dd>
        <dt class="text-muted-foreground">{{ t("common.entity") }}</dt>
        <dd class="font-mono break-words">{{ record.entity }}</dd>
        <dt class="text-muted-foreground">{{ t("common.record") }}</dt>
        <dd class="font-mono break-words">{{ record.recordId ?? t("common.unavailable") }}</dd>
        <dt class="text-muted-foreground">{{ t("common.ip") }}</dt>
        <dd class="font-mono break-words">{{ record.ip ?? t("common.unavailable") }}</dd>
      </dl>
      <h3 class="text-sm font-semibold">{{ t("detail.detailsTitle") }}</h3>
      <p class="mt-2 text-sm whitespace-pre-wrap break-words">
        {{ record.details ?? t("common.unavailable") }}
      </p>
      @if (record.changes?.length) {
        <h3 class="mt-4 text-sm font-semibold">{{ t("detail.changesTitle") }}</h3>
        <div class="mt-2 flex flex-col gap-3">
          @for (change of record.changes; track $index) {
            <section class="rounded-lg border p-3" data-audit-change>
              <h4 class="text-sm font-semibold">{{ change.field }}</h4>
              <dl class="mt-2 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt class="text-muted-foreground">{{ t("detail.before") }}</dt>
                  <dd class="whitespace-pre-wrap break-words">
                    {{ change.before ?? t("common.noValue") }}
                  </dd>
                </div>
                <div>
                  <dt class="text-muted-foreground">{{ t("detail.after") }}</dt>
                  <dd class="whitespace-pre-wrap break-words">
                    {{ change.after ?? t("common.noValue") }}
                  </dd>
                </div>
              </dl>
            </section>
          }
        </div>
      } @else {
        <p class="mt-4 text-sm text-muted-foreground">
          {{ t("detail.noChanges") }}
        </p>
      }
    }
    <hlm-dialog-footer class="mt-4 border-t pt-3"
      ><button hlmBtn variant="outline" type="button" (click)="close()">
        {{ t("detail.close") }}
      </button></hlm-dialog-footer
    >
  `
})
export class AuditDetail implements OnInit {
  readonly context = injectBrnDialogContext<AuditDetailContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly query = inject(GetAuditLogByIdUseCase)
  private readonly inheritedScope = inject(LocaleScope)
  /** Copy locale: the handed-over language, otherwise this dialog's own injected scope. */
  private readonly locale: Signal<AppLocale> = this.context.locale ?? this.inheritedScope.language
  readonly log = signal<AuditLog | undefined>(undefined)
  readonly loading = signal(false)
  /**
   * Read failure as a copy key: the domain maps its typed code to project copy, so the sentence is
   * resolved in the template and follows a confirmed locale change. No server message is printed.
   */
  readonly errorKey = signal<IamAuditMessageKey | null>(null)
  constructor() {
    connectUserDialogDismissal(this.destroyRef, () => this.close())
  }
  /** Copy of this dialog in the locale the opening viewer applies, placeholders resolved. */
  t(key: IamAuditMessageKey, params?: MessageParams): string {
    return iamAuditMessage(this.locale(), key, params)
  }
  ngOnInit(): void {
    this.retry()
  }
  retry(): void {
    if (this.destroyRef.destroyed || this.loading()) return
    this.loading.set(true)
    this.errorKey.set(null)
    defer(() => this.query.execute(this.context.logId))
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false))
      )
      .subscribe({
        next: result => {
          if (this.destroyRef.destroyed) return
          if (result.success) this.log.set(result.data)
          else this.errorKey.set(iamAuditErrorKey(result.error.code))
        },
        error: () => {
          if (!this.destroyRef.destroyed) this.errorKey.set("detail.loadFailed")
        }
      })
  }
  close(): void {
    if (!this.destroyRef.destroyed && this.dialog.open) this.dialog.close()
  }
}
