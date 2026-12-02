import { Component, computed, DestroyRef, inject, signal, viewChild } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { Router, RouterOutlet } from "@angular/router"
import { NgIcon, provideIcons } from "@ng-icons/core"
import { lucideLogOut, lucideShieldCheck } from "@ng-icons/lucide"
import { BrnSelect } from "@spartan-ng/brain/select"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmAvatarImports } from "@spartan-ng/helm/avatar"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { HlmSelectImports } from "@spartan-ng/helm/select"
import { HlmSidebarImports, HlmSidebarService } from "@spartan-ng/helm/sidebar"
import { AppLocale } from "@/app/core/i18n/locale"
import { LocaleScope, provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageKey } from "@/app/core/i18n/messages"
import { attachPrivateRouteTitle } from "@/app/core/i18n/private-route-title"
import { isLanguagePreference } from "@/app/features/auth/domain/params/update-language.params"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { environment } from "@/environments/environment"
import { AdminSidebar } from "../admin-sidebar/admin-sidebar"

/**
 * Why the last own-preference write did not apply. It is a kind, never a message: the copy is
 * resolved from the catalog at render time, so it always reads in the locale that is still applied.
 */
type LanguageFailure = "retry" | "session"

@Component({
  selector: "app-admin-shell",
  imports: [
    RouterOutlet,
    AdminSidebar,
    NgIcon,
    HlmButtonImports,
    HlmAlertImports,
    HlmAvatarImports,
    HlmBadgeImports,
    HlmSelectImports,
    HlmSidebarImports
  ],
  providers: [
    HlmSidebarService,
    provideIcons({ lucideLogOut, lucideShieldCheck }),
    // T1/S1: the runtime locale scope of this experience. It lives on the shell, not on the route
    // group, so the composed route table stays provider-free; the shell's own copy follows the
    // verified session language and the routed children inherit the same instance through the
    // outlet's element injector. Without a verified session nothing here switches: Spanish.
    ...provideLocaleScope(() => {
      const auth = inject(AuthStore)
      return () => auth.session()?.language ?? null
    })
  ],
  templateUrl: "./admin-shell.html",
  styleUrl: "./admin-shell.css",
  // T1/S1: the translated chrome of this shell declares the locale it actually renders in, so a
  // screen reader announces English copy as English. It is the shell's own annotation: `<html>`
  // and the consumers outside `/admin` are never touched from here.
  host: { "[attr.lang]": "i18n.language()" }
})
export class AdminShell {
  private readonly auth = inject(AuthStore)
  private readonly router = inject(Router)
  private readonly destroyRef = inject(DestroyRef)
  readonly sidebar = inject(HlmSidebarService)
  /** Runtime translations of this experience; this shell owns the scope of its own subtree. */
  readonly i18n = inject(LocaleScope)
  readonly session = this.auth.session
  readonly environmentLabel = environment.label
  /**
   * The verified session language, and the only language this shell renders or displays. The
   * selector therefore claims the applied locale, never the one a person just asked for.
   */
  readonly language = this.i18n.language
  /** Own-preference write in flight: the selector's pending gate. */
  readonly languageUpdating = computed(() => this.auth.languageUpdating())
  private readonly languageFailure = signal<LanguageFailure | null>(null)
  /** Localized, actionable failure copy; `null` while nothing failed. */
  readonly languageError = computed<MessageKey | null>(() => {
    const failure = this.languageFailure()
    if (failure === null) return null
    return failure === "retry" ? "admin.languageError" : "admin.languageErrorSession"
  })
  /** Both choices, plus their names, in the locale the chrome is actually rendering. */
  readonly languageOptions = computed<readonly { value: AppLocale; label: string }[]>(() => [
    { value: "es", label: this.i18n.t("admin.languageEs") },
    { value: "en", label: this.i18n.t("admin.languageEn") }
  ])
  readonly languageLabel = (value: unknown): string =>
    this.languageOptions().find(option => option.value === value)?.label ?? ""
  /**
   * The primitive keeps its own selected value, so the trigger can show a choice the session never
   * confirmed. This control is the authority for what that value may claim.
   */
  private readonly languageSelect = viewChild("languageSelect", { read: BrnSelect })

  constructor() {
    // T9/S1–S2: the document title of this experience follows the same confirmed language as its
    // chrome. The helper reads the framework-composed title, so the route table, its guards, its
    // URLs and the deepest active child stay exactly as declared, and only this shell's scope is
    // localized: `/login`, `/staff` and the public site keep their authored titles.
    attachPrivateRouteTitle("/admin")
  }

  /**
   * T3/S1,S3: choosing a different documented language writes the session preference. Nothing
   * switches here — a confirmed session publishes the locale and the whole chrome follows it, so a
   * refusal keeps the applied language and only adds a message.
   */
  selectLanguage(value: unknown): void {
    // The trigger only ever claims the applied locale; a rejected, pending or unchanged choice is
    // put back before any decision is taken.
    this.showAppliedLanguage()
    // The current language is not a change, and an undocumented value is never dispatched.
    if (!isLanguagePreference(value) || value === this.language()) return
    if (this.languageUpdating()) return
    this.languageFailure.set(null)
    this.auth
      .updateLanguage({ language: value })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(result => {
        if (result.success) return this.languageFailure.set(null)
        this.languageFailure.set(result.error.code === "CANCELLED" ? "session" : "retry")
      })
  }

  /** Re-asserts the verified session language as the only selectable value shown. */
  private showAppliedLanguage(): void {
    const applied = this.language()
    const select = this.languageSelect()
    if (select && select.value() !== applied) select.writeValue(applied)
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
