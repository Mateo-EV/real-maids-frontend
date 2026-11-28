import { PublicQuoteInput, PublicQuoteRequest, quoteHomeSizeCode } from "./public-quote-request"

/**
 * Defence in depth for the public payload: the form already validates every field, but the
 * transport refuses to build a body from anything the documented endpoint would reject. The rules
 * mirror the server contract (`^[+0-9(][0-9 ()-]{6,28}$` plus at least seven digits for the phone,
 * five ASCII digits for the ZIP, 120 characters for name and email as in the existing CRM) and add
 * no invented business rules.
 */
export type PublicQuoteField =
  | "zip"
  | "serviceTypeId"
  | "homeSize"
  | "preferredDay"
  | "name"
  | "phone"
  | "email"
  | "turnstileToken"

export type PublicQuoteCapture =
  | { readonly ok: true; readonly body: PublicQuoteRequest }
  | { readonly ok: false; readonly field: PublicQuoteField }

export const QUOTE_ZIP = /^[0-9]{5}$/
export const QUOTE_PHONE = /^[+0-9(][0-9 ()-]{6,28}$/
export const QUOTE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const QUOTE_NAME_MAX = 120
export const QUOTE_EMAIL_MAX = 120
/** Same bound the rest of the application uses for a positive Java `int` id. */
export const QUOTE_SERVICE_TYPE_ID_MAX = 2147483647
/** Turnstile tokens are opaque and single use; this is a transport bound, not a format. */
export const QUOTE_TOKEN_MAX = 4096

const CALENDAR_DAY = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

const text = (value: unknown): string => (typeof value === "string" ? value : "")

const leapYear = (year: number): boolean => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0

/**
 * Keeps a real `YYYY-MM-DD` calendar date literally. There is no clock, no "today" and no
 * timezone: the value travels exactly as the visitor typed it, and an impossible day is refused
 * here instead of being normalized by a date library.
 */
export function quoteCalendarDay(value: string): string | null {
  const day = text(value).trim()
  const match = CALENDAR_DAY.exec(day)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const dayOfMonth = Number(match[3])
  if (year < 1 || month < 1 || month > 12 || dayOfMonth < 1) return null
  const length = month === 2 && leapYear(year) ? 29 : MONTH_DAYS[month - 1]
  return dayOfMonth <= length ? day : null
}

/**
 * The service identity the form selected, as an exact positive `int32`.
 *
 * The value comes from a verified catalogue read, so it is accepted as a number (or as the plain
 * digits a `<select>` holds) and nothing else: no labels, no local codes and no numeric coercion
 * of loose text such as `"7.0"` or `"0x7"`. The caller still has to prove the id belongs to the
 * current verified list; this function only proves it is a usable identity.
 */
export function quoteServiceTypeId(value: unknown): number | null {
  if (typeof value === "number")
    return Number.isInteger(value) && value > 0 && value <= QUOTE_SERVICE_TYPE_ID_MAX ? value : null
  if (typeof value !== "string" || !/^[1-9][0-9]*$/.test(value)) return null
  const id = Number(value)
  return id <= QUOTE_SERVICE_TYPE_ID_MAX ? id : null
}

export function quotePhone(value: string): string | null {
  const phone = text(value).trim()
  if (!QUOTE_PHONE.test(phone)) return null
  const digits = phone.replace(/[^0-9]/g, "").length
  return digits >= 7 ? phone : null
}

export function capturePublicQuote(input: PublicQuoteInput): PublicQuoteCapture {
  const zip = text(input?.zip).trim()
  if (!QUOTE_ZIP.test(zip)) return { ok: false, field: "zip" }

  const serviceTypeId = quoteServiceTypeId(input?.serviceTypeId)
  if (!serviceTypeId) return { ok: false, field: "serviceTypeId" }

  const homeSize = quoteHomeSizeCode(text(input?.homeSize))
  if (!homeSize) return { ok: false, field: "homeSize" }

  const preferredDay = quoteCalendarDay(text(input?.preferredDay))
  if (!preferredDay) return { ok: false, field: "preferredDay" }

  const name = text(input?.name).trim()
  if (!name || name.length > QUOTE_NAME_MAX) return { ok: false, field: "name" }

  const phone = quotePhone(text(input?.phone))
  if (!phone) return { ok: false, field: "phone" }

  const email = text(input?.email).trim()
  if (!email || email.length > QUOTE_EMAIL_MAX || !QUOTE_EMAIL.test(email))
    return { ok: false, field: "email" }

  const turnstileToken = text(input?.turnstileToken).trim()
  if (!turnstileToken || turnstileToken.length > QUOTE_TOKEN_MAX)
    return { ok: false, field: "turnstileToken" }

  return {
    ok: true,
    body: { zip, serviceTypeId, homeSize, preferredDay, name, phone, email, turnstileToken }
  }
}
