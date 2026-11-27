// Fail closed until an explicitly approved HTTPS API origin is configured.
// `turnstileSiteKey` is the PUBLIC Turnstile site key of the quote form (never the secret). In this
// checked-in fallback it stays null, so the public quote form reports that verification is
// unavailable instead of pretending to accept requests. `npm run build:vercel` runs
// `scripts/generate-env.mjs`, which emits this key from the optional `PUBLIC_TURNSTILE_SITE_KEY`
// (trimmed, serialized as null when absent or blank), so a build does not depend on this fallback.
export const environment = {
  label: "Producción",
  production: true,
  apiUrl: null as string | null,
  turnstileSiteKey: null as string | null
} as const
