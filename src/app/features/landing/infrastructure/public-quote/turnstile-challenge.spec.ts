import { PLATFORM_ID } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { TURNSTILE_SCRIPT_URL, TURNSTILE_SITE_KEY, TurnstileChallenge } from "./turnstile-challenge"

interface RenderCall {
  target: HTMLElement
  options: Record<string, unknown>
}

let renderCalls: RenderCall[]
let resets: (string | undefined)[]
let removes: (string | undefined)[]

const installApi = () => {
  ;(window as unknown as { turnstile?: unknown }).turnstile = {
    render: (target: HTMLElement, options: Record<string, unknown>) => {
      renderCalls.push({ target, options })
      return "widget-1"
    },
    reset: (widgetId?: string) => void resets.push(widgetId),
    remove: (widgetId?: string) => void removes.push(widgetId)
  }
}

const scriptInDocument = () =>
  document.querySelector<HTMLScriptElement>('script[data-turnstile="api"]')

const settle = async () => {
  await new Promise(resolve => setTimeout(resolve, 0))
}

const loadScript = async () => {
  installApi()
  scriptInDocument()?.dispatchEvent(new Event("load"))
  await settle()
}

const configure = (siteKey: string, platform = "browser") => {
  TestBed.configureTestingModule({
    providers: [
      TurnstileChallenge,
      { provide: TURNSTILE_SITE_KEY, useValue: siteKey },
      { provide: PLATFORM_ID, useValue: platform }
    ]
  })
  return TestBed.inject(TurnstileChallenge)
}

describe("TurnstileChallenge", () => {
  beforeEach(() => {
    renderCalls = []
    resets = []
    removes = []
  })

  afterEach(() => {
    document.querySelectorAll('script[data-turnstile="api"]').forEach(script => script.remove())
    delete (window as unknown as { turnstile?: unknown }).turnstile
    TestBed.resetTestingModule()
  })

  it("fails visibly closed without a configured site key and loads no script", () => {
    const challenge = configure("   ")
    const host = document.createElement("div")

    challenge.mount(host)

    expect(challenge.status()).toBe("unconfigured")
    expect(challenge.token()).toBeNull()
    expect(scriptInDocument()).toBeNull()
    expect(renderCalls).toEqual([])
  })

  it("loads the fixed official script once and renders an explicit managed widget", async () => {
    const challenge = configure("site-key-example")
    const host = document.createElement("div")

    challenge.mount(host)
    const script = scriptInDocument()
    expect(script?.src).toBe(TURNSTILE_SCRIPT_URL)
    expect(challenge.status()).toBe("loading")

    challenge.mount(document.createElement("div"))
    expect(document.querySelectorAll('script[data-turnstile="api"]')).toHaveLength(1)

    await loadScript()

    expect(renderCalls).toHaveLength(1)
    expect(renderCalls[0].target).toBe(host)
    expect(renderCalls[0].options["sitekey"]).toBe("site-key-example")
    expect(renderCalls[0].options["action"]).toBe("quote_submit")
    expect(challenge.status()).toBe("ready")
    expect(challenge.token()).toBeNull()
  })

  it("keeps the token only while the challenge is solved and clears it on expiry or error", async () => {
    const challenge = configure("site-key-example")
    challenge.mount(document.createElement("div"))
    await loadScript()
    const options = renderCalls[0].options

    ;(options["callback"] as (token: string) => void)("token-1")
    expect(challenge.token()).toBe("token-1")
    expect(challenge.status()).toBe("verified")

    ;(options["expired-callback"] as () => void)()
    expect(challenge.token()).toBeNull()
    expect(challenge.status()).toBe("expired")

    ;(options["callback"] as (token: string) => void)("token-2")
    ;(options["error-callback"] as () => void)()
    expect(challenge.token()).toBeNull()
    expect(challenge.status()).toBe("error")

    ;(options["callback"] as (token: string) => void)("token-3")
    ;(options["timeout-callback"] as () => void)()
    expect(challenge.token()).toBeNull()
    expect(challenge.status()).toBe("expired")
  })

  it("resets the widget and drops the consumed token after an attempt", async () => {
    const challenge = configure("site-key-example")
    challenge.mount(document.createElement("div"))
    await loadScript()
    ;(renderCalls[0].options["callback"] as (token: string) => void)("token-1")

    challenge.reset()

    expect(resets).toEqual(["widget-1"])
    expect(challenge.token()).toBeNull()
    expect(challenge.status()).toBe("ready")
  })

  it("removes the widget on destruction and never renders after it", async () => {
    const challenge = configure("site-key-example")
    challenge.mount(document.createElement("div"))

    challenge.destroy()
    await loadScript()

    expect(challenge.token()).toBeNull()
    expect(renderCalls).toEqual([])
  })

  it("removes the rendered widget and drops its token on destruction", async () => {
    const challenge = configure("site-key-example")
    challenge.mount(document.createElement("div"))
    await loadScript()
    expect(renderCalls).toHaveLength(1)
    ;(renderCalls[0].options["callback"] as (token: string) => void)("token-1")

    challenge.destroy()

    expect(removes).toEqual(["widget-1"])
    expect(challenge.token()).toBeNull()
  })

  it("reports a visible error when the script or the widget fails", async () => {
    const challenge = configure("site-key-example")
    challenge.mount(document.createElement("div"))
    scriptInDocument()?.dispatchEvent(new Event("error"))
    await settle()
    expect(challenge.status()).toBe("error")
    expect(challenge.token()).toBeNull()
  })

  it("adds no script and renders nothing on the server platform", () => {
    const challenge = configure("site-key-example", "server")

    challenge.mount(document.createElement("div"))

    expect(scriptInDocument()).toBeNull()
    expect(renderCalls).toEqual([])
    expect(challenge.token()).toBeNull()
  })
})
