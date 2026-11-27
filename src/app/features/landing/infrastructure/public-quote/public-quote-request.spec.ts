import { describe, expect, it } from "vitest"
import {
  LANDING_CLEANING_TYPES,
  LANDING_HOME_SIZES
} from "@/app/features/landing/presentation/landing.content"
import {
  QUOTE_CLEANING_TYPE_CODES,
  QUOTE_HOME_SIZE_CODES,
  quoteCleaningTypeCode,
  quoteHomeSizeCode
} from "./public-quote-request"

/**
 * The public copy is the source of the option labels, so the mapping has to cover exactly those
 * labels. A new option in `landing.content.ts` without a wire code would otherwise reach the
 * endpoint as an unknown value (or be dropped silently).
 */
describe("public quote option mapping", () => {
  it("maps every public cleaning label to its documented code, in order", () => {
    expect(Object.keys(QUOTE_CLEANING_TYPE_CODES)).toEqual([...LANDING_CLEANING_TYPES])
    expect(LANDING_CLEANING_TYPES.map(label => quoteCleaningTypeCode(label))).toEqual([
      "VIP_PROGRAM",
      "MOVE_IN_OUT",
      "HOUSEKEEPING",
      "DEEP_CLEAN"
    ])
  })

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
    expect(quoteCleaningTypeCode("  Deep clean ")).toBe("DEEP_CLEAN")
    expect(quoteCleaningTypeCode("deep clean")).toBeNull()
    expect(quoteCleaningTypeCode("")).toBeNull()
    expect(quoteHomeSizeCode(" Over 3,000 sq ft ")).toBe("OVER_3000_SQFT")
    expect(quoteHomeSizeCode("Over 3,000 sqft")).toBeNull()
    expect(quoteHomeSizeCode("")).toBeNull()
  })
})
