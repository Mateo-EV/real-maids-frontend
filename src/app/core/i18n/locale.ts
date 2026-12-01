/**
 * Runtime locale of one private experience (`/admin`, `/portal`).
 *
 * The loaded session is the only source: `AuthSession.language` already validates the backend
 * `PerfilResponse.idioma` as `es | en`, so this module never invents a locale, reads a URL segment,
 * a storage entry or a browser preference. Anything that is not a verified `en` is the Spanish the
 * application is authored in: an unverified session, a profile without an `idioma`, the server
 * render, and every consumer outside the private locale scopes.
 */
export type AppLocale = "es" | "en"

/** The source language: the copy is authored here first and every other locale overlays it. */
export const DEFAULT_LOCALE: AppLocale = "es"

/**
 * Normalizes an unknown value into a supported locale. Only the two wire values exist, so an
 * unsupported or missing value is Spanish instead of a third locale or a thrown error.
 */
export function toAppLocale(value: unknown): AppLocale {
  return value === "en" ? "en" : DEFAULT_LOCALE
}
