import { isPlatformBrowser } from "@angular/common"
import { effect, inject, PLATFORM_ID } from "@angular/core"
import { Title } from "@angular/platform-browser"
import { Router, TitleStrategy } from "@angular/router"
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
 * Why it asks the router instead of counting the `NavigationEnd`s it observes:
 * - A document entry (`/admin` typed in the address bar, or a reload) is not a navigation started
 *   under the shell. The root keeps its private loading boundary until the router has completed the
 *   initial navigation and the first render happened, so the shell is constructed AFTER that
 *   navigation's end: a counter that starts at zero would never localize it, and a later locale
 *   change would keep returning early. `lastSuccessfulNavigation` already holds that navigation, so
 *   the title is derived from the state Angular really resolved.
 * - It is a signal set just before the framework writes the title of that same navigation, so
 *   reading it here still re-runs this effect after the framework's write (an effect always flushes
 *   after the synchronous navigation step) and after every later navigation.
 * - It is still `null` while no navigation has completed, so nothing is written ahead of Angular.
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

  effect(() => {
    // `null` means the router has not completed a navigation yet: wait for it, exactly as before.
    // `private-route-title.spec.ts` proves it with the real router and the real strategy.
    if (router.lastSuccessfulNavigation() === null) return
    // The confirmed session language, so a locale change re-applies the same title without a
    // navigation and a rejected preference leaves it untouched.
    const locale = i18n.language()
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
