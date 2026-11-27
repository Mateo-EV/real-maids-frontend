import { DOCUMENT, isPlatformBrowser } from "@angular/common"
import { inject, Injectable, InjectionToken, PLATFORM_ID, signal } from "@angular/core"
import { environment } from "@/environments/environment"

/**
 * Cloudflare Turnstile, explicit rendering.
 *
 * The widget is the managed challenge with the documented `quote_submit` action. The script URL is
 * fixed and official, the site key is public build-time configuration, and an empty key fails
 * closed: no script is loaded and the page states that verification is unavailable. Nothing is
 * fetched during SSR/prerender, and the widget is mounted only after hydration.
 *
 * A token is single use, so every dispatched attempt is followed by `reset()`, which asks the
 * widget for a new challenge. Expiry, timeout and error clear the token; no challenge or request is
 * ever retried automatically.
 */
export const TURNSTILE_SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
export const TURNSTILE_ACTION = "quote_submit"

export type TurnstileStatus =
  "unconfigured" | "loading" | "ready" | "verified" | "expired" | "error"

interface TurnstileOptions {
  readonly sitekey: string
  readonly action: string
  readonly theme: "auto"
  readonly callback: (token: string) => void
  readonly "expired-callback": () => void
  readonly "timeout-callback": () => void
  readonly "error-callback": () => void
}

interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileOptions): string | undefined
  reset(widgetId?: string): void
  remove(widgetId?: string): void
}

const SCRIPT_ATTRIBUTE = "turnstile"
const LOADED_FLAG = "turnstileLoaded"

/**
 * Public site key. The value is bundled, so it is never a secret; the secret stays on the server.
 * An absent or blank value leaves the widget unconfigured and the form unable to submit.
 */
export const TURNSTILE_SITE_KEY = new InjectionToken<string>("turnstile.site.key", {
  providedIn: "root",
  factory: () => {
    const configured = (environment as { readonly turnstileSiteKey?: string | null })
      .turnstileSiteKey
    return typeof configured === "string" ? configured : ""
  }
})

@Injectable()
export class TurnstileChallenge {
  private readonly document = inject(DOCUMENT)
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID))
  private readonly siteKey = inject(TURNSTILE_SITE_KEY).trim()
  private readonly load = this.createLoad()

  private host: HTMLElement | null = null
  private widgetId: string | null = null

  readonly token = signal<string | null>(null)
  readonly status = signal<TurnstileStatus>(this.siteKey ? "loading" : "unconfigured")

  /** Mounts the widget into the caller's container; only the first call of this instance counts. */
  mount(container: HTMLElement): void {
    if (!this.browser || !this.siteKey || this.host) return
    this.host = container
    void this.load().then(api => {
      // The component may have been destroyed while the script was loading.
      if (this.host !== container) return
      if (!api) {
        this.status.set("error")
        return
      }
      this.render(container, api)
    })
  }

  /** Drops the consumed token and asks for a new challenge after an attempt. */
  reset(): void {
    this.token.set(null)
    const api = this.api()
    if (api?.reset) {
      try {
        api.reset(this.widgetId ?? undefined)
      } catch {
        this.status.set("error")
        return
      }
    }
    if (this.status() !== "unconfigured") this.status.set(this.widgetId ? "ready" : "loading")
  }

  /** Releases the widget. The global script stays loaded: it is a single shared library. */
  destroy(): void {
    const api = this.api()
    if (this.widgetId && api?.remove) {
      try {
        api.remove(this.widgetId)
      } catch {
        // The container is going away with the component; nothing else to release.
      }
    }
    this.widgetId = null
    this.host = null
    this.token.set(null)
  }

  private render(container: HTMLElement, api: TurnstileApi): void {
    if (this.widgetId) return
    this.status.set("loading")
    try {
      this.widgetId =
        api.render(container, {
          sitekey: this.siteKey,
          action: TURNSTILE_ACTION,
          theme: "auto",
          callback: token => {
            this.token.set(token)
            this.status.set("verified")
          },
          "expired-callback": () => this.expire(),
          "timeout-callback": () => this.expire(),
          "error-callback": () => {
            this.token.set(null)
            this.status.set("error")
          }
        }) ?? null
      this.status.set("ready")
    } catch {
      this.status.set("error")
    }
  }

  private expire(): void {
    this.token.set(null)
    this.status.set("expired")
  }

  private api(): TurnstileApi | null {
    const scope = this.document.defaultView as (Window & { turnstile?: TurnstileApi }) | null
    const api = scope?.turnstile
    return api && typeof api.render === "function" ? api : null
  }

  private createLoad(): () => Promise<TurnstileApi | null> {
    let pending: Promise<TurnstileApi | null> | null = null
    return () => {
      const ready = this.api()
      if (ready) return Promise.resolve(ready)
      if (pending) return pending
      pending = new Promise<TurnstileApi | null>(resolve => {
        const script = this.script() ?? this.createScript()
        if (script.dataset[LOADED_FLAG] === "true") {
          resolve(null)
          return
        }
        let settled = false
        const settle = (api: TurnstileApi | null) => {
          if (settled) return
          settled = true
          script.dataset[LOADED_FLAG] = "true"
          resolve(api)
        }
        script.addEventListener("load", () => settle(this.api()), { once: true })
        script.addEventListener("error", () => settle(null), { once: true })
        if (!script.isConnected) this.document.head.append(script)
      })
      return pending
    }
  }

  private script(): HTMLScriptElement | null {
    return this.document.querySelector<HTMLScriptElement>(`script[data-${SCRIPT_ATTRIBUTE}="api"]`)
  }

  private createScript(): HTMLScriptElement {
    const script = this.document.createElement("script")
    script.src = TURNSTILE_SCRIPT_URL
    script.async = true
    script.dataset[SCRIPT_ATTRIBUTE] = "api"
    return script
  }
}
