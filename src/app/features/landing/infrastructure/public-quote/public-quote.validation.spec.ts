import { describe, expect, it } from "vitest"
import { PublicQuoteInput } from "./public-quote-request"
import {
  capturePublicQuote,
  quoteCalendarDay,
  quotePhone,
  quoteServiceTypeId
} from "./public-quote.validation"

const valid = (overrides: Partial<PublicQuoteInput> = {}): PublicQuoteInput => ({
  zip: "33572",
  serviceTypeId: 4,
  homeSize: "1,000 - 2,000 sq ft",
  preferredDay: "2026-05-08",
  name: "Ada Lovelace",
  phone: "(813) 999-0059",
  email: "ada@example.com",
  turnstileToken: "token-1",
  ...overrides
})

describe("capturePublicQuote", () => {
  it("builds only the documented wire body with the canonical service id and trimmed text", () => {
    const capture = capturePublicQuote(
      valid({
        zip: " 33572 ",
        serviceTypeId: 9,
        homeSize: " Over 3,000 sq ft ",
        name: "  Ada Lovelace  ",
        phone: " +1 (813) 999-0059 ",
        email: " ada@example.com ",
        turnstileToken: " token-1 "
      })
    )

    expect(capture).toEqual({
      ok: true,
      body: {
        zip: "33572",
        serviceTypeId: 9,
        homeSize: "OVER_3000_SQFT",
        preferredDay: "2026-05-08",
        name: "Ada Lovelace",
        phone: "+1 (813) 999-0059",
        email: "ada@example.com",
        turnstileToken: "token-1"
      }
    })
  })

  it("refuses a ZIP that is not exactly five ASCII digits", () => {
    for (const zip of ["", "3357", "335720", "3357a", "３３５７２", "  "])
      expect(capturePublicQuote(valid({ zip }))).toEqual({ ok: false, field: "zip" })
  })

  it("refuses a service id that is not an exact positive int32", () => {
    for (const serviceTypeId of [0, -1, 1.5, 2147483648, Number.NaN, Number.POSITIVE_INFINITY])
      expect(capturePublicQuote(valid({ serviceTypeId }))).toEqual({
        ok: false,
        field: "serviceTypeId"
      })
    expect(capturePublicQuote(valid({ homeSize: "" }))).toEqual({ ok: false, field: "homeSize" })
  })

  it("refuses a missing or unbounded verification token", () => {
    expect(capturePublicQuote(valid({ turnstileToken: null }))).toEqual({
      ok: false,
      field: "turnstileToken"
    })
    expect(capturePublicQuote(valid({ turnstileToken: "   " }))).toEqual({
      ok: false,
      field: "turnstileToken"
    })
    expect(capturePublicQuote(valid({ turnstileToken: "x".repeat(4097) }))).toEqual({
      ok: false,
      field: "turnstileToken"
    })
  })

  it("bounds the name and the email to the existing CRM limit", () => {
    expect(capturePublicQuote(valid({ name: "n".repeat(120) })).ok).toBe(true)
    expect(capturePublicQuote(valid({ name: "n".repeat(121) }))).toEqual({
      ok: false,
      field: "name"
    })
    expect(capturePublicQuote(valid({ email: `${"e".repeat(108)}@example.com` })).ok).toBe(true)
    expect(capturePublicQuote(valid({ email: `${"e".repeat(109)}@example.com` }))).toEqual({
      ok: false,
      field: "email"
    })
    expect(capturePublicQuote(valid({ email: "ada@example" }))).toEqual({
      ok: false,
      field: "email"
    })
  })
})

describe("quoteServiceTypeId", () => {
  it("accepts exactly the positive int32 identities the catalogue can return", () => {
    expect(quoteServiceTypeId(1)).toBe(1)
    expect(quoteServiceTypeId(2147483647)).toBe(2147483647)
    expect(quoteServiceTypeId("7")).toBe(7)
  })

  it("refuses text, zero, negatives, decimals and values outside int32", () => {
    for (const value of [
      0,
      -1,
      1.5,
      2147483648,
      "",
      " ",
      "0",
      "-7",
      "7.0",
      "0x7",
      "+7",
      " 7 ",
      "7a",
      "2147483648",
      null,
      undefined,
      true,
      {}
    ])
      expect(quoteServiceTypeId(value)).toBeNull()
  })
})

describe("quoteCalendarDay", () => {
  it("keeps a real four-digit-year calendar date literally", () => {
    expect(quoteCalendarDay("2026-05-08")).toBe("2026-05-08")
    expect(quoteCalendarDay(" 2024-02-29 ")).toBe("2024-02-29")
  })

  it("refuses impossible days, non-padded values and other year shapes", () => {
    for (const day of [
      "2026-02-29",
      "2026-02-30",
      "2026-04-31",
      "2026-13-01",
      "2026-00-10",
      "2026-01-00",
      "2026-1-1",
      "26-01-01",
      "2026/01/01",
      "",
      "   "
    ])
      expect(quoteCalendarDay(day)).toBeNull()
  })
})

describe("quotePhone", () => {
  it("trims and accepts the documented shapes", () => {
    expect(quotePhone("(813) 999-0059")).toBe("(813) 999-0059")
    expect(quotePhone(" +1 813-999-0059 ")).toBe("+1 813-999-0059")
    expect(quotePhone("8139990059")).toBe("8139990059")
    expect(quotePhone("  8139990059  ")).toBe("8139990059")
  })

  it("refuses letters, a dash start, fewer than seven digits and over-long text", () => {
    for (const phone of ["813 CALL NOW", "-8139990059", "12345", "(813) 99", ""])
      expect(quotePhone(phone)).toBeNull()
    expect(quotePhone("1".repeat(30))).toBeNull()
  })
})
