/**
 * T3/S2–S5 — the only thing that differs between the two private portals' weekly agenda.
 *
 * The same component serves `/portal/agenda` and `/staff/agenda`, so the audience is data, not a
 * copy of the page:
 * - `read: "own"` uses the documented customer-own window (`GET /api/agenda/propia`), where the
 *   backend resolves the customer from the session and withholds the assigned staff.
 * - `read: "operations"` uses the existing `GET /api/agenda`, whose caller scope is the staff
 *   member's own assignment (`ASIGNACION_LEER_PROPIA`): the request still carries only the range.
 * - `detail` is the absolute path of the order detail of that same audience, without the id, so a
 *   card can only ever open a page the experience really has.
 *
 * The route data is developer-authored, but it is still validated before use: an unusable
 * declaration dispatches no read and navigates nowhere instead of guessing a destination.
 */
export type OwnAgendaRead = "own" | "operations"

export interface OwnAgendaRouteConfig {
  readonly read: OwnAgendaRead
  /** Absolute URL segments base of one order's detail, e.g. `/portal/services`. */
  readonly detail: string
}

/** Key of the route `data` entry these pages read. */
export const OWN_AGENDA_ROUTE_KEY = "ownAgenda"

const READS: readonly OwnAgendaRead[] = ["own", "operations"]
/** Absolute, at least two lowercase segments: `/portal/services`, `/staff/services`. */
const DETAIL = /^\/[a-z][a-z-]*(?:\/[a-z][a-z-]*)+$/

/**
 * Reads and validates the route configuration. `undefined` means "nothing to do": the page renders
 * its frame but dispatches no read, opens no order and invents no destination.
 */
export function ownAgendaRouteConfig(data: unknown): OwnAgendaRouteConfig | undefined {
  try {
    if (!data || typeof data !== "object" || Array.isArray(data)) return undefined
    const entry = Reflect.get(data, OWN_AGENDA_ROUTE_KEY)
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return undefined
    const read = Reflect.get(entry, "read")
    const detail = Reflect.get(entry, "detail")
    if (typeof read !== "string" || !READS.includes(read as OwnAgendaRead)) return undefined
    if (typeof detail !== "string" || !DETAIL.test(detail)) return undefined
    return { read: read as OwnAgendaRead, detail }
  } catch {
    return undefined
  }
}
