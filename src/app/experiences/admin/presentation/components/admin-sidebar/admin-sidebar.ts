import { Component, inject } from "@angular/core"
import { RouterLink, RouterLinkActive } from "@angular/router"
import { NgIcon, provideIcons } from "@ng-icons/core"
import {
  lucideHouse,
  lucideLayoutDashboard,
  lucideContactRound,
  lucideUsersRound,
  lucideFileText,
  lucideCalendarDays,
  lucideLifeBuoy,
  lucideChartColumn,
  lucideShieldCheck,
  lucideCalculator
} from "@ng-icons/lucide"
import { HlmSidebarImports } from "@spartan-ng/helm/sidebar"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageKey } from "@/app/core/i18n/messages"

/** One General destination. The label is a catalog key, so the navigation follows the session. */
interface AdminModuleLink {
  readonly key: MessageKey
  readonly icon: string
  /** Absent for the temporary placeholder, which stays a disabled button without a destination. */
  readonly route?: string
  /** The dashboard is the bare `/admin`; it must not claim every descendant of the shell. */
  readonly exact?: boolean
}

@Component({
  selector: "app-admin-sidebar",
  imports: [RouterLink, RouterLinkActive, NgIcon, HlmSidebarImports],
  providers: [
    provideIcons({
      lucideHouse,
      lucideLayoutDashboard,
      lucideContactRound,
      lucideUsersRound,
      lucideFileText,
      lucideCalendarDays,
      lucideLifeBuoy,
      lucideChartColumn,
      lucideShieldCheck,
      lucideCalculator
    })
  ],
  host: { class: "contents" },
  styleUrl: "./admin-sidebar.css",
  template: `
    <hlm-sidebar
      sidebarContainerClass="group-data-[side=left]:border-r-0"
      [mobileTitle]="i18n.t('admin.navigation')"
      [mobileDescription]="i18n.t('admin.sheetDescription')"
    >
      <div hlmSidebarHeader class="sidebar-brand">
        <span class="brand-mark" aria-hidden="true">RM</span>
        <div class="brand-copy">
          <p class="brand-name">The Real Maids</p>
          <p class="brand-subtitle">{{ i18n.t("admin.brandSubtitle") }}</p>
        </div>
      </div>
      <div hlmSidebarContent class="sidebar-content">
        <nav [attr.aria-label]="i18n.t('admin.navigation')">
          <div
            hlmSidebarGroup
            class="module-group"
            role="group"
            [attr.aria-label]="i18n.t('admin.groupGeneral')"
          >
            <div hlmSidebarGroupLabel class="module-label">
              {{ i18n.t("admin.groupGeneral") }}
            </div>
            <ul hlmSidebarMenu class="module-menu">
              @for (module of placeholders; track module.key) {
                <li hlmSidebarMenuItem>
                  @if (module.route) {
                    <a
                      hlmSidebarMenuButton
                      class="module-button"
                      [routerLink]="module.route"
                      routerLinkActive
                      #destination="routerLinkActive"
                      [routerLinkActiveOptions]="{ exact: module.exact === true }"
                      [isActive]="destination.isActive"
                      ariaCurrentWhenActive="page"
                      [closeMobileSidebarOnClick]="true"
                    >
                      <ng-icon [name]="module.icon" size="18" aria-hidden="true" />
                      <span>{{ i18n.t(module.key) }}</span>
                      <span class="active-dot" aria-hidden="true"></span>
                    </a>
                  } @else {
                    <button hlmSidebarMenuButton type="button" disabled class="module-button">
                      <ng-icon [name]="module.icon" size="18" aria-hidden="true" />
                      <span>{{ i18n.t(module.key) }}</span>
                    </button>
                  }
                </li>
              }
            </ul>
          </div>
          <div
            hlmSidebarGroup
            class="module-group administration-group"
            role="group"
            [attr.aria-label]="i18n.t('admin.groupAdministration')"
          >
            <div hlmSidebarGroupLabel class="module-label">
              {{ i18n.t("admin.groupAdministration") }}
            </div>
            <ul hlmSidebarMenu class="module-menu">
              <li hlmSidebarMenuItem>
                <a
                  hlmSidebarMenuButton
                  class="module-button"
                  routerLink="/admin/users"
                  routerLinkActive
                  #iam="routerLinkActive"
                  [isActive]="iam.isActive"
                  ariaCurrentWhenActive="page"
                  [closeMobileSidebarOnClick]="true"
                >
                  <ng-icon name="lucideShieldCheck" size="18" aria-hidden="true" />
                  <span>{{ i18n.t("admin.navIam") }}</span>
                  <span class="active-dot" aria-hidden="true"></span>
                </a>
              </li>
            </ul>
          </div>
        </nav>
      </div>
    </hlm-sidebar>
  `
})
export class AdminSidebar {
  /** Runtime translations of the subtree this navigation belongs to. */
  readonly i18n = inject(LocaleScope)
  readonly placeholders: readonly AdminModuleLink[] = [
    // P02: the dashboard is reached through its own General entry; Landing is not repurposed.
    { key: "admin.navHome", icon: "lucideLayoutDashboard", route: "/admin", exact: true },
    { key: "admin.navLanding", icon: "lucideHouse" },
    { key: "admin.navCrm", icon: "lucideContactRound", route: "/admin/customers" },
    { key: "admin.navStaff", icon: "lucideUsersRound", route: "/admin/staff" },
    { key: "admin.navOperations", icon: "lucideFileText", route: "/admin/operations" },
    { key: "admin.navSupport", icon: "lucideLifeBuoy", route: "/admin/support" },
    { key: "admin.navReports", icon: "lucideChartColumn", route: "/admin/reports" },
    { key: "admin.navQuickbooks", icon: "lucideCalculator", route: "/admin/quickbooks" }
    // { key: "admin.navQuotes", icon: "lucideFileText" },
    // { key: "admin.navSchedules", icon: "lucideCalendarDays" }
  ]
}
