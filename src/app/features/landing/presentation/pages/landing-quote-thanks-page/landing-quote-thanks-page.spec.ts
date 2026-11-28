import { PLATFORM_ID } from "@angular/core"
import { ComponentFixture, TestBed } from "@angular/core/testing"
import { describe, expect, it } from "vitest"
import { LandingQuoteThanksPage } from "./landing-quote-thanks-page"

/**
 * T5/S3: the confirmation page after an accepted public quote request.
 *
 * It is a public document of its own: no form, no submitted values, no request and no claim that a
 * lead, a customer or a quote exists — which matters because a visitor can also open it directly.
 */
const render = async (platform: string): Promise<ComponentFixture<LandingQuoteThanksPage>> => {
  TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: platform }] })
  const fixture = TestBed.createComponent(LandingQuoteThanksPage)
  fixture.detectChanges()
  await fixture.whenStable()
  return fixture
}

describe("LandingQuoteThanksPage", () => {
  it("confirms the end of the request without offering a form", async () => {
    const fixture = await render("browser")
    const element = fixture.nativeElement as HTMLElement

    expect(element.querySelector("h1")?.textContent?.replace(/\s+/g, " ").trim()).toContain(
      "Quote request confirmation"
    )
    // Nothing on this page can collect or post the request again.
    expect(element.querySelector("form")).toBeNull()
    expect(element.querySelector("input, select, textarea")).toBeNull()
    expect(element.querySelector("[data-turnstile-host]")).toBeNull()
    expect(element.querySelector("app-landing-quote-page")).toBeNull()
  })

  it("links back to the public home page", async () => {
    const fixture = await render("browser")
    const element = fixture.nativeElement as HTMLElement
    const homeLinks = Array.from(element.querySelectorAll('a[href="/"]')) as HTMLAnchorElement[]

    expect(homeLinks.some(link => /home/i.test(link.textContent ?? ""))).toBe(true)
  })

  it("repeats no personal data and promises no record, price or quote", async () => {
    const fixture = await render("browser")
    const text = (fixture.nativeElement as HTMLElement).textContent ?? ""

    expect(text).not.toContain("@")
    expect(text).not.toMatch(
      /prospect|lead ID|customer number|your price|quote number|booking confirmed/i
    )
    // A direct visit is explicitly possible, and it states nothing was sent from here.
    expect(text).toMatch(/opened this page directly/i)
    expect(text).toMatch(/nothing was sent from here/i)
  })

  it("renders the same markup on the server platform that the prerenderer snapshots", async () => {
    const browser = await render("browser")
    const browserMarkup = (browser.nativeElement as HTMLElement).innerHTML
    TestBed.resetTestingModule()

    const server = await render("server")
    const serverMarkup = (server.nativeElement as HTMLElement).innerHTML

    expect(serverMarkup).toBe(browserMarkup)
  })
})
