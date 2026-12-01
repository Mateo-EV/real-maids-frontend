import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { takeUntil } from "rxjs"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { BadgeTone } from "@/app/shared/ui/badge-tone.directive"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmEmptyImports } from "@spartan-ng/helm/empty"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { HlmTableImports } from "@spartan-ng/helm/table"
import { CatalogFrame } from "@/app/shared/components/catalog-frame/catalog-frame"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import {
  CrmAcquisitionCatalogsMessageKey,
  crmAcquisitionCatalogsMessage
} from "../../i18n/crm-acquisition-catalogs.messages"
import { CustomerAcquisitionStore } from "../../state/customer-acquisition.store"

/** Read-only catalog consumer: the root read, its freshness and its states stay unchanged. */
@Component({
  selector: "app-crm-origins-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CatalogFrame,
    HlmTableImports,
    HlmBadgeImports,
    BadgeTone,
    HlmEmptyImports,
    HlmAlertImports,
    HlmSpinnerImports,
    HlmButtonImports
  ],
  templateUrl: "./crm-origins-page.html"
})
export class CrmOriginsPage implements OnInit {
  private readonly acquisition = inject(CustomerAcquisitionStore)
  private readonly destroyRef = inject(DestroyRef)
  /** Inherited from the `/admin` shell through `AdminShell`; this page installs no scope. */
  private readonly i18n = inject(LocaleScope)
  readonly origins = computed(() => this.acquisition.origins())
  private readonly scope = createSessionReadScope(() => undefined)

  /** Copy of this catalog in the locale the admin shell applies. */
  t(key: CrmAcquisitionCatalogsMessageKey, params?: MessageParams): string {
    return crmAcquisitionCatalogsMessage(this.i18n.language(), key, params)
  }

  private read(force = false): void {
    if (this.destroyRef.destroyed || !this.scope.check()) return
    this.acquisition
      .loadOrigins(force)
      .pipe(takeUntil(this.scope.cancelled$), takeUntilDestroyed(this.destroyRef))
      .subscribe()
  }

  retry(): void {
    this.read(true)
  }

  ngOnInit(): void {
    this.scope.check()
    this.read()
  }
}
