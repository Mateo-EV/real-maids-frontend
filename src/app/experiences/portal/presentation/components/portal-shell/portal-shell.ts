import { Component, inject } from "@angular/core"
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router"
import { NgIcon, provideIcons } from "@ng-icons/core"
import {
  lucideCalendarRange,
  lucideFileText,
  lucideLifeBuoy,
  lucideLogOut,
  lucideSparkles,
  lucideUserRound
} from "@ng-icons/lucide"
import { HlmAvatar, HlmAvatarFallback } from "@spartan-ng/helm/avatar"
import { HlmBadge } from "@spartan-ng/helm/badge"
import { HlmButton } from "@spartan-ng/helm/button"
import { LocaleScope, provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { attachPrivateRouteTitle } from "@/app/core/i18n/private-route-title"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { operationsAgendaMessage } from "@/app/features/operations/presentation/i18n/operations-agenda.messages"

/** One portal destination. The label is resolved in this experience's runtime locale. */
interface PortalSection {
  readonly path: string
  readonly icon: string
  /** Authored label of the section, read from the scope each render (never a frozen string). */
  readonly label: (i18n: LocaleScope) => string
}

/**
 * WP10 T2 / S4 — the customer portal experience shell. It mirrors the admin shell's structure
 * (brand, session identity, logout and a `router-outlet`) without any administrative affordance:
 * no sidebar, no KPIs, no environment/security status and no action the customer cannot perform.
 *
 * The navigation lists only sections that are actually implemented; a later slice adds its own
 * entry when its consumer exists, so the portal never shows a dead destination.
 *
 * Helm dependencies are declared by name, never as a spread of an imported `*Imports` constant: the
 * dev server re-applies this metadata through `ɵɵnamespaces` and resolves those entries by index, so
 * the shell shares the same defect and the same fix as every portal page it wraps.
 */ @Component({
  selector: "app-portal-shell",
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NgIcon,
    HlmAvatar,
    HlmAvatarFallback,
    HlmBadge,
    HlmButton
  ],
  providers: [
    provideIcons({
      lucideCalendarRange,
      lucideFileText,
      lucideLifeBuoy,
      lucideLogOut,
      lucideSparkles,
      lucideUserRound
    }),
    // T1/S1: the portal's runtime locale scope. The reader closes over the root session signal, so
    // the shell renders the Spanish source until a verified session names English, and a later
    // change re-renders it without a remount. The routed children inherit this same instance.
    ...provideLocaleScope(() => {
      const auth = inject(AuthStore)
      return () => auth.session()?.language ?? null
    })
  ],
  templateUrl: "./portal-shell.html",
  styleUrl: "./portal-shell.css",
  // T1/S1: same scope, same annotation. The portal declares the locale of its own translated
  // chrome and never mutates the document; public and `/staff` documents are out of reach here.
  host: { "[attr.lang]": "i18n.language()" }
})
export class PortalShell {
  private readonly auth = inject(AuthStore)
  private readonly router = inject(Router)
  /** Runtime translations of this experience; this shell owns the scope of its own subtree. */
  readonly i18n = inject(LocaleScope)
  readonly session = this.auth.session
  /**
   * T4/S1: the section labels are application copy, so they are catalog keys resolved at render
   * time. Order, destinations and icons are the consumer contract and never depend on the locale.
   */
  readonly sections: readonly PortalSection[] = [
    // T3/S3: the customer's own week opens the section list. Its copy lives in the agenda catalog the
    // page and its board already use, so the portal owns no second dictionary for the same screen.
    {
      path: "/portal/agenda",
      icon: "lucideCalendarRange",
      label: i18n => operationsAgendaMessage(i18n.language(), "own.title")
    },
    {
      path: "/portal/requests",
      icon: "lucideFileText",
      label: i18n => i18n.t("portal.navRequests")
    },
    {
      path: "/portal/services",
      icon: "lucideSparkles",
      label: i18n => i18n.t("portal.navServices")
    },
    { path: "/portal/support", icon: "lucideLifeBuoy", label: i18n => i18n.t("portal.navSupport") },
    // WP10 T7: the own profile is a real destination, so the entry appears with its consumer.
    { path: "/portal/profile", icon: "lucideUserRound", label: i18n => i18n.t("portal.navProfile") }
  ]

  constructor() {
    // T9/S1–S2: same scope, same runtime. The portal's document title follows the confirmed
    // session language through the framework-composed title of its own routes; it never claims the
    // title of another experience and nothing is installed at the application root.
    attachPrivateRouteTitle("/portal")
  }

  sessionInitials(): string {
    return (this.session()?.name ?? this.session()?.email?.[0] ?? "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part[0])
      .join("")
      .toUpperCase()
  }

  logout(): void {
    this.auth.logout()
    void this.router.navigateByUrl("/login")
  }
}
