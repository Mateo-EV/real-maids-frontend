/**
 * Wire contract of the public quote request (`POST /api/public/quote-requests`).
 *
 * The page keeps the public copy and this module keeps the codes, so the label/code pairs live in
 * one place and `public-quote-request.spec.ts` fails when `landing.content.ts` grows an option that
 * has no documented code. Only these eight fields travel: the server chooses the lead origin and the
 * initial funnel stage, and it never receives prices, availability or identity hints from here.
 */

export const QUOTE_CLEANING_TYPE_CODES = {
  "VIP Program": "VIP_PROGRAM",
  "Move In / Out": "MOVE_IN_OUT",
  Housekeeping: "HOUSEKEEPING",
  "Deep clean": "DEEP_CLEAN"
} as const

export type QuoteCleaningTypeCode =
  (typeof QUOTE_CLEANING_TYPE_CODES)[keyof typeof QUOTE_CLEANING_TYPE_CODES]

export const QUOTE_HOME_SIZE_CODES = {
  "Under 1,000 sq ft": "UNDER_1000_SQFT",
  "1,000 - 2,000 sq ft": "BETWEEN_1000_AND_2000_SQFT",
  "2,000 - 3,000 sq ft": "BETWEEN_2000_AND_3000_SQFT",
  "Over 3,000 sq ft": "OVER_3000_SQFT"
} as const

export type QuoteHomeSizeCode = (typeof QUOTE_HOME_SIZE_CODES)[keyof typeof QUOTE_HOME_SIZE_CODES]

/** The exact JSON body accepted by the endpoint; nothing else is added by the client. */
export interface PublicQuoteRequest {
  readonly zip: string
  readonly cleaningType: QuoteCleaningTypeCode
  readonly homeSize: QuoteHomeSizeCode
  readonly preferredDay: string
  readonly name: string
  readonly phone: string
  readonly email: string
  readonly turnstileToken: string
}

/** What the form holds: the public labels plus the single-use verification token. */
export interface PublicQuoteInput {
  readonly zip: string
  readonly cleaningType: string
  readonly homeSize: string
  readonly preferredDay: string
  readonly name: string
  readonly phone: string
  readonly email: string
  readonly turnstileToken: string | null
}

export function quoteCleaningTypeCode(label: string): QuoteCleaningTypeCode | null {
  const table: Record<string, QuoteCleaningTypeCode> = QUOTE_CLEANING_TYPE_CODES
  return table[label.trim()] ?? null
}

export function quoteHomeSizeCode(label: string): QuoteHomeSizeCode | null {
  const table: Record<string, QuoteHomeSizeCode> = QUOTE_HOME_SIZE_CODES
  return table[label.trim()] ?? null
}
