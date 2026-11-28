/**
 * Public projection of the web-visible service types (`GET /api/public/quote-service-types`).
 *
 * The anonymous endpoint answers the documented array `[{ id, name }]`: the `id` is the canonical
 * `tipo_servicio` identity that requests and orders use, and `name` is the server's own label for
 * the public site. This module keeps the ids and the supplied order/text verbatim — no local list,
 * no label matching, no guessed translation and no id suffix appended to the visible name.
 *
 * The decoder is all-or-nothing: one malformed entry, one duplicated id or an unexpected shape
 * invalidates the whole answer. A partial list would silently change what the visitor can choose,
 * which is worse than showing the retryable error state.
 */
export const PUBLIC_QUOTE_SERVICE_TYPES_PATH = "/api/public/quote-service-types"

export interface PublicQuoteServiceType {
  readonly id: number
  readonly name: string
}

/**
 * Safe, client-owned outcomes of the public catalogue read.
 *
 * - `UNAVAILABLE`      no configured origin / server platform (nothing is dispatched), or `503`.
 * - `NETWORK`          transport failure (`status 0`).
 * - `INVALID_RESPONSE` the documented `200` carried a body this contract cannot accept.
 * - `UNEXPECTED`       any other status.
 */
export type PublicQuoteServiceTypesFailure =
  "UNAVAILABLE" | "NETWORK" | "INVALID_RESPONSE" | "UNEXPECTED"

/** Same bound the rest of the application uses for a positive Java `int` id. */
const INT32_MAX = 2147483647

export function decodePublicQuoteServiceTypes(payload: unknown): PublicQuoteServiceType[] | null {
  if (!Array.isArray(payload)) return null

  const seen = new Set<number>()
  const types: PublicQuoteServiceType[] = []

  for (const entry of payload) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null
    const value = entry as Record<string, unknown>

    const id = value["id"]
    if (typeof id !== "number" || !Number.isInteger(id) || id <= 0 || id > INT32_MAX) return null
    if (seen.has(id)) return null

    const name = value["name"]
    if (typeof name !== "string" || name.trim().length === 0) return null

    seen.add(id)
    types.push({ id, name })
  }

  return types
}
