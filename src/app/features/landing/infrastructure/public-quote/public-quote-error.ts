/**
 * Safe, client-owned outcomes of the public quote submission.
 *
 * The endpoint answers `202` with an empty body when it received the request, `400` for invalid
 * inputs or a failed challenge, `503` when the capability is unavailable, and nothing else is
 * documented. Raw backend text is never surfaced, so the projection is this closed set:
 *
 * - `VALIDATION`  the form payload could not be built (defensive; the form validates first).
 * - `INVALID`     documented `400`.
 * - `UNAVAILABLE` documented `503`, or no configured origin / server platform (no dispatch).
 * - `NETWORK`     transport failure (`status 0`).
 * - `UNEXPECTED`  any other status or shape, including a `200` that is not the documented `202`.
 */
export type PublicQuoteFailure = "VALIDATION" | "INVALID" | "UNAVAILABLE" | "NETWORK" | "UNEXPECTED"
