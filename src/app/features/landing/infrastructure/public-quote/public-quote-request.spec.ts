import { describe, expect, it } from "vitest"
import { LANDING_HOME_SIZES } from "@/app/features/landing/presentation/landing.content"
import { QUOTE_HOME_SIZE_CODES, quoteHomeSizeCode } from "./public-quote-request"

/**
 * The public copy is the source of the home-size labels, so the mapping has to cover exactly those
 * labels. A new option in `landing.content.ts` without a wire code would otherwise reach the
 * endpoint as an unknown value (or be dropped silently). The service type is no longer a local
 * label: it travels as the canonical id from the public catalogue.
 */
describe("public quote option mapping", () => {
  it("maps every public home size label to its documented code, in order", () => {
    expect(Object.keys(QUOTE_HOME_SIZE_CODES)).toEqual([...LANDING_HOME_SIZES])
    expect(LANDING_HOME_SIZES.map(label => quoteHomeSizeCode(label))).toEqual([
      "UNDER_1000_SQFT",
      "BETWEEN_1000_AND_2000_SQFT",
      "BETWEEN_2000_AND_3000_SQFT",
      "OVER_3000_SQFT"
    ])
  })

  it("accepts surrounding whitespace and refuses unknown or blank labels", () => {
    expect(quoteHomeSizeCode(" Over 3,000 sq ft ")).toBe("OVER_3000_SQFT")
    expect(quoteHomeSizeCode("Over 3,000 sqft")).toBeNull()
    expect(quoteHomeSizeCode("")).toBeNull()
  })
})
