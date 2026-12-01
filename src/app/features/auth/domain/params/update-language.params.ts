/**
 * Own language preference (`PATCH /api/auth/me`). The backend persists it in the authenticated
 * account and answers the same validated own profile `GET /api/auth/me` returns; there is no target
 * id and no permission involved.
 *
 * Only the two wire values `PerfilResponse.idioma` documents can be sent: the SPA never posts an
 * arbitrary string, a locale guessed from the browser or a stored preference.
 */
export type LanguagePreference = "es" | "en"

export interface UpdateLanguageParams {
  readonly language: LanguagePreference
}

/** Runtime guard for the two documented wire values; anything else is never dispatched. */
export function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === "es" || value === "en"
}
