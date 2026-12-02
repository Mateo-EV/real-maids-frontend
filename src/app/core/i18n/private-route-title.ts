import { isPlatformBrowser } from "@angular/common"
import { DestroyRef, effect, inject, PLATFORM_ID, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { Title } from "@angular/platform-browser"
import { NavigationEnd, Router, TitleStrategy } from "@angular/router"
import { filter } from "rxjs"
import { LocaleScope } from "./locale-scope"
import { privateRouteTitle } from "./private-route-titles.messages"

/** Root URL of a private experience; the shells of `/admin` and `/portal` own one each. */
export type PrivateRouteScope = "/admin" | "/portal"

/**
 * T9/S1–S2 — localized document title of ONE private experience.
 *
 * The application keeps the framework's `DefaultTitleStrategy` and its literal `Route.title`s, so
 * Angular keeps deciding the title of every navigation: the deepest static title of the primary
 * outlet, in the language the routes are authored in (Spanish). This helper only translates the
 * outcome for the experience whose shell attaches it — the same runtime the shells already install
 * for their copy (`LocaleScope`) — and nothing else: no route change, no guard, no URL, no global
 * provider and no second title strategy.
 *
 * Why it re-reads the composed title instead of writing on `NavigationEnd`:
 * - In the bundled Angular (22.1.7) the strategy runs `titleStrategy.updateTitle(...)` right after
 *   the `NavigationEnd` emission of the same synchronous navigation step, so a write inside that
 *   event handler would be overwritten by the framework.
 * - An effect is never flushed inside that synchronous block: it re-runs after it, in the browser
 *   scheduler, so the translated title is the last write of the navigation without depending on
 *   which side of the event the framework writes. `private-route-title.spec.ts` proves it with the
 *   real router and the real strategy.
 *
 * It also reads the CURRENT router state instead of a captured snapshot, so two coalesced
 * navigations end with the newest title (the deepest active child keeps its framework precedence),
 * and the exact authored string is preserved for Spanish, for an unmapped title and whenever the
 * branch cannot be computed.
 *
 * `scope` is the fence: a completed navigation whose URL left the experience (login, `/staff`, the
 * public site) never rewrites the document, even if this shell is still mounted. The shell being
 * destroyed first is the normal case; the fence is what makes the invariant independent of that.
 */
export function attachPrivateRouteTitle(scope: PrivateRouteScope): void {
  // Server rendering has no document title to own and no navigation to wait for.
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return

  const router = inject(Router)
  const strategy = inject(TitleStrategy)
  const title = inject(Title)
  const i18n = inject(LocaleScope)
  const destroyRef = inject(DestroyRef)

  /** Completed navigations seen by this shell; `0` means no navigation to announce yet. */
  const navigations = signal(0)

  router.events
    .pipe(
      filter(event => event instanceof NavigationEnd),
      takeUntilDestroyed(destroyRef)
    )
    .subscribe(() => navigations.update(count => count + 1))

  effect(() => {
    const completed = navigations()
    // The confirmed session language, so a locale change re-applies the same title without a
    // navigation and a rejected preference leaves it untouched.
    const locale = i18n.language()
    if (completed === 0) return
    if (!belongsTo(router.url, scope)) return

    const current = strategy.buildTitle(router.routerState.snapshot)
    if (current === undefined) return

    title.setTitle(privateRouteTitle(locale, current))
  })
}

/**
 * Whether `url` belongs to the experience the helper was attached for. The comparison is by
 * segment, so `/administracion` is never taken for `/admin`, and a query string or a fragment does
 * not hide the path.
 */
function belongsTo(url: string, scope: PrivateRouteScope): boolean {
  const path = url.split("?")[0].split("#")[0]
  return path === scope || path.startsWith(`${scope}/`)
}
