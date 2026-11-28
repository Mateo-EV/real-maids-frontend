import { describe, expect, it } from "vitest"
import { isPublicSitePath, PUBLIC_QUOTE_THANKS_PATH, PUBLIC_SITE_PATHS } from "./public-site"

describe("Public site paths", () => {
  it.each(PUBLIC_SITE_PATHS.map(path => (path === "" ? "/" : `/${path}`)))(
    "treats %s as a public page",
    url => {
      expect(isPublicSitePath(url)).toBe(true)
    }
  )

  it("accepts the absolute document URL the prerenderer and the browser report", () => {
    expect(isPublicSitePath("https://therealmaids.test/")).toBe(true)
    expect(isPublicSitePath("http://localhost:4000/quote?utm=mail#top")).toBe(true)
    expect(isPublicSitePath("/reviews/")).toBe(true)
  })

  it("keeps the former /landing URLs on the public side because they only redirect there", () => {
    expect(isPublicSitePath("/landing")).toBe(true)
    expect(isPublicSitePath("/landing/faq")).toBe(true)
  })

  it.each([
    "/login",
    "/change-password",
    "/admin",
    "/admin/users",
    "/portal/requests",
    "/staff/services/12",
    "/unknown-path"
  ])("keeps %s behind the private loading boundary", url => {
    expect(isPublicSitePath(url)).toBe(false)
  })

  // T5/S3: the confirmation page after an accepted public quote request is its own public page.
  it("treats the post-submission confirmation page as a public page", () => {
    expect(PUBLIC_SITE_PATHS).toContain(PUBLIC_QUOTE_THANKS_PATH)
    expect(PUBLIC_QUOTE_THANKS_PATH).toBe("quote/thanks")
    expect(isPublicSitePath("/quote/thanks")).toBe(true)
    expect(isPublicSitePath("/quote/thanks/")).toBe(true)
    expect(isPublicSitePath("https://therealmaids.test/quote/thanks?utm=mail#top")).toBe(true)
  })

  it("keeps the confirmation page from matching a deeper private path", () => {
    expect(isPublicSitePath("/quote/thanks/extra")).toBe(false)
    expect(isPublicSitePath("/quotes/thanks")).toBe(false)
  })

  it("does not match a public name as a prefix of another segment", () => {
    expect(isPublicSitePath("/quotes")).toBe(false)
    expect(isPublicSitePath("/landingx")).toBe(false)
    expect(isPublicSitePath("/faq/extra")).toBe(false)
  })
})
