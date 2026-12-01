import { ChangeDetectionStrategy, Component, inject } from "@angular/core"
import { RouterLink, RouterLinkActive } from "@angular/router"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { crmCatalogMessage, CrmCatalogMessageKey } from "../../i18n/crm-catalog.messages"

@Component({
  selector: "app-crm-catalog-navigation",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="border-b bg-card px-4 sm:px-6" [attr.aria-label]="t('navigation.label')">
      <div class="flex flex-wrap items-center gap-x-4">
        <a
          routerLink="/admin/customers"
          routerLinkActive="active-catalog"
          [routerLinkActiveOptions]="{
            paths: 'exact',
            queryParams: 'ignored',
            matrixParams: 'ignored',
            fragment: 'ignored'
          }"
          ariaCurrentWhenActive="page"
          >{{ t("navigation.customers") }}</a
        >
        <a
          routerLink="/admin/customers/leads"
          routerLinkActive="active-catalog"
          ariaCurrentWhenActive="page"
          >{{ t("navigation.leads") }}</a
        >
        <a
          routerLink="/admin/customers/origins"
          routerLinkActive="active-catalog"
          [routerLinkActiveOptions]="{
            paths: 'exact',
            queryParams: 'ignored',
            matrixParams: 'ignored',
            fragment: 'ignored'
          }"
          ariaCurrentWhenActive="page"
          >{{ t("navigation.origins") }}</a
        >
        <a
          routerLink="/admin/customers/stages"
          routerLinkActive="active-catalog"
          [routerLinkActiveOptions]="{
            paths: 'exact',
            queryParams: 'ignored',
            matrixParams: 'ignored',
            fragment: 'ignored'
          }"
          ariaCurrentWhenActive="page"
          >{{ t("navigation.stages") }}</a
        >
      </div>
    </nav>
  `,
  styles: `
    a {
      display: inline-flex;
      padding-block: 0.75rem;
      border-bottom: 3px solid transparent;
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--muted-foreground);
    }
    a:hover,
    .active-catalog {
      color: var(--primary);
    }
    .active-catalog {
      border-bottom-color: var(--coral);
    }
    a:focus-visible {
      outline: 2px solid var(--ring);
      outline-offset: 3px;
    }
  `
})
export class CrmCatalogNavigation {
  /** Inherited from the `/admin` shell: this component never installs its own scope. */
  private readonly i18n = inject(LocaleScope)

  /** Copy of these destinations in the locale the admin shell applies. */
  t(key: CrmCatalogMessageKey): string {
    return crmCatalogMessage(this.i18n.language(), key)
  }
}
