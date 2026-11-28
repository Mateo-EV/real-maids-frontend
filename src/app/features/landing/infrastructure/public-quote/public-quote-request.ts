/**
 * Wire contract of the public quote request (`POST /api/public/quote-requests`).
 *
 * The visitor chooses one of the web-visible service types the public catalogue returned, so the
 * body carries the canonical numeric `serviceTypeId` — the same `tipo_servicio` identity requests
 * and orders use — and no label or local code. Only these eight fields travel: the server chooses
 * the lead origin and the initial funnel stage, and it never receives prices, availability or
 * identity hints from here.
 */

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
  readonly serviceTypeId: number
  readonly homeSize: QuoteHomeSizeCode
  readonly preferredDay: string
  readonly name: string
  readonly phone: string
  readonly email: string
  readonly turnstileToken: string
}

/** What the transport receives: the resolved service id plus the single-use token. */
export interface PublicQuoteInput {
  readonly zip: string
  readonly serviceTypeId: number
  readonly homeSize: string
  readonly preferredDay: string
  readonly name: string
  readonly phone: string
  readonly email: string
  readonly turnstileToken: string | null
}

export function quoteHomeSizeCode(label: string): QuoteHomeSizeCode | null {
  const table: Record<string, QuoteHomeSizeCode> = QUOTE_HOME_SIZE_CODES
  return table[label.trim()] ?? null
}
